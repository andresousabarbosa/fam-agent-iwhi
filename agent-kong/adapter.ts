import axios, { AxiosInstance } from 'axios';
import {
  GatewayAdapter,
  GatewayApi,
  ApiMetricsSample,
  StatusBucket,
  StatusClass,
} from '../agent-core/types';
import { KONG_ICON_DATA_URI } from './icon';

/**
 * Adapter do Kong: traduz a Admin API e o plugin Prometheus do Kong para o contrato do agent-core.
 *
 *   saúde     GET /status
 *   APIs      GET /services + GET /plugins   (cada Service do Kong é uma API; policiesCount = nº de plugins)
 *   métricas  GET /metrics (Prometheus)      contadores cumulativos -> diferença entre duas leituras
 *
 * Limitação do plugin Prometheus: as latências não vêm separadas por status HTTP. Dentro de cada API,
 * as três classes (2xx/4xx/5xx) recebem a mesma latência média do período.
 */

interface Histogram {
  sum: number;
  count: number;
}

interface ServiceCounters {
  codes: Record<string, number>;
  request: Histogram;
  kong: Histogram;
  upstream: Histogram;
}

type Snapshot = Map<string, ServiceCounters>;

const LATENCY_METRICS: Record<string, 'request' | 'kong' | 'upstream'> = {
  kong_request_latency_ms: 'request',
  kong_kong_latency_ms: 'kong',
  kong_upstream_latency_ms: 'upstream',
};

const emptyCounters = (): ServiceCounters => ({
  codes: {},
  request: { sum: 0, count: 0 },
  kong: { sum: 0, count: 0 },
  upstream: { sum: 0, count: 0 },
});

const classOf = (code: number): StatusClass => (code >= 500 ? '5xx' : code >= 400 ? '4xx' : '2xx');

/** Lê o texto do Prometheus e devolve os contadores por service. */
function parsePrometheus(text: string): Snapshot {
  const snapshot: Snapshot = new Map();
  const line = /^([a-zA-Z_:][a-zA-Z0-9_:]*)\{([^}]*)\}\s+([0-9.eE+-]+)$/;

  for (const raw of text.split('\n')) {
    const m = raw.match(line);
    if (!m) continue;
    const [, metric, labelText, valueText] = m;
    const value = parseFloat(valueText);
    const labels: Record<string, string> = {};
    for (const part of labelText.matchAll(/(\w+)="([^"]*)"/g)) labels[part[1]] = part[2];
    const service = labels.service;
    if (!service) continue;

    const entry = snapshot.get(service) || emptyCounters();
    snapshot.set(service, entry);

    if (metric === 'kong_http_requests_total') {
      entry.codes[labels.code] = (entry.codes[labels.code] || 0) + value;
      continue;
    }
    const base = metric.replace(/_(sum|count)$/, '');
    const key = LATENCY_METRICS[base];
    if (key && metric.endsWith('_sum')) entry[key].sum += value;
    if (key && metric.endsWith('_count')) entry[key].count += value;
  }
  return snapshot;
}

const avgDelta = (now: Histogram, before: Histogram): number => {
  const count = now.count - before.count;
  return count > 0 ? (now.sum - before.sum) / count : 0;
};

export class KongAdapter implements GatewayAdapter {
  readonly provider = 'kong';
  readonly label = 'Kong';
  readonly iconDataUri = KONG_ICON_DATA_URI;
  readonly gatewayUrl: string;

  private http: AxiosInstance;
  private services: { id: string; name: string }[] = [];
  private previous: Snapshot | null = null;

  constructor(adminUrl: string, adminToken?: string) {
    this.gatewayUrl = adminUrl;
    this.http = axios.create({
      baseURL: adminUrl,
      timeout: 10000,
      headers: adminToken ? { 'Kong-Admin-Token': adminToken } : {},
    });
  }

  /** Guarda a linha de base dos contadores: o primeiro envio já cobre só o tráfego após o start. */
  async init(): Promise<void> {
    this.previous = parsePrometheus((await this.http.get('/metrics', { responseType: 'text' })).data);
  }

  async checkHealth(): Promise<boolean> {
    try {
      const res = await this.http.get('/status');
      return res.status === 200;
    } catch {
      return false;
    }
  }

  async getApis(): Promise<GatewayApi[]> {
    const services = (await this.http.get('/services')).data.data as any[];
    const plugins = (await this.http.get('/plugins')).data.data as any[];

    this.services = services.map((s) => ({ id: s.id, name: s.name }));

    return services.map((s) => {
      const descriptionTag = (s.tags || []).find((t: string) => t.startsWith('description:'));
      return {
        id: s.name,
        name: s.name,
        description: descriptionTag ? descriptionTag.slice('description:'.length) : `API: ${s.name}`,
        version: '1.0',
        status: s.enabled ? 'ACTIVE' : 'INACTIVE',
        policiesCount: plugins.filter((p) => p.enabled && p.service?.id === s.id).length,
      } as GatewayApi;
    });
  }

  async getMetrics(): Promise<ApiMetricsSample[] | null> {
    const current = parsePrometheus((await this.http.get('/metrics', { responseType: 'text' })).data);
    const before = this.previous || new Map();
    this.previous = current;

    const samples: ApiMetricsSample[] = [];
    for (const svc of this.services) {
      const now = current.get(svc.name);
      if (!now) continue;
      const prev = before.get(svc.name) || emptyCounters();

      const counts: Record<StatusClass, number> = { '2xx': 0, '4xx': 0, '5xx': 0 };
      for (const [code, value] of Object.entries(now.codes)) {
        counts[classOf(parseInt(code, 10))] += Math.max(0, value - (prev.codes[code] || 0));
      }
      if (counts['2xx'] + counts['4xx'] + counts['5xx'] === 0) continue;

      const total = avgDelta(now.request, prev.request);
      const gateway = avgDelta(now.kong, prev.kong);
      const backend = avgDelta(now.upstream, prev.upstream);
      const bucket = (c: StatusClass): StatusBucket => ({
        transactionCount: counts[c],
        averageTotalLatency: total,
        averageGatewayLatency: gateway,
        averageBackendLatency: backend,
      });

      samples.push({
        apiId: svc.name,
        apiName: svc.name,
        apiVersion: '1.0',
        byStatusCode: { '2xx': bucket('2xx'), '4xx': bucket('4xx'), '5xx': bucket('5xx') },
      });
    }
    return samples;
  }
}

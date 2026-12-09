import axios, { AxiosInstance } from 'axios';
import { GatewayAdapter, GatewayApi, ApiMetricsSample, StatusClass } from '../agent-core/types';
import { SENSEDIA_ICON_DATA_URI } from './icon';

/**
 * Adapter da Sensedia: traduz a API do API Manager da Sensedia para o contrato do agent-core.
 *
 * CONTRATO NÃO VALIDADO: as rotas, o header de autenticação e os campos abaixo seguem o mock
 * (mock-gateway-sensedia/server.js), escrito sem a documentação oficial. Para um tenant real,
 * ajuste SOMENTE este arquivo: PATHS, AUTH_HEADER e as funções de mapeamento.
 *
 *   saúde     a lista de APIs responde 200 (a Sensedia não tem um /health conhecido neste contrato)
 *   APIs      GET /api-manager/api/v3/apis
 *   métricas  GET /api-manager/api/v3/metrics/apis?from=&to=   totais do período, por classe de status
 */

const PATHS = {
  apis: '/api-manager/api/v3/apis',
  metrics: '/api-manager/api/v3/metrics/apis',
};
const AUTH_HEADER = 'Sensedia-Auth';

interface SensediaApi {
  id: number | string;
  name: string;
  description?: string;
  version?: string;
  status?: string;
  policiesCount?: number;
}

interface SensediaClassMetrics {
  requests: number;
  avgTotalLatencyMs: number;
  avgGatewayLatencyMs: number;
  avgBackendLatencyMs: number;
}

interface SensediaApiMetrics {
  apiId: number | string;
  apiName: string;
  statusClasses: Record<StatusClass, SensediaClassMetrics>;
}

export class SensediaAdapter implements GatewayAdapter {
  readonly provider = 'sensedia';
  readonly label = 'Sensedia';
  readonly iconDataUri = SENSEDIA_ICON_DATA_URI;
  readonly gatewayUrl: string;

  private http: AxiosInstance;
  private apiVersions = new Map<string, string>();
  private lastCollectedAt = Date.now();

  constructor(apiUrl: string, apiToken?: string) {
    this.gatewayUrl = apiUrl;
    this.http = axios.create({
      baseURL: apiUrl,
      timeout: 10000,
      headers: apiToken ? { [AUTH_HEADER]: apiToken } : {},
    });
  }

  async init(): Promise<void> {
    this.lastCollectedAt = Date.now();
  }

  async checkHealth(): Promise<boolean> {
    try {
      const res = await this.http.get(PATHS.apis);
      return res.status === 200;
    } catch {
      return false;
    }
  }

  async getApis(): Promise<GatewayApi[]> {
    const apis = (await this.http.get(PATHS.apis)).data as SensediaApi[];
    return apis.map((a) => {
      this.apiVersions.set(String(a.id), a.version || '1.0');
      return {
        id: a.name,
        name: a.name,
        description: a.description || `API: ${a.name}`,
        version: a.version || '1.0',
        status: a.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        policiesCount: a.policiesCount || 0,
      } as GatewayApi;
    });
  }

  async getMetrics(): Promise<ApiMetricsSample[] | null> {
    const from = this.lastCollectedAt;
    const to = Date.now();
    this.lastCollectedAt = to;

    const rows = (await this.http.get(PATHS.metrics, { params: { from, to } })).data as SensediaApiMetrics[];

    const samples: ApiMetricsSample[] = [];
    for (const row of rows) {
      const c = row.statusClasses;
      if (c['2xx'].requests + c['4xx'].requests + c['5xx'].requests === 0) continue;
      const bucket = (k: StatusClass) => ({
        transactionCount: c[k].requests,
        averageTotalLatency: c[k].avgTotalLatencyMs,
        averageGatewayLatency: c[k].avgGatewayLatencyMs,
        averageBackendLatency: c[k].avgBackendLatencyMs,
      });
      samples.push({
        apiId: row.apiName,
        apiName: row.apiName,
        apiVersion: this.apiVersions.get(String(row.apiId)) || '1.0',
        byStatusCode: { '2xx': bucket('2xx'), '4xx': bucket('4xx'), '5xx': bucket('5xx') },
      });
    }
    return samples;
  }
}

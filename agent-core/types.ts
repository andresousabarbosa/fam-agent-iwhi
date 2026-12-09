/**
 * Contrato entre o núcleo do agente (agent-core) e cada gateway (agent-kong, agent-sensedia).
 *
 * O núcleo cuida de tudo que fala com o Control Plane (registro, heartbeat, publicação, métricas).
 * Cada gateway implementa apenas GatewayAdapter: ler informação do gateway e devolvê-la neste formato.
 */

/** API descoberta no gateway, já no formato neutro usado pelo núcleo. */
export interface GatewayApi {
  id: string;
  name: string;
  description: string;
  version: string;
  status: 'ACTIVE' | 'INACTIVE';
  policiesCount: number;
}

export type StatusClass = '2xx' | '4xx' | '5xx';

/** Métricas de uma classe de status HTTP (latências em milissegundos). */
export interface StatusBucket {
  transactionCount: number;
  averageTotalLatency: number;
  averageGatewayLatency: number;
  averageBackendLatency: number;
}

/** Métricas de uma API no período coletado, separadas por classe de status. */
export interface ApiMetricsSample {
  apiId: string;
  apiName: string;
  apiVersion: string;
  byStatusCode: Record<StatusClass, StatusBucket>;
}

export interface GatewayAdapter {
  /** Identificador do provider. Compõe o nome do runtime e o tipo padrão (ex.: kong -> KONG). */
  readonly provider: string;
  /** Nome para exibição nos logs. */
  readonly label: string;
  /** Ícone do runtime no Control Plane (data URI). */
  readonly iconDataUri: string;
  /** URL do gateway, usada nos logs de inicialização. */
  readonly gatewayUrl: string;

  /** Opcional. Chamado uma vez antes de tudo (ex.: coletar a linha de base de contadores). */
  init?(): Promise<void>;
  /** true se o gateway respondeu saudável. Define o heartbeat ACTIVE ou INACTIVE. */
  checkHealth(): Promise<boolean>;
  /** Lista as APIs expostas pelo gateway. */
  getApis(): Promise<GatewayApi[]>;
  /** Métricas do período desde a última coleta. null se não há nada a enviar. */
  getMetrics(windowMs: number): Promise<ApiMetricsSample[] | null>;
}

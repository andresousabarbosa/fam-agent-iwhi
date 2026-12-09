import { ApiMetricsSample, StatusBucket, StatusClass } from './types';

/**
 * Converte as amostras neutras do adapter no payload de métricas do Control Plane
 * (POST /api/engine/v2/runtimes/{id}/metrics): totais por API, por classe de status e do runtime.
 */

const CLASSES: StatusClass[] = ['2xx', '4xx', '5xx'];
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Soma contagens e faz a média das latências ponderada pelo volume de transações. */
function mergeBuckets(buckets: StatusBucket[]): StatusBucket {
  const count = buckets.reduce((sum, b) => sum + b.transactionCount, 0);
  const weighted = (pick: (b: StatusBucket) => number) =>
    count > 0 ? round2(buckets.reduce((sum, b) => sum + pick(b) * b.transactionCount, 0) / count) : 0;

  return {
    transactionCount: count,
    averageTotalLatency: weighted((b) => b.averageTotalLatency),
    averageGatewayLatency: weighted((b) => b.averageGatewayLatency),
    averageBackendLatency: weighted((b) => b.averageBackendLatency),
  };
}

function roundBucket(b: StatusBucket): StatusBucket {
  return {
    transactionCount: b.transactionCount,
    averageTotalLatency: round2(b.averageTotalLatency),
    averageGatewayLatency: round2(b.averageGatewayLatency),
    averageBackendLatency: round2(b.averageBackendLatency),
  };
}

export function buildMetricsPayload(samples: ApiMetricsSample[]) {
  const apiTransactionMetricsList = samples.map((sample) => ({
    apiId: sample.apiId,
    apiName: sample.apiName,
    apiVersion: sample.apiVersion,
    apiMetrics: mergeBuckets(CLASSES.map((c) => sample.byStatusCode[c])),
    metricsByStatusCode: {
      '2xx': roundBucket(sample.byStatusCode['2xx']),
      '4xx': roundBucket(sample.byStatusCode['4xx']),
      '5xx': roundBucket(sample.byStatusCode['5xx']),
    },
  }));

  const runtimeTransactionMetrics = {
    apiMetrics: mergeBuckets(samples.flatMap((s) => CLASSES.map((c) => s.byStatusCode[c]))),
    metricsByStatusCode: {
      '2xx': mergeBuckets(samples.map((s) => s.byStatusCode['2xx'])),
      '4xx': mergeBuckets(samples.map((s) => s.byStatusCode['4xx'])),
      '5xx': mergeBuckets(samples.map((s) => s.byStatusCode['5xx'])),
    },
  };

  return { apiTransactionMetricsList, runtimeTransactionMetrics };
}

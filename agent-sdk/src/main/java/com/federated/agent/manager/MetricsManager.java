package com.federated.agent.manager;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.federated.agent.config.AgentConfiguration;
import com.federated.agent.model.SensediaApiMetrics;
import com.federated.agent.model.SensediaApiMetrics.StatusClass;
import com.webmethods.api.controlplane.agentsdk.api.MetricsResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpResponse;
import com.webmethods.api.controlplane.agentsdk.model.APIMetrics;
import com.webmethods.api.controlplane.agentsdk.model.APITransactionMetrics;
import com.webmethods.api.controlplane.agentsdk.model.HttpMethod;
import com.webmethods.api.controlplane.agentsdk.model.Metrics;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import com.webmethods.api.controlplane.agentsdk.model.RuntimeTransactionMetrics;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Métricas: GET /api-manager/api/v3/metrics/apis?from=&to= (totais do PERÍODO, por classe de status).
 * A janela (from/to) vem do RequestContext, calculada pelo SDK a cada envio.
 */
@Component
public class MetricsManager {

    private static final String[] CLASSES = {"2xx", "4xx", "5xx"};

    @Autowired AgentConfiguration agentConfiguration;

    private final ObjectMapper mapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public RestRequestBuilder getMetricsRequestBuilder() {
        return new RestRequestBuilder() {
            @Override
            public ResourceType getResourceType() {
                return ResourceType.METRICS;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                String url = agentConfiguration.metricsURL
                        + "?from=" + context.getFromTimestamp()
                        + "&to=" + context.getToTimestamp();
                return new SdkHttpRequest.Builder(url, HttpMethod.GET)
                        .headers(HeartbeatManager.authHeaders(agentConfiguration.metricsURLAuthHeader))
                        .maxRetries(3)
                        .retryInterval(300)
                        .build();
            }
        };
    }

    public MetricsResponseParser<SdkResponse> getMetricsResponseParser() {
        return new MetricsResponseParser<>() {
            @Override
            public List<Metrics> parseList(SdkResponse response) {
                List<Metrics> result = new ArrayList<>();
                try {
                    String body = (String) ((SdkHttpResponse) response).getBody();
                    List<SensediaApiMetrics> rows = mapper.readValue(body, new TypeReference<List<SensediaApiMetrics>>() {});

                    List<APITransactionMetrics> perApi = new ArrayList<>();
                    List<Map<String, StatusClass>> allClasses = new ArrayList<>();
                    for (SensediaApiMetrics row : rows) {
                        if (total(row.statusClasses) == 0) {
                            continue;
                        }
                        allClasses.add(row.statusClasses);
                        perApi.add((APITransactionMetrics) new APITransactionMetrics.Builder(
                                merge(row.statusClasses), row.apiName, row.apiName, "1.0")
                                .metricsByStatusCode(byStatus(row.statusClasses))
                                .build());
                    }
                    if (perApi.isEmpty()) {
                        return result;
                    }

                    // Totais do runtime: soma de todas as APIs, ponderada por volume.
                    Map<String, StatusClass> runtime = new HashMap<>();
                    for (String c : CLASSES) {
                        runtime.put(c, mergeClass(allClasses, c));
                    }
                    RuntimeTransactionMetrics runtimeMetrics = (RuntimeTransactionMetrics)
                            new RuntimeTransactionMetrics.Builder(merge(runtime))
                                    .metricsByStatusCode(byStatus(runtime))
                                    .build();

                    result.add(new Metrics.Builder()
                            .timestamp(System.currentTimeMillis())
                            .apiTransactionMetricsList(perApi)
                            .runtimeTransactionMetrics(runtimeMetrics)
                            .build());
                } catch (Exception e) {
                    e.printStackTrace();
                }
                return result;
            }
        };
    }

    private static long total(Map<String, StatusClass> classes) {
        long sum = 0;
        for (String c : CLASSES) {
            sum += classes.get(c).requests;
        }
        return sum;
    }

    private static APIMetrics toApiMetrics(long count, double total, double gateway, double backend) {
        return new APIMetrics.Builder(count)
                .averageTotalLatency((float) total)
                .averageGatewayLatency((float) gateway)
                .averageBackendLatency((float) backend)
                .build();
    }

    private static Map<String, APIMetrics> byStatus(Map<String, StatusClass> classes) {
        Map<String, APIMetrics> map = new HashMap<>();
        for (String c : CLASSES) {
            StatusClass s = classes.get(c);
            map.put(c, toApiMetrics(s.requests, s.avgTotalLatencyMs, s.avgGatewayLatencyMs, s.avgBackendLatencyMs));
        }
        return map;
    }

    /** Média das três classes ponderada pelo número de requisições. */
    private static APIMetrics merge(Map<String, StatusClass> classes) {
        long count = total(classes);
        double total = 0;
        double gateway = 0;
        double backend = 0;
        for (String c : CLASSES) {
            StatusClass s = classes.get(c);
            total += s.avgTotalLatencyMs * s.requests;
            gateway += s.avgGatewayLatencyMs * s.requests;
            backend += s.avgBackendLatencyMs * s.requests;
        }
        return count == 0 ? toApiMetrics(0, 0, 0, 0) : toApiMetrics(count, total / count, gateway / count, backend / count);
    }

    private static StatusClass mergeClass(List<Map<String, StatusClass>> all, String c) {
        StatusClass out = new StatusClass();
        double total = 0;
        double gateway = 0;
        double backend = 0;
        for (Map<String, StatusClass> classes : all) {
            StatusClass s = classes.get(c);
            out.requests += s.requests;
            total += s.avgTotalLatencyMs * s.requests;
            gateway += s.avgGatewayLatencyMs * s.requests;
            backend += s.avgBackendLatencyMs * s.requests;
        }
        if (out.requests > 0) {
            out.avgTotalLatencyMs = (float) (total / out.requests);
            out.avgGatewayLatencyMs = (float) (gateway / out.requests);
            out.avgBackendLatencyMs = (float) (backend / out.requests);
        }
        return out;
    }
}

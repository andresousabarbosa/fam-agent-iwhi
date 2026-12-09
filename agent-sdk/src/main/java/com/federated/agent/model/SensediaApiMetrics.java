package com.federated.agent.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.Map;

/** Item de GET /api-manager/api/v3/metrics/apis: totais do período, por classe de status. */
@JsonIgnoreProperties(ignoreUnknown = true)
public class SensediaApiMetrics {
    public long apiId;
    public String apiName;
    public long from;
    public long to;
    public Map<String, StatusClass> statusClasses;

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class StatusClass {
        public long requests;
        public float avgTotalLatencyMs;
        public float avgGatewayLatencyMs;
        public float avgBackendLatencyMs;
    }
}

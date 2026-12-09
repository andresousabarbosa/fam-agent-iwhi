package com.federated.agent.manager;

import com.federated.agent.config.AgentConfiguration;
import com.webmethods.api.controlplane.agentsdk.api.HeartbeatResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpResponse;
import com.webmethods.api.controlplane.agentsdk.model.Heartbeat;
import com.webmethods.api.controlplane.agentsdk.model.HttpMethod;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Saúde do gateway. A Sensedia (neste contrato) não tem endpoint de health:
 * usamos a listagem de APIs. Resposta 200 = ACTIVE; qualquer outra coisa = INACTIVE.
 */
@Component
public class HeartbeatManager {

    @Autowired AgentConfiguration agentConfiguration;

    public RestRequestBuilder getHeartbeatRestRequestBuilder() {
        return new RestRequestBuilder() {
            @Override
            public ResourceType getResourceType() {
                return ResourceType.HEARTBEAT;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                return new SdkHttpRequest.Builder(agentConfiguration.heartbeatURL, HttpMethod.GET)
                        .headers(authHeaders(agentConfiguration.heartbeatURLAuthHeader))
                        .maxRetries(3)
                        .retryInterval(300)
                        .build();
            }
        };
    }

    public HeartbeatResponseParser<SdkResponse> getHeartbeatResponseParser() {
        return new HeartbeatResponseParser<>() {
            @Override
            public Heartbeat parse(SdkResponse response) {
                int status = ((SdkHttpResponse) response).getStatusCode();
                return new Heartbeat.Builder(agentConfiguration.runtimeId)
                        .active(status == 200 ? Heartbeat.Status.ACTIVE : Heartbeat.Status.INACTIVE)
                        .created(System.currentTimeMillis())
                        .build();
            }
        };
    }

    static Map<String, String> authHeaders(String token) {
        Map<String, String> headers = new HashMap<>();
        if (token != null && !token.isBlank()) {
            headers.put("Sensedia-Auth", token);
        }
        return headers;
    }
}

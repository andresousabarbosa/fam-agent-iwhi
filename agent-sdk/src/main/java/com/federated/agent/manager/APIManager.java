package com.federated.agent.manager;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.federated.agent.config.AgentConfiguration;
import com.federated.agent.model.SensediaApi;
import com.webmethods.api.controlplane.agentsdk.api.APIResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpResponse;
import com.webmethods.api.controlplane.agentsdk.model.API;
import com.webmethods.api.controlplane.agentsdk.model.HttpMethod;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import com.webmethods.api.controlplane.agentsdk.model.Status;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/** Lista de APIs: GET /api-manager/api/v3/apis -> List<API> do SDK. */
@Component
public class APIManager {

    @Autowired AgentConfiguration agentConfiguration;

    private final ObjectMapper mapper = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public RestRequestBuilder getAPIRestRequestBuilder() {
        return new RestRequestBuilder() {
            @Override
            public ResourceType getResourceType() {
                return ResourceType.API;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                return new SdkHttpRequest.Builder(agentConfiguration.apisURL, HttpMethod.GET)
                        .headers(HeartbeatManager.authHeaders(agentConfiguration.apisURLAuthHeader))
                        .maxRetries(3)
                        .retryInterval(300)
                        .build();
            }
        };
    }

    public APIResponseParser<SdkResponse> getAPIResponseParser() {
        return new APIResponseParser<>() {
            @Override
            public List<API> parseList(SdkResponse response) {
                List<API> apis = new ArrayList<>();
                try {
                    String body = (String) ((SdkHttpResponse) response).getBody();
                    List<SensediaApi> items = mapper.readValue(body, new TypeReference<List<SensediaApi>>() {});
                    for (SensediaApi item : items) {
                        apis.add((API) new API.Builder(item.name, API.Type.REST)
                                .version(item.version)
                                .status("INACTIVE".equals(item.status) ? Status.INACTIVE : Status.ACTIVE)
                                .policiesCount(item.policiesCount)
                                .runtimeAPIId(item.name)
                                .name(item.name)
                                .description(item.description)
                                .build());
                    }
                } catch (Exception e) {
                    e.printStackTrace();
                }
                return apis;
            }
        };
    }
}

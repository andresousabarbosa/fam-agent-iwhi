package com.federated.agent.implementation;

import com.federated.agent.config.AgentConfiguration;
import com.federated.agent.manager.APIManager;
import com.federated.agent.manager.HeartbeatManager;
import com.federated.agent.manager.MetricsManager;
import com.webmethods.api.controlplane.agentsdk.api.APIResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.AgentSDKContextManaged;
import com.webmethods.api.controlplane.agentsdk.api.HeartbeatResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.MetricsResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.RuntimeResponseParserFactory;
import com.webmethods.api.controlplane.agentsdk.api.SdkLogger;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpClient;
import com.webmethods.api.controlplane.agentsdk.api.config.ControlPlaneConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.RuntimeConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.SdkConfig;
import com.webmethods.api.controlplane.agentsdk.model.AssetSyncMethod;
import java.util.ArrayList;
import java.util.List;
import org.apache.logging.log4j.Level;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Contexto do SDK em modo MANAGED: aqui só dizemos ao SDK
 *   1) quais pedidos HTTP fazer ao gateway (getRequestBuilders) e
 *   2) como converter cada resposta no modelo do SDK (getRuntimeResponseParserFactory).
 * O SDK faz as chamadas, o registro, o heartbeat, a publicação e o envio de métricas.
 */
@Component
public class AgentSDKImplementation implements AgentSDKContextManaged {

    @Autowired ControlPlaneConfig controlPlaneConfig;
    @Autowired RuntimeConfig runtimeConfig;
    @Autowired AgentConfiguration agentConfiguration;
    @Autowired APIManager apiManager;
    @Autowired MetricsManager metricsManager;
    @Autowired HeartbeatManager heartbeatManager;

    /** null = cliente HTTP padrão do SDK. */
    @Override
    public SdkHttpClient getHttpClient() {
        return null;
    }

    /** null = logger padrão do SDK. */
    @Override
    public SdkLogger getLogger() {
        return null;
    }

    @Override
    public SdkConfig getSdkConfig() {
        return new SdkConfig.Builder(controlPlaneConfig, runtimeConfig)
                .assetSyncMethod(AssetSyncMethod.POLLING)
                .assetsSyncInterval(agentConfiguration.assetSyncInterval)
                .heartbeatInterval(agentConfiguration.heartbeatInterval)
                .metricsSendInterval(agentConfiguration.metricsSendInterval)
                .publishAssets(agentConfiguration.shouldPublishAssets)
                .sendMetrics(agentConfiguration.shouldSendMetrics)
                .syncAssets(agentConfiguration.shouldSyncAssets)
                .logLevel(Level.getLevel(agentConfiguration.logLevel.toUpperCase()))
                .build();
    }

    @Override
    public List<RequestBuilder> getRequestBuilders() {
        List<RequestBuilder> requestBuilders = new ArrayList<>();
        requestBuilders.add(heartbeatManager.getHeartbeatRestRequestBuilder());
        requestBuilders.add(metricsManager.getMetricsRequestBuilder());
        requestBuilders.add(apiManager.getAPIRestRequestBuilder());
        return requestBuilders;
    }

    @Override
    public RuntimeResponseParserFactory<SdkResponse> getRuntimeResponseParserFactory() {
        return new RuntimeResponseParserFactory<>() {
            @Override
            public APIResponseParser<SdkResponse> getAPIParser() {
                return apiManager.getAPIResponseParser();
            }

            @Override
            public HeartbeatResponseParser<SdkResponse> getHeartbeatParser() {
                return heartbeatManager.getHeartbeatResponseParser();
            }

            @Override
            public MetricsResponseParser<SdkResponse> getMetricsParser() {
                return metricsManager.getMetricsResponseParser();
            }
        };
    }
}

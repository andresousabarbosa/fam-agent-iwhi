/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.implementation;

import com.webmethods.api.controlplane.agent.config.AgentConfiguration;
import com.webmethods.api.controlplane.agent.manager.APIManager;
import com.webmethods.api.controlplane.agent.manager.HeartbeatManager;
import com.webmethods.api.controlplane.agent.manager.MetricsManager;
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
import org.apache.logging.log4j.Level;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class AgentSDKImplementation implements AgentSDKContextManaged{

    @Autowired
    ControlPlaneConfig controlPlaneConfig;
    @Autowired
    RuntimeConfig runtimeConfig;
    @Autowired
    AgentConfiguration agentConfiguration;

    @Autowired
    APIManager apiManager;
    @Autowired
    MetricsManager metricsManager;
    @Autowired
    HeartbeatManager heartbeatManager;

    @Override
    public SdkHttpClient getHttpClient() {
        /*
         * Provide Custom Http client as SdkHttpClient else default Http client implementation will be consumed.
         */
       return null;
    }

    @Override
    public SdkLogger getLogger() {
        /*
         * Provide Custom Logger as SdkLogger else default Logger implementation will be consumed.
         */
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
        .logLevel(Level.getLevel(agentConfiguration.logLevel))
        .build();
    }

    @Override
    public List<RequestBuilder> getRequestBuilders() {
        List<RequestBuilder> requestBuilders= new ArrayList<>();
        //heartbeats
        requestBuilders.add(heartbeatManager.getHeartbeatRestRequestBuilder());
        //metrics
        requestBuilders.add(metricsManager.getMetricsRequestBuilder());
        //assets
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

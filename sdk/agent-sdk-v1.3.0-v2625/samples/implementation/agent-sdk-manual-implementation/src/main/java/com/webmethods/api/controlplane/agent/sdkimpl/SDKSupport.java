/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.sdkimpl;

import com.webmethods.api.controlplane.agentsdk.api.config.AuthConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.ControlPlaneConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.RuntimeConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.SdkConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.TlsConfig;
import com.webmethods.api.controlplane.agentsdk.model.API;
import com.webmethods.api.controlplane.agentsdk.model.APIMetrics;
import com.webmethods.api.controlplane.agentsdk.model.APISyncAction;
import com.webmethods.api.controlplane.agentsdk.model.APITransactionMetrics;
import com.webmethods.api.controlplane.agentsdk.model.Asset;
import com.webmethods.api.controlplane.agentsdk.model.AssetSyncAction;
import com.webmethods.api.controlplane.agentsdk.model.AssetSyncMethod;
import com.webmethods.api.controlplane.agentsdk.model.AssetType;
import com.webmethods.api.controlplane.agentsdk.model.Heartbeat;
import com.webmethods.api.controlplane.agentsdk.model.Metrics;
import com.webmethods.api.controlplane.agentsdk.model.Runtime;
import com.webmethods.api.controlplane.agentsdk.model.RuntimeTransactionMetrics;
import com.webmethods.api.controlplane.agentsdk.model.Status;
import org.apache.logging.log4j.Level;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

@Component
class SDKSupport {

    @Autowired
    private AgentConfiguration agentConfiguration;
    private List<API> apiList;
    private static final boolean RUNTIME_UP = true;

    protected Heartbeat getHeartbeatLocal() {
        return new Heartbeat.Builder(agentConfiguration.runtimeId)
                .active((!RUNTIME_UP) ? Heartbeat.Status.INACTIVE :Heartbeat.Status.ACTIVE)
                .build();
    }

    SdkConfig getSdkConfigLocal() {
        return new SdkConfig.Builder(getControlPlaneConfig(), getRuntimeConfig())
                .assetsSyncInterval(agentConfiguration.assetSyncInterval)
                .assetSyncMethod(AssetSyncMethod.POLLING)
                .heartbeatInterval(agentConfiguration.heartbeatInterval)
                .logLevel(Level.getLevel(agentConfiguration.logLevel))
                .metricsSendInterval(agentConfiguration.metricsSendInterval)
                .publishAssets(agentConfiguration.shouldPublishAssets)
                .sendMetrics(agentConfiguration.shouldSendMetrics)
                .syncAssets(agentConfiguration.shouldSyncAssets)
                .build();
    }

    private RuntimeConfig getRuntimeConfig() {
        return new RuntimeConfig.Builder(agentConfiguration.runtimeId, agentConfiguration.runtimeName,
                                         agentConfiguration.runtimeType, Runtime.DeploymentType.PRIVATE_CLOUD)
                .description(agentConfiguration.runtimeDescription)
                .region(agentConfiguration.runtimeRegion)
                .location(agentConfiguration.runtimeLocation)
                .build();
    }

    protected List<Metrics> getMetricsLocal(long fromTimestamp, long toTimestamp, long intervalInSeconds) {
        List<Metrics> metricsList = new ArrayList<>();
        intervalInSeconds *= 1000;
        fromTimestamp += intervalInSeconds;

        while (fromTimestamp <= toTimestamp && RUNTIME_UP) {
            metricsList.add(generateMetrics(getApiList(), fromTimestamp));
            fromTimestamp += intervalInSeconds;
        }

        return metricsList;
    }

    protected List<AssetSyncAction<Asset>> getAssetSyncActionsLocal() {
        List<AssetSyncAction<Asset>> syncActions = new ArrayList<>();
        AssetSyncAction syncAction = new APISyncAction(AssetType.API, AssetSyncAction.SyncType.UPDATE,
        createAPI(agentConfiguration.runtimeId + "_api_" + 1, "v1", agentConfiguration.runtimeId + "_api_" + 1 + " Desc Update"),
                                                       System.currentTimeMillis());
        syncActions.add(syncAction);
        return syncActions;
    }


    protected List<API> getApiList() {
        if(apiList == null )
            apiList = createRandomAPIs();
        return apiList;
    }

    private ControlPlaneConfig getControlPlaneConfig() {
        return new ControlPlaneConfig.Builder()
                .authConfig(getAuthConfig())
                .url(agentConfiguration.controlPlaneURL)
                .tlsConfig(getTlsConfig())
                .build();
    }

    private TlsConfig getTlsConfig() {
        return new TlsConfig.Builder(agentConfiguration.trustStorePath, agentConfiguration.trustStoreType)
                          .truststorePassword(agentConfiguration.trustStorePassword)
                          .build();
    }

    private AuthConfig getAuthConfig() {
        return new AuthConfig.Builder(agentConfiguration.controlPlaneUsername, agentConfiguration.controlPlanePassword).build();
    }


    private List<API> createRandomAPIs() {
        List<API> allApis = new ArrayList<>(20);
        for (int i = 0; i < 20; i++) {
            API api = createAPI(agentConfiguration.runtimeId + "_api_" + i, "v" + i, "desc" + i);
            allApis.add(api);
        }
        return allApis;
    }

    private static API createAPI(String id, String version, String desc) {
        return (API) (new API.Builder(id, API.Type.REST)
                .status((Math.random() > 0.2) ? Status.ACTIVE : Status.INACTIVE)
                .name(id)
                .description(desc)
                .build());
    }

    private static Random random = new Random();

    protected static Metrics generateMetrics(List<API> apis, Long timestamp) {

        return new Metrics.Builder().timestamp(timestamp).apiTransactionMetricsList(
                                            apis.stream().map(SDKSupport::getApiTransactionMetrics).toList()).runtimeTransactionMetrics(
                                            (RuntimeTransactionMetrics) new RuntimeTransactionMetrics.Builder(getAPIMetrics()).metricsByStatusCode(
                                                                                                                                      getMetricsByStatusCode())
                                                    .build())
                .build();
    }

    private static APITransactionMetrics getApiTransactionMetrics(API api) {

        return (APITransactionMetrics) new APITransactionMetrics.Builder(getAPIMetrics(), api.getId(), api.getName(),
                                                                         "v1").metricsByStatusCode(
                                                                                      getMetricsByStatusCode())
                .build();
    }

    private static APIMetrics getAPIMetrics() {
        return new APIMetrics.Builder((random.nextLong(100))).averageTotalLatency(random.nextFloat(10))
                                                                   .averageGatewayLatency(random.nextFloat(10))
                                                                   .averageBackendLatency(random.nextFloat(10))
                .build();
    }

    private static Map<String, APIMetrics> getMetricsByStatusCode() {
        Map<String, APIMetrics> metricsByStatusCode = new HashMap<>();
        String[] randCodes = new String[] {"2xx", "2xx", "2xx", "4xx", "5xx"};
        for (int i : new int[] {1, 2}) {
            int randIndex = random.nextInt(0, 5);
            metricsByStatusCode.put(randCodes[randIndex], getAPIMetrics());
        }
        return metricsByStatusCode;
    }
}
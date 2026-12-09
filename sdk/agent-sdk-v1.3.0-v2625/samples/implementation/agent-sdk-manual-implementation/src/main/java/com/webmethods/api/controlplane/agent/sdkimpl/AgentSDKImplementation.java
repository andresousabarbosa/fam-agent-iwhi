/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.sdkimpl;

import com.webmethods.api.controlplane.agentsdk.api.AgentSDKContextManual;
import com.webmethods.api.controlplane.agentsdk.api.SdkLogger;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpClient;
import com.webmethods.api.controlplane.agentsdk.api.config.SdkConfig;
import com.webmethods.api.controlplane.agentsdk.model.API;
import com.webmethods.api.controlplane.agentsdk.model.Asset;
import com.webmethods.api.controlplane.agentsdk.model.AssetSyncAction;
import com.webmethods.api.controlplane.agentsdk.model.Heartbeat;
import com.webmethods.api.controlplane.agentsdk.model.Metrics;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class AgentSDKImplementation extends SDKSupport implements AgentSDKContextManual {

    @Override
    public Heartbeat getHeartbeat() {
        // This has to be written by the implementor
        return getHeartbeatLocal();
    }

    @Override
    public List<API> getAPIs() {
        // This has to be written by the implementor
        return getApiList();
    }


    @Override
    public List<Metrics> getMetrics(long fromTimestamp, long toTimestamp, long intervalInSeconds) {
        // This has to be written by the implementor
        return getMetricsLocal(fromTimestamp, toTimestamp, intervalInSeconds);
    }

    @Override
    public List<AssetSyncAction<Asset>> getAssetSyncActions(long fromTimestamp) {
        // This has to be written by the implementor
        return getAssetSyncActionsLocal();
    }

    @Override
    public SdkConfig getSdkConfig() {
        // This has to be written by the implementor
        return getSdkConfigLocal();
    }

    @Override
    public SdkLogger getLogger() {
        // This has to be written by the implementor
        return null;
    }

    @Override
    public SdkHttpClient getHttpClient() {
        // This has to be written by the implementor
        return null;
    }
}
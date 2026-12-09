/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.sdkimpl;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Component;


@Component
@Configuration
public class AgentConfiguration {
    //runtime config
    @Value("${runtime.name}")
    public String runtimeName;
    @Value("${runtime.id}")
    public String runtimeId;
    @Value("${runtime.type}")
    public String runtimeType;
    @Value("${runtime.url}")
    public String runtimeURL;
    @Value("${runtime.username}")
    public String runtimeUsername;
    @Value("${runtime.password}")
    public String runtimePassword;
    @Value("${runtime.description}")
    public String runtimeDescription;
    @Value("${runtime.region}")
    public String runtimeRegion;
    @Value("${runtime.location}")
    public String runtimeLocation;

    @Value("${control.plane.url}")
    public String controlPlaneURL;
    @Value("${control.plane.username}")
    public String controlPlaneUsername;
    @Value("${control.plane.password}")
    public  String controlPlanePassword;
    @Value("${is.tls.enabled}")
    public boolean isTLSEnabled;
    @Value("${tls.trust.store.path}")
    public String trustStorePath;
    @Value("${tls.trust.store.type}")
    public String trustStoreType;
    @Value("${tls.trust.store.password}")
    public String trustStorePassword;

    //sdk config
    @Value("${asset.sync.interval}")
    public int assetSyncInterval;
    @Value("${heartbeat.interval}")
    public int heartbeatInterval;
    @Value("${metrics.send.interval}")
    public int metricsSendInterval;
    @Value("${should.publish.assets}")
    public boolean shouldPublishAssets;
    @Value("${should.send.metrics}")
    public boolean shouldSendMetrics;
    @Value("${should.sync.assets}")
    public boolean shouldSyncAssets;
    @Value("${log.level}")
    public String logLevel;
}
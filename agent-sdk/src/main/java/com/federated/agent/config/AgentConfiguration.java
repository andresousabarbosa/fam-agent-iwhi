package com.federated.agent.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

/** Valores do application.properties (que por sua vez lê as variáveis de ambiente). */
@Configuration
public class AgentConfiguration {

    // runtime
    @Value("${runtime.id}") public String runtimeId;
    @Value("${runtime.name}") public String runtimeName;
    @Value("${runtime.type}") public String runtimeType;
    @Value("${runtime.description}") public String runtimeDescription;
    @Value("${runtime.region}") public String runtimeRegion;
    @Value("${runtime.location}") public String runtimeLocation;
    @Value("${runtime.url}") public String runtimeURL;

    // endpoints do gateway (modo managed): o SDK chama estas URLs
    @Value("${runtime.heartbeat.url}") public String heartbeatURL;
    @Value("${runtime.heartbeat.url.auth}") public String heartbeatURLAuthHeader;
    @Value("${runtime.metrics.url}") public String metricsURL;
    @Value("${runtime.metrics.url.auth}") public String metricsURLAuthHeader;
    @Value("${runtime.api.url}") public String apisURL;
    @Value("${runtime.api.url.auth}") public String apisURLAuthHeader;

    // control plane
    @Value("${control.plane.url}") public String controlPlaneURL;
    @Value("${control.plane.username}") public String controlPlaneUsername;
    @Value("${control.plane.password}") public String controlPlanePassword;
    @Value("${is.tls.enabled}") public boolean isTLSEnabled;
    @Value("${tls.trust.store.path}") public String trustStorePath;
    @Value("${tls.trust.store.type}") public String trustStoreType;
    @Value("${tls.trust.store.password}") public String trustStorePassword;

    // sdk
    @Value("${asset.sync.interval}") public int assetSyncInterval;
    @Value("${heartbeat.interval}") public int heartbeatInterval;
    @Value("${metrics.send.interval}") public int metricsSendInterval;
    @Value("${should.publish.assets}") public boolean shouldPublishAssets;
    @Value("${should.send.metrics}") public boolean shouldSendMetrics;
    @Value("${should.sync.assets}") public boolean shouldSyncAssets;
    @Value("${log.level}") public String logLevel;
}

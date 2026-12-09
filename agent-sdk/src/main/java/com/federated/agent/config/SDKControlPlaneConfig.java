package com.federated.agent.config;

import com.webmethods.api.controlplane.agentsdk.api.config.AuthConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.ControlPlaneConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.TlsConfig;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Como o SDK fala com o Control Plane: URL, Basic Auth e TLS (trust store JKS, só se habilitado). */
@Configuration
public class SDKControlPlaneConfig {

    @Bean
    ControlPlaneConfig getControlPlaneConfig(AgentConfiguration cfg) {
        AuthConfig authConfig = new AuthConfig.Builder(cfg.controlPlaneUsername, cfg.controlPlanePassword).build();
        ControlPlaneConfig.Builder builder = new ControlPlaneConfig.Builder()
                .authConfig(authConfig)
                .url(cfg.controlPlaneURL);
        if (cfg.isTLSEnabled) {
            TlsConfig tlsConfig = new TlsConfig.Builder(cfg.trustStorePath, cfg.trustStoreType).build();
            builder = builder.tlsConfig(tlsConfig);
        }
        return builder.build();
    }
}

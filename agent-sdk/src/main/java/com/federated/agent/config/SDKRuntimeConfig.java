package com.federated.agent.config;

import com.webmethods.api.controlplane.agentsdk.api.config.RuntimeConfig;
import com.webmethods.api.controlplane.agentsdk.model.Runtime;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Como o runtime aparece no Control Plane.
 * O RuntimeConfig do SDK NÃO tem country/state/city/latitude/longitude nem icon (o agent-sensedia em
 * TypeScript envia esses campos). Aqui só região, localização (texto) e host.
 */
@Configuration
public class SDKRuntimeConfig {

    @Bean
    RuntimeConfig getRuntimeConfig(AgentConfiguration cfg) {
        return new RuntimeConfig.Builder(cfg.runtimeId, cfg.runtimeName, cfg.runtimeType, Runtime.DeploymentType.ON_PREMISE)
                .region(cfg.runtimeRegion)
                .location(cfg.runtimeLocation)
                .host(cfg.runtimeURL)
                .description(cfg.runtimeDescription)
                .build();
    }
}

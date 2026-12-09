/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.config;

import com.webmethods.api.controlplane.agentsdk.api.config.RuntimeConfig;
import com.webmethods.api.controlplane.agentsdk.model.Runtime;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class SDKRuntimeConfig {
    @Bean
    RuntimeConfig getRuntimeConfig(AgentConfiguration agentConfiguration){
        /*
         * For the given example the runtime is considered as On-premise runtime.
         * To change the deployment type, value passed in RuntimeConfig.Builder() can be changed.
         * 
         * Other possible runtime configuration methods which are not consumed in the below builder are, 
         *  .capacity()
         *  .tags()         
         */
        return new RuntimeConfig.Builder(
            agentConfiguration.runtimeId,
            agentConfiguration.runtimeName, 
            agentConfiguration.runtimeType, 
            Runtime.DeploymentType.ON_PREMISE)
            .region(agentConfiguration.runtimeRegion)
            .location(agentConfiguration.runtimeLocation)
            .host(agentConfiguration.runtimeURL)
            .description(agentConfiguration.runtimeDescription)
                    .build();
    }
    
    
}

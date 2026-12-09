/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.config;

import com.webmethods.api.controlplane.agentsdk.api.config.AuthConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.ControlPlaneConfig;
import com.webmethods.api.controlplane.agentsdk.api.config.TlsConfig;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;


@Configuration
public class SDKControlPlaneConfig {
    @Bean
    ControlPlaneConfig getControlPlaneConfig(AgentConfiguration agentConfiguration){
        /*
         * For the given example, Basic authentication is used by consuming AuthConfig.Builder(username,password).
         * In case of token based authentication, use AuthConfig.Builder(token)
         * 
         */
        AuthConfig authConfig= new AuthConfig.Builder(agentConfiguration.controlPlaneUsername,
                                        agentConfiguration.controlPlanePassword).build();
        ControlPlaneConfig.Builder builder=new ControlPlaneConfig.Builder()
                .authConfig(authConfig)
                .url(agentConfiguration.controlPlaneURL);
        if(agentConfiguration.isTLSEnabled){
            TlsConfig tlsConfig=new TlsConfig.Builder(agentConfiguration.trustStorePath,agentConfiguration.trustStoreType).build();
            builder=builder.tlsConfig(tlsConfig);
        }
        return builder.build();

    }
}

package com.federated.agent;

import com.federated.agent.implementation.AgentSDKImplementation;
import com.webmethods.api.controlplane.agentsdk.core.InitializationException;
import com.webmethods.api.controlplane.agentsdk.core.AgentSdk;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;

/**
 * Ponto de entrada. Sobe o Spring (sem servidor web) e entrega o contexto ao SDK.
 * A partir de AgentSdk.initialize(...) o SDK assume o ciclo: registro, heartbeat, publicação e métricas.
 */
@SpringBootApplication
public class AgentApplication {

    @Autowired
    AgentSDKImplementation context;

    public static void main(String[] args) {
        SpringApplication.run(AgentApplication.class, args);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void initialize() {
        try {
            AgentSdk.initialize(context);
        } catch (InitializationException e) {
            e.printStackTrace();
        }
    }
}

/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent;

import com.webmethods.api.controlplane.agent.implementation.AgentSDKImplementation;
import com.webmethods.api.controlplane.agentsdk.core.AgentSdk;
import com.webmethods.api.controlplane.agentsdk.core.InitializationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;

@SpringBootApplication
public class AgentApplication {
	@Autowired
	AgentSDKImplementation context;

	public static void main(String[] args) {
		SpringApplication.run(AgentApplication.class, args);
	}
	@EventListener(ApplicationReadyEvent.class)
	public void initialize(){
		try {
			AgentSdk.initialize(context);
		} catch (InitializationException e) {
			e.printStackTrace();
		}
	}

}

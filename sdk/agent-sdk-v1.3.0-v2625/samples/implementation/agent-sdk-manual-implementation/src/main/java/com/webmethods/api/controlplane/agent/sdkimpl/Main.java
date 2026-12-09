/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.sdkimpl;

import com.webmethods.api.controlplane.agentsdk.core.AgentSdk;
import com.webmethods.api.controlplane.agentsdk.core.InitializationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import java.io.File;

@SpringBootApplication
public class Main implements CommandLineRunner {
    @Autowired AgentSDKImplementation agentSDKImplementation;

    public static void main(String[] args) {
        System.out.println("Starting Application ...");

        File f = new File ("new_ssl_jks.jks");
        System.out.println ("File Path : '"+ f.getAbsoluteFile()+"' ");

        SpringApplication.run(Main.class, args);


        System.out.println("Application Started.");
    }

    @Override
    public void run(String... args) {
        try {
            AgentSdk.initialize(agentSDKImplementation);
        } catch (InitializationException e) {
            e.printStackTrace();
        }
    }
}
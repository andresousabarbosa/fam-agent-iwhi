/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.manager;

import com.webmethods.api.controlplane.agent.config.AgentConfiguration;
import com.webmethods.api.controlplane.agentsdk.api.MetricsResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.model.Metrics;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class MetricsManager {

    @Autowired
    AgentConfiguration agentConfiguration;
    
    public RestRequestBuilder getMetricsRequestBuilder(){
        return new RestRequestBuilder() {
            @Override
            public ResourceType getResourceType() {
                return ResourceType.METRICS;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                /* 
                 * Use SdkHttpRequest.Builder to build your HTTP Request.
                 * For the example, Metrics is retrieved from metrics endpoint of structure,
                 *      POST /metrics HTTP/1.1
                 *      Host: localhost:5555
                 *      Content-Type: application/json
                 *      Authorization: Basic QWRtaW5pc3RyYXRvcjptYW5hZ2U=
                 *
                 *      {
                 *          "from":1704430169000,
                 *          "to":1715316569000,
                 *          "interval":60
                 *      }
                 * 
                 * For the above structure the RequestBuilder is as follows,
                 *      HashMap<String,String> headers=new HashMap<>();
                 *      headers.put(HttpHeaders.AUTHORIZATION,agentConfiguration.metricsURLAuthHeader);
                 *      headers.put(HttpHeaders.CONTENT_TYPE, "application/json");
                 *      String requestBody="{'from':"+context.getFromTimestamp()+",'to':"+context.getToTimestamp()+",'interval':"+context.getInterval()+"}"; 
                 *      return new SdkHttpRequest.Builder(agentConfiguration.metricsURL,HttpMethod.POST)
                 *          .body(requestBody)
                 *          .headers(headers)
                 *          .maxRetries(3)
                 *          .retryInterval(300)
                 *          .build();
                 *  
                */
                return null;
                
            }
            
        };
    }
    public MetricsResponseParser<SdkResponse> getMetricsResponseParser(){
        return  new MetricsResponseParser<>(){

                    @Override
                    public List<Metrics> parseList(SdkResponse response) {
                        /*
                         * Similar to heartbeat parser, parse your incoming SdkResponse into List<Metrics>,
                         * and return it.
                         * 
                         * For the example endpoint, to extract the response you can use the below casting.
                         *      SdkHttpResponse httpResponse=(SdkHttpResponse) response;
                         */
                        return null;
                    }
                    
                };
    }
    
}

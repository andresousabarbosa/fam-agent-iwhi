/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.manager;

import com.webmethods.api.controlplane.agent.config.AgentConfiguration;
import com.webmethods.api.controlplane.agentsdk.api.APIResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.model.API;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class APIManager {
    
    @Autowired
    AgentConfiguration agentConfiguration;

    public RestRequestBuilder getAPIRestRequestBuilder(){
        return new RestRequestBuilder() {
            @Override
            public ResourceType getResourceType() {
                return ResourceType.API;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                 /* 
                 * Use SdkHttpRequest.Builder to build your HTTP Request.
                 * For the example, Apis is retrieved from api endpoint of structure,
                 *      POST /apis HTTP/1.1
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
                 *      headers.put(HttpHeaders.AUTHORIZATION,agentConfiguration.apisURLAuthHeader);
                 *      headers.put(HttpHeaders.CONTENT_TYPE, "application/json");
                 *      String requestBody="{'from':"+context.getFromTimestamp()+",'to':"+context.getToTimestamp()+",'interval':"+context.getInterval()+"}"; 
                 *      return new SdkHttpRequest.Builder(agentConfiguration.apisURL,HttpMethod.POST)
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
    public APIResponseParser<SdkResponse> getAPIResponseParser(){
        return new APIResponseParser<>(){
                    @Override
                    public List<API> parseList(SdkResponse response) {
                        /*
                         * Similar to heartbeat parser, parse your incoming SdkResponse into List<API>,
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

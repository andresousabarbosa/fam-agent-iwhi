/**
* Copyright IBM Corp. 2024, 2025
*/
package com.webmethods.api.controlplane.agent.manager;

import com.webmethods.api.controlplane.agent.config.AgentConfiguration;
import com.webmethods.api.controlplane.agentsdk.api.HeartbeatResponseParser;
import com.webmethods.api.controlplane.agentsdk.api.RequestContext;
import com.webmethods.api.controlplane.agentsdk.api.RestRequestBuilder;
import com.webmethods.api.controlplane.agentsdk.api.client.SdkResponse;
import com.webmethods.api.controlplane.agentsdk.api.client.http.SdkHttpRequest;
import com.webmethods.api.controlplane.agentsdk.model.Heartbeat;
import com.webmethods.api.controlplane.agentsdk.model.ResourceType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class HeartbeatManager {

    @Autowired
    AgentConfiguration agentConfiguration;

    public RestRequestBuilder getHeartbeatRestRequestBuilder(){
        return new RestRequestBuilder() {

            @Override
            public ResourceType getResourceType() {
                return ResourceType.HEARTBEAT;
            }

            @Override
            public SdkHttpRequest build(RequestContext context) {
                /* 
                 * Use SdkHttpRequest.Builder to build your HTTP Request.
                 * For the example, Heartbeat is retrieved from health endpoint of structure,
                 *      GET /health HTTP/1.1
                 *      Host: localhost:5555
                 *      Authorization: Basic QWRtaW5pc3RyYXRvcjptYW5hZ2U=
                 *      Response Body:
                 *          {
                 *              "status":true
                 *          }
                 * For the above structure the RequestBuilder is as follows,
                       HashMap<String,String> headers=new HashMap<>();
                       headers.put(HttpHeaders.AUTHORIZATION,agentConfiguration.heartbeatURLAuthHeader);
                       return new SdkHttpRequest.Builder(agentConfiguration.heartbeatURL,HttpMethod.GET)
                           .headers(headers)
                           .maxRetries(3)
                           .retryInterval(300)
                           .build();

                */
                return null;
               
            }
            
        };
    }
    public HeartbeatResponseParser<SdkResponse> getHeartbeatResponseParser(){
        return new HeartbeatResponseParser<>(){
                    @Override
                    public Heartbeat parse(SdkResponse response) {
                        /*
                          * For the example, the given health endpoint returns "Health" object.
                          *        {
                          *            "status" true
                          *        }
                          * This health object is converted into heartbeat as follows.

                        long timestamp=System.currentTimeMillis();
                        ObjectMapper objectMapper=new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,false);
                        SdkHttpResponse responseParsed=(SdkHttpResponse) response;
                        try{
                            String body =(String) responseParsed.getBody();
                            Health health=objectMapper.readValue(body, Health.class);
                            Heartbeat heartbeat=new Heartbeat.Builder(agentConfiguration.runtimeId)
                            .active((health.getStatus())?Heartbeat.Status.ACTIVE:Heartbeat.Status.INACTIVE)
                            .created(timestamp)
                            .build();

                            return heartbeat;
                        }catch(Exception e){
                            e.printStackTrace();
                        }

                         */
                        return null;

                    }                    
                };
    }
    
}

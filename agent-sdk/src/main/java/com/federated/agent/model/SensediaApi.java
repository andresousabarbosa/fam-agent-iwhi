package com.federated.agent.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Item de GET /api-manager/api/v3/apis (formato do mock-gateway-sensedia). */
@JsonIgnoreProperties(ignoreUnknown = true)
public class SensediaApi {
    public long id;
    public String name;
    public String description;
    public String basePath;
    public String version;
    public String status;
    public int policiesCount;
}

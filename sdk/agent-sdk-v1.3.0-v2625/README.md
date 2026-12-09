<!--
  Copyright IBM Corp. 2024, 2025
-->
# Agent SDK

This readme file contains the details of the folder and file information which are available within the compressed file.

**Folder Structure within the ZIP file**

```bash
agent-sdk-<version>-with-implementation-samples
├── javadocs
│  └── index.html
├── libs
│  ├── controlplane-agentsdk-api-<version>-javadoc.jar
│  ├── controlplane-agentsdk-api-<version>.jar
│  ├── controlplane-agentsdk-core-<version>-javadoc.jar
│  ├── controlplane-agentsdk-core-<version>.jar
│  ├── controlplane-agentsdk-model-<version>-javadoc.jar
│  └── controlplane-agentsdk-model-<version>.jar
├── samples
│  ├── deployment
│  │  ├── .env
│  │  └── docker-compose.yml
│  └── implementation
│     ├── agent-sdk-dependencies
│     │  ├── dependencies.csv
│     │  ├── dependencies.xlsx
│     │  └── pom.xml
│     ├── agent-sdk-managed-implementation
│     │  ├── src
│     │  ├── Dockerfile
│     │  └── build.gradle
│     └── agent-sdk-manual-implementation
│        ├── src
│        ├── Dockerfile
│        └── build.gradle
└── README.md
```

### samples

This folder contains below files/folder

1. deployment -  This folder has compose files to deploy the built docker image of the sample agent implementation.
   * .env - environment variable file which can be modified to configure the agent SDK implementation.
   * docker-compose.yml - A docker-compose.yaml file which can be used to deploy the agent.
2. implementation - This folder contains samples of the agent SDK implementations and the dependencies required for the same.
   * agent-sdk-dependencies - It has the dependent Jar information for the Agent SDK. These must be configured in the build environment for implementation and compilation.
     * dependencies.csv - Java project dependencies in a CSV File format.
     * dependencies.xlsx - Java project dependencies in a Excel File format.
     * pom.xml - If it is desired to use a Maven based project for the agent implementation, use this pom.xml file which has all the dependencies.
   * agent-sdk-managed-implementation - sample gradle based project which implements SdkManagedContext. Use this sample if it is preferred to implement the agent in the Managed approach.
   * agent-sdk-manual-implementation - sample gradle based project which implements SdkManualContext. Use this sample if it is preferred to implement the agent in the Manual approach. This is a skeleton project with methods which require implementation.

### javadocs

This folder contains extracted javadoc combining all the three modules of Agent SDK. Access index.html to view the javadoc of the Agent SDK.

### lib

The Agent SDK has 3 different modules api, core and model. This folder contains the jar and its javadoc files for these modules.
This folder contains the below files.

1. controlplane-agentsdk-api-```<version>```.jar
2. controlplane-agentsdk-core-```<version>```.jar
3. controlplane-agentsdk-model-```<version>```.jar
4. controlplane-agentsdk-api-```<version>```-javadoc.jar
5. controlplane-agentsdk-core-```<version>```-javadoc.jar
6. controlplane-agentsdk-model-```<version>```-javadoc.jar

Note: ```<version>``` is the Jar version number released.

### README.md

You are reading this file.

## Compatibility-matrix

The below table will have the compatibility matrix between the Agent SDK and the Control plane application.


| S.No | Agent Version | Control plane v 11.0.3.x |
| :----: | :-------------: | :------------------------: |
|  1  |    1.0.0.x    |           Yes           |

# Agente Sensedia com o Agent SDK (modo managed). Build com o contexto na pasta kong-test:
#   podman build -t cp-agent-sdk -f agent-sdk/Dockerfile .
# O build instala os 3 JARs do SDK (sdk/.../libs) no repositório Maven e empacota um fat jar.

FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /build
ARG SDK=sdk/agent-sdk-v1.3.0-v2625/libs
ARG SDK_VERSION=1.3.0-v2625

COPY ${SDK}/controlplane-agentsdk-api.jar   /sdk/api.jar
COPY ${SDK}/controlplane-agentsdk-core.jar  /sdk/core.jar
COPY ${SDK}/controlplane-agentsdk-model.jar /sdk/model.jar
RUN for m in api core model; do \
      mvn -q install:install-file -Dfile=/sdk/$m.jar \
        -DgroupId=com.webmethods.api.controlplane.agentsdk \
        -DartifactId=controlplane-agentsdk-$m \
        -Dversion=${SDK_VERSION} -Dpackaging=jar -DgeneratePom=true ; \
    done

COPY agent-sdk/pom.xml ./pom.xml
RUN mvn -q dependency:go-offline
COPY agent-sdk/src ./src
RUN mvn -q -DskipTests package

# Mesma base de runtime dos exemplos do SDK
FROM eclipse-temurin:17.0.15_6-jdk-jammy
COPY --from=build /build/target/agent-sdk-sensedia.jar /agent.jar
ENTRYPOINT ["java", "-jar", "/agent.jar"]

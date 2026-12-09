#
# Copyright IBM Corp. 2024, 2025
#
FROM eclipse-temurin:17.0.15_6-jdk-jammy
ARG JAR_FILE=./build/libs/sample-manual-sdk-project-1.3.0.jar
COPY ${JAR_FILE} agent.jar
ENTRYPOINT ["java","-jar","/agent.jar"]

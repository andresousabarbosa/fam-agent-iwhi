# agent-sdk: agente Sensedia com o Agent SDK da IBM (modo managed)

Mesmo cenário do `agent-sensedia/` (TypeScript), mas usando o **Agent SDK Java** (`sdk/agent-sdk-v1.3.0-v2625`).
Lê os dados do `mock-gateway-sensedia` e cria o runtime `natura-gateway-payment-sensedia-sdk`
(o sufixo `-sdk` evita conflito com o runtime do agente TypeScript).

## Quem faz o quê

| | `agent-sensedia` (TypeScript) | `agent-sdk` (Java + SDK) |
|---|---|---|
| Ciclo (registro, heartbeat, publicação, métricas) | Escrito por nós em `agent-core` | **Feito pelo SDK** |
| Chamadas ao gateway | Escritas por nós (axios) | **Feitas pelo SDK**, a partir dos `RequestBuilder` |
| O que escrevemos | `adapter.ts` | Pedidos HTTP e parsers (pasta `manager/`) |

## Fluxo da coleta de métricas

No modo managed, o nosso código só **descreve** o pedido ao gateway e **converte** a resposta. Quem executa
o `GET` é o SDK. O heartbeat e a lista de APIs seguem o mesmo padrão.

```mermaid
sequenceDiagram
  participant SDK as SDK (core)
  participant MM as MetricsManager (nosso)
  participant MS as mock-gateway-sensedia
  participant CP as Control Plane
  SDK->>MM: build(RequestContext from/to)
  MM-->>SDK: SdkHttpRequest GET /metrics/apis?from&to
  SDK->>MS: GET (executado pelo SDK)
  MS-->>SDK: JSON por API e por status
  SDK->>MM: parseList(resposta)
  MM-->>SDK: List de Metrics
  SDK->>CP: POST /runtimes/{id}/metrics
```

| Etapa | Onde está no código |
|---|---|
| URL do endpoint | `application.properties`, chave `runtime.metrics.url` |
| Montagem do pedido (`from` e `to` vêm do SDK) | `MetricsManager.getMetricsRequestBuilder()` |
| Registro no SDK | `AgentSDKImplementation.getRequestBuilders()` |
| Conversão da resposta | `MetricsManager.parseList()` |

## Arquivos

| Arquivo | Função |
|---|---|
| `src/main/resources/application.properties` | Configuração. Lê as variáveis de ambiente (`.env`). |
| `AgentApplication.java` | Sobe o Spring (sem servidor web) e chama `AgentSdk.initialize(...)`. |
| `config/AgentConfiguration.java` | Lê o `application.properties`. |
| `config/SDKControlPlaneConfig.java` | URL, Basic Auth e TLS do Control Plane. |
| `config/SDKRuntimeConfig.java` | Identificação do runtime (id, nome, tipo, região, local, host). |
| `implementation/AgentSDKImplementation.java` | Contexto do SDK: intervalos, flags e a lista de `RequestBuilder` e parsers. |
| `manager/HeartbeatManager.java` | Saúde: `GET /apis` com resposta 200 vira ACTIVE. |
| `manager/APIManager.java` | `GET /apis` vira `List<API>` do SDK. |
| `manager/MetricsManager.java` | `GET /metrics/apis?from=&to=` vira `Metrics` (por API, por status e do runtime). A janela vem do SDK. |
| `model/` | Classes que espelham o JSON do mock. |
| `pom.xml`, `Dockerfile` | Build: o Dockerfile instala os 3 JARs do SDK e gera um fat jar (Java 17). |

## Executar

```bash
podman build -t cp-agent-sdk -f agent-sdk/Dockerfile .      # contexto: kong-test
podman run -d --name cp-agent-sdk --network cp-demo --restart always --env-file agent-sdk/.env cp-agent-sdk
podman logs -f cp-agent-sdk
```

O mock precisa estar na mesma rede (`cp-demo`).

## Diferenças em relação ao agente TypeScript

- **Intervalos têm limites do SDK** (validados no start): heartbeat de 15 a 900 s, métricas de 60 a 7200 s e sync de assets de 60 a 21600 s. Por isso as métricas saem a cada 60 s (o TypeScript usa 30 s).
- **Sem ícone, país, cidade, latitude e longitude no cadastro.** O `RuntimeConfig` do SDK só tem id, nome, tipo, região, local (texto), host, tags e capacidade. O Control Plane preencheu o país e a cidade a partir do texto de localização, mas não há ícone.
- **TLS:** o SDK valida o certificado com um trust store JKS. Não existe `INSECURE_SSL`. Com `IS_TLS_ENABLED=false` ele usa o trust store do JDK, que aceita o certificado público do SaaS.
- **Publicação em bulk:** o SDK publica as APIs pelo endpoint assíncrono `/apis/bulk/` e acompanha o job. O TypeScript publica uma a uma.
- **Contrato Sensedia não validado:** as rotas e os campos seguem o mock (ver `mock-gateway-sensedia/server.js`).

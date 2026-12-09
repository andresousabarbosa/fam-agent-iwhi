# agent-sensedia

Agente que lê a **Sensedia API Manager** e envia ao Control Plane. É a parte específica da Sensedia:
tudo que fala com o Control Plane está em [`../agent-core`](../agent-core). Este agente só traduz a Sensedia
para o contrato `GatewayAdapter`.

> **Contrato da Sensedia não validado.** As rotas, o header de autenticação e o formato das respostas seguem o
> [`mock-gateway-sensedia`](../mock-gateway-sensedia/server.js), escrito sem a documentação oficial.
> Antes de apontar para um tenant real, confira cada ponto contra a API real.

## Como se divide com o agent-core

```mermaid
flowchart LR
  subgraph agent-sensedia
    IDX[index.ts] --> AD[adapter.ts]
    ICON[icon.ts] --> AD
  end
  subgraph agent-core
    MAIN[main.ts] --> CPA[controlPlaneAgent.ts]
    MAIN --> MET[metrics.ts]
    TYPES[types.ts]
  end
  IDX -->|runAgent adapter| MAIN
  AD -.implementa.- TYPES
  AD -->|HTTP| GW[(mock Sensedia)]
  CPA -->|HTTP Basic| CP[(Control Plane)]
```

| | agent-core | agent-sensedia |
|---|---|---|
| Conhece o Control Plane | Sim | Não |
| Conhece a Sensedia | Não | Sim |
| Decide quando registrar, enviar heartbeat e métricas | Sim | Não |
| Decide o que perguntar à Sensedia e como traduzir | Não | Sim |

## Arquivos

| Arquivo | Função |
|---|---|
| `index.ts` | Ponto de entrada. Lê `SENSEDIA_API_URL` e `SENSEDIA_API_TOKEN` e chama `runAgent(new SensediaAdapter(...))`. |
| `adapter.ts` | Implementa `GatewayAdapter` para a Sensedia. É o único arquivo a mudar para trocar o mock pela API real. |
| `icon.ts` | Ícone do runtime (JPEG em base64) exibido no Control Plane. |
| `.env` | Credenciais do Control Plane, nome e localização do runtime, intervalos e a URL da Sensedia. |
| `Dockerfile` | Compila `agent-core` e `agent-sensedia` e executa `dist/agent-sensedia/index.js`. |

## O adapter: o que chama e como traduz

Constantes no topo do `adapter.ts` (`PATHS` e `AUTH_HEADER`):

| Constante | Valor atual |
|---|---|
| `PATHS.apis` | `/api-manager/api/v3/apis` |
| `PATHS.metrics` | `/api-manager/api/v3/metrics/apis` |
| `AUTH_HEADER` | `Sensedia-Auth` (enviado só se `SENSEDIA_API_TOKEN` estiver definido) |

| Método | Chamada à Sensedia | Tradução |
|---|---|---|
| `init()` | Nenhuma | Marca o instante inicial da janela de métricas. |
| `checkHealth()` | `GET /apis` | Resposta 200 = `true`. Qualquer erro ou outro status = `false`. Não há endpoint de saúde próprio neste contrato. |
| `getApis()` | `GET /apis` | `SensediaApi` vira `GatewayApi`: nome, descrição, versão, status (`INACTIVE` ou `ACTIVE`) e `policiesCount`. Guarda a versão de cada API para usar nas métricas. |
| `getMetrics()` | `GET /metrics/apis?from=&to=` | A janela vai da última coleta até agora. Cada classe 2xx, 4xx e 5xx vira um `StatusBucket` (requisições e três latências). APIs sem nenhuma requisição no período são ignoradas. |

A Sensedia devolve **totais do período**, então o adapter não precisa calcular diferenças. O Kong é diferente:
ele devolve contadores cumulativos.

## O que o agent-core faz com o adapter

A função `runAgent` (em `agent-core/main.ts`) executa, nesta ordem:

1. Valida `CONTROL_PLANE_URL`, `CONTROL_PLANE_USERNAME` e `CONTROL_PLANE_PASSWORD`.
2. Chama `adapter.init()` e `adapter.getApis()`, com até 10 tentativas a cada 3 s (o gateway pode estar subindo). Se esgotar, encerra com erro.
3. Converte as APIs para o formato do Control Plane.
4. Monta o nome do runtime: `<CLIENT_NAME>-gateway-<GATEWAY_LINE>-<provider>`. Aqui: `natura-gateway-payment-sensedia`.
5. Liga o adapter ao core com dois provedores: a saúde (`adapter.checkHealth()`) define o heartbeat ACTIVE ou INACTIVE, e as métricas (`adapter.getMetrics()`) passam por `metrics.ts`.
6. Registra o tipo e o runtime, publica as APIs e agenda o heartbeat e o envio de métricas.

## Configuração (`.env`)

| Variável | Para que serve | Valor atual |
|---|---|---|
| `CONTROL_PLANE_URL`, `CONTROL_PLANE_USERNAME`, `CONTROL_PLANE_PASSWORD` | Acesso ao Control Plane (Basic Auth) | Credenciais reais, não versionar |
| `CONTROL_PLANE_TLS_ENABLED`, `INSECURE_SSL` | TLS com o Control Plane | `true` e `true` |
| `CLIENT_NAME`, `GATEWAY_LINE` | Compõem o nome do runtime | `natura`, `payment` |
| `GATEWAY_PROVIDER` | Informativo. O provider real é o do adapter (`sensedia`); se divergir, o core só emite um aviso | `sensedia` |
| `RUNTIME_REGION`, `RUNTIME_LOCATION`, `RUNTIME_STATE`, `RUNTIME_CITY`, `RUNTIME_LATITUDE`, `RUNTIME_LONGITUDE` | Localização exibida no Control Plane | `rj-east-1`, Rio de Janeiro |
| `RUNTIME_URL` | `host` do runtime, usado pelo botão de abrir no console | `http://localhost:8000` |
| `SENSEDIA_API_URL` | Onde está a Sensedia | `http://mock-gateway-sensedia:8002` |
| `SENSEDIA_API_TOKEN` | Token para o header `Sensedia-Auth` (opcional) | não definido |
| `HEARTBEAT_INTERVAL`, `METRICS_SEND_INTERVAL` | Intervalos em **segundos** | 60 e 30 |
| `DELETE_RUNTIME_BEFORE_REGISTER` | Apaga o runtime ao subir e o registra de novo | `true` |

## Executar

Com o mock rodando na rede `cp-demo` (a partir da pasta `kong-test`):

```bash
podman build -t cp-agent-sensedia -f agent-sensedia/Dockerfile .
podman run -d --name cp-agent-sensedia --network cp-demo --restart always --env-file agent-sensedia/.env cp-agent-sensedia
podman logs -f cp-agent-sensedia
```

Sem container (precisa de `npm ci` na raiz): `npm run dev:sensedia`, com `SENSEDIA_API_URL=http://localhost:8002`.

## Para usar a Sensedia real

Só o `adapter.ts` muda:

1. Ajustar `PATHS` e `AUTH_HEADER` às rotas e ao header reais.
2. Ajustar as interfaces `SensediaApi` e `SensediaApiMetrics` e as conversões em `getApis()` e `getMetrics()` ao formato real das respostas.
3. Se a Sensedia tiver um endpoint de saúde, usá-lo em `checkHealth()` no lugar da lista de APIs.
4. Apontar `SENSEDIA_API_URL` e `SENSEDIA_API_TOKEN` para o tenant.

## Limites atuais

- **Sem reregistro.** Se o runtime for apagado no Control Plane com o agente rodando, o agente continua enviando heartbeat para um ID que não existe.
- **Sem retry** nas chamadas ao Control Plane. As tentativas repetidas existem só na leitura inicial do gateway.
- **APIs lidas e publicadas uma vez**, na partida. Se a Sensedia ganhar ou perder uma API depois, o Control Plane não é atualizado até reiniciar o agente.
- **Sem o campo `relativeWebUrl`** nas APIs publicadas, então o botão de abrir a API no console mostra erro.

Para a mesma Sensedia usando o Agent SDK Java, que cobre vários desses pontos, veja [`../agent-sdk`](../agent-sdk/README.md).

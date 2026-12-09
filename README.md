# Agente Federated API Management: Kong e Sensedia

Cada gateway tem **um mock** (simula o gateway) e **um agente** (lê o gateway e envia ao Control Plane).
O que é comum aos dois agentes fica em `agent-core`.

```mermaid
flowchart LR
  MK[mock-gateway-kong] -->|Admin API + Prometheus| AK[agent-kong]
  MS[mock-gateway-sensedia] -->|API Manager| AS[agent-sensedia]
  AK --> CP[(Control Plane)]
  AS --> CP
  AK -.usa.- CORE[agent-core]
  AS -.usa.- CORE
```

## Estrutura

| Pasta | Para que serve |
|---|---|
| `mock-gateway-kong/` | Simula o Kong. `server.js` expõe `/status`, `/services`, `/plugins` e `/metrics` (Prometheus, contadores cumulativos). `services.json` define as 6 APIs de e-commerce. |
| `mock-gateway-sensedia/` | Simula a API Manager da Sensedia. `server.js` expõe a lista de APIs e as métricas por período. `apis.json` define as 6 APIs de pagamento. **Contrato não validado** (ver abaixo). |
| `agent-core/` | Tudo que fala com o Control Plane, igual para qualquer gateway. |
| `agent-kong/` | Customização do Kong: `adapter.ts` (lê Admin API e Prometheus), `icon.ts`, `index.ts`, `.env`, `Dockerfile`. |
| `agent-sensedia/` | Customização da Sensedia: `adapter.ts`, `icon.ts`, `index.ts`, `.env`, `Dockerfile`. Detalhes em [`agent-sensedia/README.md`](agent-sensedia/README.md). |
| `agent-sdk/` | Mesmo cenário da Sensedia, usando o Agent SDK Java (modo managed). Ver `agent-sdk/README.md`. |
| `RUNBOOK.md` | Passo a passo para compilar, subir, monitorar (logs e runtimes) e descadastrar o ambiente. Ver [`RUNBOOK.md`](RUNBOOK.md). |
| `sdk/` | SDK Java e specs OpenAPI do Control Plane (referência). |

### Arquivos do `agent-core`

| Arquivo | Função |
|---|---|
| `types.ts` | Contrato `GatewayAdapter`: o que cada gateway precisa implementar. |
| `main.ts` | Orquestrador: valida env, lê o gateway, monta o nome do runtime, registra e agenda heartbeat e métricas. |
| `controlPlaneAgent.ts` | Cliente REST do Control Plane (registro, APIs, heartbeat, métricas). |
| `metrics.ts` | Converte as métricas do adapter no payload do Control Plane. |
| `formatter.ts` | Utilitários de log. |

## O que um novo gateway precisa implementar

Só a interface `GatewayAdapter` (`agent-core/types.ts`):

| Método | Responsabilidade |
|---|---|
| `checkHealth()` | O gateway está saudável? Define o heartbeat ACTIVE ou INACTIVE. |
| `getApis()` | Lista as APIs do gateway. |
| `getMetrics()` | Métricas do período desde a última coleta. |
| `init()` (opcional) | Preparação inicial, como a linha de base de contadores. |

Exemplo completo, com o fluxo do `agent-core`, o que cada método chama e a configuração:
[`agent-sensedia/README.md`](agent-sensedia/README.md).

## Nome do runtime

`<CLIENT_NAME>-gateway-<GATEWAY_LINE>-<provider>`, com `provider` definido pelo agente.
Ex.: `natura-gateway-e-commerce-kong`, `natura-gateway-payment-sensedia`.

## Executar

```bash
./run-demo.sh up        # constrói e sobe os 4 containers (podman; CONTAINER_CLI=docker para docker)
./run-demo.sh logs cp-agent-sensedia
./run-demo.sh down
```

Alternativa com compose (sem o `agent-sdk`): `docker compose -f docker-compose.demo.yml up -d --build`.

Sem container (precisa de `npm ci`): `npm run mock:kong`, `npm run dev:kong`, e o equivalente `sensedia`.

Os `.env` ficam em `agent-kong/.env`, `agent-sensedia/.env` e `agent-sdk/.env` (modelos: `.env.example` em cada pasta; os `.env` são ignorados pelo Git). Dentro dos containers a URL do gateway usa o nome do
mock (`http://mock-gateway-kong:8001`); fora, use `http://localhost:8001` e `http://localhost:8002`.

## Para a demo

Derrubar o gateway e mostrar o runtime ficar INACTIVE no heartbeat (e voltar):

```bash
podman exec mock-gateway-kong wget -qO- --post-data='{"up":false}' http://localhost:8001/__mock/health
podman exec mock-gateway-kong wget -qO- --post-data='{"up":true}'  http://localhost:8001/__mock/health
```

Para apagar o runtime e registrar de novo: `node test-runtime-lifecycle.js delete kong`.

## Avisos

- **Sensedia: contrato não validado.** As rotas, o header `Sensedia-Auth` e o formato das respostas foram
  assumidos, sem a documentação oficial. Para um tenant real, ajuste só `agent-sensedia/adapter.ts` (constantes
  `PATHS`, `AUTH_HEADER` e o mapeamento); `agent-core` não muda. Os pontos estão marcados `[SUPOSIÇÃO]` em
  `mock-gateway-sensedia/server.js`.
- **Kong: limitação do plugin Prometheus.** A latência não vem separada por status HTTP; dentro de cada API as
  classes 2xx, 4xx e 5xx recebem a mesma latência média do período.
- **Credenciais.** Os `.env` contêm credenciais reais do Control Plane. Não versionar.

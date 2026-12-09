# Runbook: subir, monitorar e remover o ambiente da demo

Procedimento para um agente (ou uma página HTML) executar a partir do repositório Git. Cada passo traz o comando, o
resultado esperado e como verificar. Todos os comandos rodam na pasta `kong-test`, salvo indicação contrária.

## 0. Visão geral

| Componente | Container | Imagem | Porta no host | Dockerfile |
|---|---|---|---|---|
| Kong simulado | `mock-gateway-kong` | `mock-gateway-kong` | 8001 | `mock-gateway-kong/Dockerfile` |
| Sensedia simulada | `mock-gateway-sensedia` | `mock-gateway-sensedia` | 8002 | `mock-gateway-sensedia/Dockerfile` |
| Agente Kong (TypeScript) | `cp-agent-kong` | `cp-agent-kong` | nenhuma | `agent-kong/Dockerfile` |
| Agente Sensedia (TypeScript) | `cp-agent-sensedia` | `cp-agent-sensedia` | nenhuma | `agent-sensedia/Dockerfile` |
| Agente Sensedia (SDK Java) | `cp-agent-sdk` | `cp-agent-sdk` | nenhuma | `agent-sdk/Dockerfile` |

Rede: `cp-demo` (os containers se encontram pelo nome, por exemplo `http://mock-gateway-kong:8001`).

Runtimes criados no Control Plane:

| Runtime | Criado por |
|---|---|
| `natura-gateway-e-commerce-kong` | `cp-agent-kong` |
| `natura-gateway-payment-sensedia` | `cp-agent-sensedia` |
| `natura-gateway-payment-sensedia-sdk` | `cp-agent-sdk` |

Ordem obrigatória: **rede, mocks, agentes**. Os agentes leem o gateway ao iniciar.

## 1. Pré-requisitos

| Item | Como verificar | Esperado |
|---|---|---|
| Podman | `podman --version` | Qualquer versão 4 ou superior |
| Podman machine (macOS e Windows) | `podman machine list --format '{{.Name}} {{.Running}}'` | `Running` = `true`. Se não, `podman machine start` (pode falhar nas primeiras tentativas; repita até 3 vezes) |
| Portas 8001 e 8002 livres | `lsof -nP -iTCP:8001 -iTCP:8002 -sTCP:LISTEN` | Sem saída |
| Acesso à internet | `curl -sI https://registry-1.docker.io` | Resposta HTTP (as imagens base são baixadas) |
| Arquivos `.env` | Ver passo 2 | Existem os 3 |

Não é preciso Node nem Java no host. A compilação acontece dentro das imagens.

## 2. Obter o código e configurar as credenciais

```bash
git clone <URL-DO-REPOSITORIO>
cd <repositorio>/kong-test
```

Os `.env` **não devem estar no Git** (têm credenciais). Cada pasta tem um `.env.example` sem segredos. Copie e preencha:

```bash
for d in agent-kong agent-sensedia agent-sdk; do [ -f $d/.env ] || cp $d/.env.example $d/.env; done
```

Depois edite os três `.env` e preencha `CONTROL_PLANE_URL`, `CONTROL_PLANE_USERNAME` e `CONTROL_PLANE_PASSWORD`.
Arquivos usados:

| Arquivo | Usado por |
|---|---|
| `agent-kong/.env` | `cp-agent-kong` |
| `agent-sensedia/.env` | `cp-agent-sensedia` |
| `agent-sdk/.env` | `cp-agent-sdk` |

Variáveis obrigatórias nos três:

| Variável | Descrição |
|---|---|
| `CONTROL_PLANE_URL` | URL do Control Plane, por exemplo `https://dev5468355.a-vir-d1.apicp.ipaas.automation.ibm.com` |
| `CONTROL_PLANE_USERNAME` | No SaaS, o Instance ID |
| `CONTROL_PLANE_PASSWORD` | No SaaS, a API Key |

Verificação (não imprime segredos):

```bash
for f in agent-kong agent-sensedia agent-sdk; do
  grep -q '^CONTROL_PLANE_PASSWORD=.\+' $f/.env && echo "ok   $f/.env" || echo "FALTA $f/.env"
done
```

## 3. Compilar as imagens

Cada comando deve terminar sem erro. O contexto é sempre `.` (a pasta `kong-test`), exceto nos mocks.

```bash
podman network exists cp-demo || podman network create cp-demo

podman build -t mock-gateway-kong     -f mock-gateway-kong/Dockerfile     mock-gateway-kong
podman build -t mock-gateway-sensedia -f mock-gateway-sensedia/Dockerfile mock-gateway-sensedia
podman build -t cp-agent-kong         -f agent-kong/Dockerfile            .
podman build -t cp-agent-sensedia     -f agent-sensedia/Dockerfile        .
podman build -t cp-agent-sdk          -f agent-sdk/Dockerfile             .
```

| Imagem | Tempo aproximado | Observação |
|---|---|---|
| Mocks | Segundos | Sem dependências |
| Agentes TypeScript | 1 a 3 min | Instala dependências e compila |
| `cp-agent-sdk` | 3 a 8 min na primeira vez | Maven baixa as dependências; as próximas builds usam cache |

Verificar: `podman images --format '{{.Repository}}:{{.Tag}}' | grep -E "mock-gateway|cp-agent"` deve listar as 5 imagens.

Falha comum no `cp-agent-sdk`: `package com.fasterxml.jackson... does not exist` indica dependência faltando no `pom.xml`.

## 4. Subir os containers

Remova antes qualquer container antigo com o mesmo nome (idempotente) e suba na ordem:

```bash
for c in mock-gateway-kong mock-gateway-sensedia cp-agent-kong cp-agent-sensedia cp-agent-sdk; do
  podman rm -f $c >/dev/null 2>&1 || true
done

podman run -d --name mock-gateway-kong     --network cp-demo -p 8001:8001 --restart always mock-gateway-kong
podman run -d --name mock-gateway-sensedia --network cp-demo -p 8002:8002 --restart always mock-gateway-sensedia

podman run -d --name cp-agent-kong     --network cp-demo --restart always --env-file agent-kong/.env     cp-agent-kong
podman run -d --name cp-agent-sensedia --network cp-demo --restart always --env-file agent-sensedia/.env cp-agent-sensedia
podman run -d --name cp-agent-sdk      --network cp-demo --restart always --env-file agent-sdk/.env       cp-agent-sdk
```

O script `./run-demo.sh up` faz os passos 3 e 4, **sem o `cp-agent-sdk`**.

Verificar os mocks antes de seguir:

```bash
curl -s -o /dev/null -w "kong=%{http_code}\n"     http://localhost:8001/status
curl -s -o /dev/null -w "sensedia=%{http_code}\n" http://localhost:8002/api-manager/api/v3/apis
```

Esperado: `kong=200` e `sensedia=200`.

## 5. Verificar que subiu

### 5.1 Estado dos containers

```bash
podman ps -a --filter name=mock-gateway --filter name=cp-agent --format '{{.Names}}\t{{.State}}\t{{.Status}}'
```

Esperado: os 5 em `running`. Para JSON: `podman ps -a --format json` (campos `Names`, `State`, `Status`, `StartedAt`).

### 5.2 Registro no Control Plane

Aguarde cerca de 30 a 60 s (o `cp-agent-sdk` leva um pouco mais por causa da JVM) e então consulte o Control Plane (ver passo 6).

### 5.3 Frases nos logs que indicam sucesso

| Container | Frase esperada | Significado |
|---|---|---|
| `cp-agent-kong` e `cp-agent-sensedia` | `✅ Runtime '<nome>' registrado` | Runtime criado (HTTP 201) |
| mesmos | `✅ API <nome> publicada com sucesso` (6 vezes) | APIs publicadas |
| mesmos | `💓 Heartbeat enviado para '<nome>'` | Heartbeat OK |
| mesmos | `✅ Métricas enviadas com sucesso para '<nome>'` | Métricas OK (a primeira após cerca de 30 s) |
| `cp-agent-sdk` | `Control Plane is healthy` | Control Plane respondeu `UP` |
| `cp-agent-sdk` | `Runtime is successfully registered to webMethods API Control Plane.` | Runtime criado |
| mocks | `[kong-mock] GET /status` ou `[sensedia-mock] GET /...` | O agente está consultando o gateway |

Frases que indicam problema:

| Frase | Causa provável |
|---|---|
| `Gateway indisponível (tentativa N/10)` | O mock ainda subindo ou fora da rede `cp-demo`. Após 10 tentativas o agente encerra. |
| `Missing Control Plane environment variables` | `.env` sem `CONTROL_PLANE_*` |
| `Metrics sync interval should not be less than 60 seconds` | `cp-agent-sdk` com `METRICS_SEND_INTERVAL` abaixo de 60 |
| `heartbeat INACTIVE` (agentes TypeScript) | O gateway simulado está derrubado (ver passo 8) |
| `ReadTimeoutException` no `cp-agent-sdk` | Timeout pontual na chamada ao Control Plane. O SDK tenta de novo no ciclo seguinte. Só é problema se persistir. |

## 6. Listar e verificar os runtimes no Control Plane

Autenticação: HTTP Basic com `CONTROL_PLANE_USERNAME:CONTROL_PLANE_PASSWORD`. Leia só as três variáveis do `.env`:

```bash
getv() { grep -E "^$1=" "$2" | head -1 | cut -d= -f2-; }
CONTROL_PLANE_URL=$(getv CONTROL_PLANE_URL agent-sensedia/.env)
AUTH=$(printf '%s:%s' "$(getv CONTROL_PLANE_USERNAME agent-sensedia/.env)" "$(getv CONTROL_PLANE_PASSWORD agent-sensedia/.env)" | base64)
```

**Não use `source` nem `. arquivo.env`.** Os `.env` têm comentários e valores com espaços (por exemplo
`ENVIRONMENT_NAME=AMERICAS DEMO`) que o shell tenta executar como comando e o carregamento falha.
O `--env-file` do Podman lê o formato corretamente.

| Ação | Comando | Resposta |
|---|---|---|
| Listar runtimes | `curl -sk -H "Authorization: Basic $AUTH" "$CONTROL_PLANE_URL/api/assetcatalog/v1/runtimes?size=100"` | `200` e um **array JSON**. Cada item tem `id`, `name`, `type`, `deploymentType`, `created`, `lastModified` e `owner` |
| Detalhar um runtime | `curl -sk -H "Authorization: Basic $AUTH" "$CONTROL_PLANE_URL/api/assetcatalog/v1/runtimes/<id>"` | `200`, ou `404` se não existe |
| Listar APIs de um runtime | `curl -sk -H "Authorization: Basic $AUTH" "$CONTROL_PLANE_URL/api/assetcatalog/v1/runtimes/<id>/apis"` | `200`. Esperado: 6 APIs (`name`, `version`, `status`, `policiesCount`) |

O Control Plane do tenant contém **outros runtimes que não são da demo** (por exemplo `runtime-kong-gateway-prod`).
Para isolar os da demo, filtre pelo prefixo do `id`:

```bash
curl -sk -H "Authorization: Basic $AUTH" "$CONTROL_PLANE_URL/api/assetcatalog/v1/runtimes?size=100" \
  | python3 -c "import sys,json;[print(x['id'],x['type']) for x in json.load(sys.stdin) if x['id'].startswith('natura-gateway-')]"
```

Esperado após a subida: `natura-gateway-e-commerce-kong KONG`, `natura-gateway-payment-sensedia SENSEDIA` e `natura-gateway-payment-sensedia-sdk SENSEDIA`.

A API **não devolve** o estado do heartbeat nem o status ativo na listagem. Para saber se o agente está vivo, use os logs (5.3).
Os dados de heartbeat e métricas aparecem no console do Control Plane (Insights).

## 7. Capturar os logs de cada container

### 7.1 Comandos

| Objetivo | Comando |
|---|---|
| Últimas N linhas | `podman logs --tail 100 <container>` |
| Com data e hora | `podman logs --timestamps --tail 100 <container>` |
| Apenas o que é novo (por exemplo, nos últimos 30 s) | `podman logs --since 30s <container>` |
| Acompanhar em tempo real | `podman logs -f --tail 50 <container>` |

Nomes: `mock-gateway-kong`, `mock-gateway-sensedia`, `cp-agent-kong`, `cp-agent-sensedia`, `cp-agent-sdk`.

Observações:

- `podman logs` junta stdout e stderr. Os logs do `cp-agent-sdk` trazem exceções com muitas linhas começando por `at `; filtre com `grep -v "^\s*at "` para exibir.
- Os logs dos mocks têm uma linha por requisição (`[kong-mock] GET /metrics`). O agente TypeScript consulta o mock a cada 30 s, e o `cp-agent-sdk` a cada 15 s (heartbeat) e 60 s (métricas).
- Com `--restart always`, o container volta sozinho após uma falha. `podman ps` mostra `Restarts` crescendo.

### 7.2 Padrão para uma página HTML

Uma página no navegador **não executa `podman`**. As opções são:

| Opção | Como | Observação |
|---|---|---|
| **A. Pequeno servidor local** (recomendada) | Um processo no host que executa `podman` e expõe `GET /api/containers`, `GET /api/logs/<nome>?tail=200` e `GET /api/runtimes` | A página só chama esse servidor. Os segredos ficam no servidor |
| B. API REST do Podman | Usar o socket da API (ver abaixo) e chamar `GET /v4.0.0/libpod/containers/<nome>/logs?stdout=true&stderr=true&tail=200` | Não há autenticação: não exponha fora do localhost. O navegador não fala com socket Unix, então exige um proxy |
| C. Arquivos de log | Gravar `podman logs --timestamps <c> > logs/<c>.log` periodicamente e a página lê os arquivos | Mais simples, com atraso |

Regras para qualquer opção:

- Consulte **só os 5 nomes da demo**, nunca todos os containers do host (há outros, como `oracle-23ai` e `pulsar-*`).
- Faça polling a cada 2 a 5 s com `--since` para trazer só o novo, em vez de reler tudo.
- Limite o tamanho exibido (por exemplo, 500 linhas por container).
- Nunca envie `.env` nem a senha ao navegador. A página não precisa delas se o servidor chama o Control Plane.

Socket da API do Podman:

| Sistema | Como obter o caminho | Observação |
|---|---|---|
| macOS e Windows (podman machine) | `podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}'` | Testado: responde à API. Use este caminho. |
| Linux | `podman info --format '{{.Host.RemoteSocket.Path}}'` e `systemctl --user start podman.socket` | |

No macOS, o `podman info` indica `/run/user/<uid>/podman/podman.sock`, caminho que **não existe no host** (é o do interior da VM).
Exemplo de teste: `curl --unix-socket "$SOCK" "http://d/v4.0.0/libpod/containers/json?all=true"`.

Endpoints do Podman úteis (opção B), todos `GET`:

| Dado | Endpoint |
|---|---|
| Lista e estado | `/v4.0.0/libpod/containers/json?all=true` |
| Logs | `/v4.0.0/libpod/containers/<nome>/logs?stdout=true&stderr=true&tail=200&timestamps=true` |
| Inspeção | `/v4.0.0/libpod/containers/<nome>/json` |

## 8. Operações durante a demo

| Ação | Comando |
|---|---|
| Parar um agente (o runtime deixa de receber heartbeat) | `podman stop cp-agent-sensedia` |
| Iniciar um agente | `podman start cp-agent-sensedia` |
| Reiniciar | `podman restart cp-agent-sensedia` |
| Derrubar o gateway Kong simulado (heartbeat vira INACTIVE) | `curl -XPOST localhost:8001/__mock/health -d '{"up":false}'` |
| Religar o Kong simulado | `curl -XPOST localhost:8001/__mock/health -d '{"up":true}'` |
| Derrubar ou religar a Sensedia simulada | O mesmo, com a porta `8002` |
| Estado do gateway simulado | `curl localhost:8001/__mock/health` |

O `__mock/health` existe só nos mocks.

Ao iniciar, `cp-agent-kong` e `cp-agent-sensedia` **apagam e recriam** o runtime (`DELETE_RUNTIME_BEFORE_REGISTER=true`).
Já o `cp-agent-sdk` registra sem apagar; se o runtime existir, o SDK reregistra.

## 9. Descadastrar o ambiente

A ordem importa: **pare os agentes primeiro**. Se o agente estiver rodando, ele continua enviando heartbeat e
com `--restart always` o container volta.

### 9.1 Remover os runtimes do Control Plane

Pare os agentes e apague cada runtime:

```bash
podman stop cp-agent-kong cp-agent-sensedia cp-agent-sdk

for R in natura-gateway-e-commerce-kong natura-gateway-payment-sensedia natura-gateway-payment-sensedia-sdk; do
  echo "$R -> $(curl -sk -o /dev/null -w '%{http_code}' -X DELETE -H "Authorization: Basic $AUTH" \
        "$CONTROL_PLANE_URL/api/assetcatalog/v1/runtimes/$R")"
done
```

| Resposta | Significado |
|---|---|
| `200` | Runtime apagado |
| `404` | O runtime já não existia (aceitável) |

Verificar: o `GET` do runtime deve devolver `404`, e a listagem filtrada por `natura-gateway-` deve ficar vazia.

Alternativa para um runtime só: `node test-runtime-lifecycle.js delete kong` ou `delete sensedia` (precisa de Node no host).

**Nunca apague runtimes que não comecem por `natura-gateway-`.** O tenant tem runtimes de outras pessoas e equipes.

### 9.2 Remover containers, rede e imagens

```bash
for c in cp-agent-kong cp-agent-sensedia cp-agent-sdk mock-gateway-kong mock-gateway-sensedia; do
  podman rm -f $c
done
podman network rm cp-demo
podman rmi -f localhost/cp-agent-kong localhost/cp-agent-sensedia localhost/cp-agent-sdk \
              localhost/mock-gateway-kong localhost/mock-gateway-sensedia
```

Verificar:

```bash
podman ps -a --format '{{.Names}}' | grep -E "mock-gateway|cp-agent"   # sem saída
podman images --format '{{.Repository}}' | grep -E "mock-gateway|cp-agent"   # sem saída
```

Não use `podman system prune` nem `podman rmi -a`: apagariam imagens e containers de outros projetos
(`oracle-23ai`, `pulsar-*` e outros).

As imagens `<none>` que ficam depois de rebuilds são camadas antigas. Remova só as que você tem certeza de que são desta demo
(`podman image inspect <id> --format '{{.Config.Cmd}}'` mostra `node dist/agent-...` ou `java -jar`).

## 10. Sequência completa, em ordem (resumo para o agente)

1. Verificar pré-requisitos (passo 1).
2. `git clone` e criar os 3 `.env` com as credenciais (passo 2).
3. Criar a rede `cp-demo` e compilar as 5 imagens (passo 3).
4. Subir os 2 mocks, confirmar `200` em ambos, e depois os 3 agentes (passo 4).
5. Esperar 60 s e verificar os containers, os logs e os 3 runtimes (passos 5 e 6).
6. Monitorar com `podman logs` (passo 7).
7. Para encerrar: parar os agentes, apagar os 3 runtimes, remover containers, rede e imagens (passo 9).

## 11. Pontos de atenção

- **Credenciais.** Os `.env` contêm a credencial real do Control Plane. Coloque `**/.env` no `.gitignore` e versione
  só um `.env.example` com valores vazios. Se algum `.env` já foi enviado ao Git, considere a credencial exposta e troque-a.
- **Imagem amd64 em Mac ARM.** As imagens base são puxadas para a arquitetura da máquina. Se a build falhar por
  arquitetura, force com `--platform linux/amd64`.
- **Portas 8001 e 8002** ficam publicadas no host. Em uma máquina compartilhada, só o localhost deve acessá-las.
- **Contrato da Sensedia não validado.** Os mocks da Sensedia seguem um formato assumido (ver `agent-sensedia/README.md`).
- **`docker-compose.demo.yml` não foi testado e não inclui o `cp-agent-sdk`.** Use os comandos `podman run` deste runbook.
- **O `run-demo.sh` não inclui o `cp-agent-sdk`.**
- **Heartbeat do SDK.** O `cp-agent-sdk` pode registrar `ReadTimeoutException` em chamadas isoladas ao Control Plane.
  Vimos um caso em uso normal, sem efeito persistente.

# FAM demo: HTML + ponte local Podman

## Executar no Mac

1. Clone já existente: `~/projetos/fam-agent-iwhi`.
2. Preencha `agent-kong/.env`, `agent-sensedia/.env` e `agent-sdk/.env` com base nos `.env.example`. Não copie credenciais para o HTML.
3. Inicie a máquina Podman: `podman machine start` (se necessário).
4. Extraia este ZIP e execute na pasta extraída:

```bash
python3 server.py
```

5. Abra **http://127.0.0.1:8765**. Não abra o `index.html` diretamente: o navegador sozinho não pode executar Podman.

Se o repositório estiver em outro local:

```bash
FAM_REPO=/caminho/fam-agent-iwhi python3 server.py
```

## Recursos

- Verificação de pré-requisitos e estado dos cinco containers.
- Build das cinco imagens e subida dos dois mocks antes dos três agentes.
- Stop, start e restart de cada container, exclusivamente da demo.
- Toggle de saúde nos mocks via `__mock/health`.
- Logs individuais dos cinco containers, com limite de linhas.
- Remoção **somente dos containers** da demo; não apaga runtimes SaaS, imagens ou redes automaticamente.

## Limites e segurança

- A ponte escuta **somente `127.0.0.1`**, não `0.0.0.0`.
- Não exponha a porta 8765 à rede, a túneis públicos ou a proxy reverso. A ponte não tem login e permite controlar containers da demo.
- Todos os nomes de containers e operações são allowlisted. Não aceita comandos shell arbitrários.
- Credenciais permanecem nos arquivos `.env` locais; o navegador não recebe segredos.
- **Não implementamos exclusão automática de runtimes no SaaS**: é uma ação consequencial e deve ser feita separadamente após conferência dos IDs com prefixo `natura-gateway-`.
- **`podman stop` não equivale a simular falha do gateway**: use o toggle de saúde dos mocks para observar `INACTIVE` sem parar o processo HTTP.
- Agentes TypeScript podem apagar/recriar runtimes ao iniciar (`DELETE_RUNTIME_BEFORE_REGISTER=true`). Confira antes de usar Start/Restart.
- O arquivo `index.html` inclui uma simulação conceitual para Federation e Developer Portal; somente a seção **Ambiente local** chama a ponte real.

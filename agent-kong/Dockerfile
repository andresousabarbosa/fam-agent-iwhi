# Agente kong. Build com o contexto na pasta kong-test:
#   podman build -t cp-agent-kong -f agent-kong/Dockerfile .
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY agent-core/ ./agent-core/
COPY agent-kong/ ./agent-kong/
RUN npm run build && npm prune --omit=dev

USER node
CMD ["node", "dist/agent-kong/index.js"]

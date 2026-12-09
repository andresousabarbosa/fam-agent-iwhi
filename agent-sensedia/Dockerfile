# Agente sensedia. Build com o contexto na pasta kong-test:
#   podman build -t cp-agent-sensedia -f agent-sensedia/Dockerfile .
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY agent-core/ ./agent-core/
COPY agent-sensedia/ ./agent-sensedia/
RUN npm run build && npm prune --omit=dev

USER node
CMD ["node", "dist/agent-sensedia/index.js"]

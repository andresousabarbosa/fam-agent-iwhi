# Mock do gateway sensedia (sem dependências externas).
#   podman build -t mock-gateway-sensedia -f mock-gateway-sensedia/Dockerfile mock-gateway-sensedia
FROM node:20-alpine

WORKDIR /app
COPY . .
USER node
CMD ["node", "server.js"]

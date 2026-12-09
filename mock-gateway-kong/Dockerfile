# Mock do gateway kong (sem dependências externas).
#   podman build -t mock-gateway-kong -f mock-gateway-kong/Dockerfile mock-gateway-kong
FROM node:20-alpine

WORKDIR /app
COPY . .
USER node
CMD ["node", "server.js"]

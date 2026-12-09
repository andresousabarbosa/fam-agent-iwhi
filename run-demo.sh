#!/usr/bin/env bash
# Sobe a demo com podman/docker puro (sem compose).
# Uso: ./run-demo.sh [up|down|logs]   (padrão: up). CLI: variável CONTAINER_CLI (padrão: podman)
set -euo pipefail
cd "$(dirname "$0")"
CLI="${CONTAINER_CLI:-podman}"
NET=cp-demo

case "${1:-up}" in
  up)
    "$CLI" network exists "$NET" 2>/dev/null || "$CLI" network create "$NET" >/dev/null
    "$CLI" build -t mock-gateway-kong -f mock-gateway-kong/Dockerfile mock-gateway-kong
    "$CLI" build -t mock-gateway-sensedia -f mock-gateway-sensedia/Dockerfile mock-gateway-sensedia
    "$CLI" build -t cp-agent-kong -f agent-kong/Dockerfile .
    "$CLI" build -t cp-agent-sensedia -f agent-sensedia/Dockerfile .
    for c in mock-gateway-kong mock-gateway-sensedia cp-agent-kong cp-agent-sensedia; do "$CLI" rm -f "$c" >/dev/null 2>&1 || true; done
    "$CLI" run -d --name mock-gateway-kong --network "$NET" -p 8001:8001 --restart always mock-gateway-kong
    "$CLI" run -d --name mock-gateway-sensedia --network "$NET" -p 8002:8002 --restart always mock-gateway-sensedia
    "$CLI" run -d --name cp-agent-kong --network "$NET" --restart always --env-file agent-kong/.env cp-agent-kong
    "$CLI" run -d --name cp-agent-sensedia --network "$NET" --restart always --env-file agent-sensedia/.env cp-agent-sensedia
    ;;
  down)
    for c in cp-agent-kong cp-agent-sensedia mock-gateway-kong mock-gateway-sensedia; do "$CLI" rm -f "$c" >/dev/null 2>&1 || true; done
    ;;
  logs)
    "$CLI" logs -f "${2:-cp-agent-kong}"
    ;;
esac

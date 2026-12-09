#!/usr/bin/env node

/**
 * Script de Teste do Ciclo de Vida do Runtime Kong no SaaS:
 * 1. Registrar Runtime (POST /api/assetcatalog/v1/runtimes)
 * 2. Enviar Heartbeat (POST /api/engine/v2/runtimes/heartbeat)
 * 3. Consultar e Listar Runtime (GET /api/assetcatalog/v1/runtimes/{id})
 * 4. Excluir Runtime (DELETE /api/assetcatalog/v1/runtimes/{id})
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const axios = require('axios');

function loadEnv(file) {
  if (!fs.existsSync(file)) return false;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
  return true;
}

// Uso: node test-runtime-lifecycle.js [register|delete] [kong|sensedia|<arquivo-env>]
// O gateway alvo define qual .env é lido (agent-kong/.env por padrão) e, a partir dele, o runtime.
const args = process.argv.slice(2);
const action = args.includes('delete') ? 'delete' : 'register';
const target = args.find((a) => a !== 'register' && a !== 'delete') || 'kong';
const envFile = fs.existsSync(target) ? path.resolve(target) : path.join(__dirname, `agent-${target}`, '.env');
if (!loadEnv(envFile)) {
  console.error(`❌ Arquivo de env não encontrado: ${envFile}`);
  process.exit(1);
}

const slug = (v) => String(v).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const provider = (process.env.GATEWAY_PROVIDER || '').trim().toLowerCase();
const derivedName = [process.env.CLIENT_NAME, 'gateway', process.env.GATEWAY_LINE, provider]
  .filter(Boolean)
  .map(slug)
  .join('-');
const hasNamingParams = Boolean(process.env.CLIENT_NAME && process.env.GATEWAY_LINE);

const cpUrl = process.env.CONTROL_PLANE_URL || 'https://dev5468355.a-vir-d1.apicp.ipaas.automation.ibm.com';
const username = process.env.CONTROL_PLANE_USERNAME || process.env.CONTROL_PLANE_INSTANCE_ID;
const password = process.env.CONTROL_PLANE_PASSWORD || process.env.CONTROL_PLANE_API_KEY;
const runtimeId = process.env.RUNTIME_ID || (hasNamingParams ? derivedName : 'kong-local-docker-01');
const runtimeName = process.env.RUNTIME_NAME || (hasNamingParams ? derivedName : 'Kong Local Docker Lab');
const runtimeType = process.env.RUNTIME_TYPE || (provider ? provider.toUpperCase() : 'KONG');
const providerLabel = provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : 'Kong';

const auth = Buffer.from(`${username}:${password}`).toString('base64');
const httpsAgent = new https.Agent({ rejectUnauthorized: process.env.CONTROL_PLANE_TLS_ENABLED !== 'false' });

const client = axios.create({
  baseURL: cpUrl,
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Basic ${auth}`,
  },
  httpsAgent,
  timeout: 15000,
  validateStatus: () => true,
});

// SVG Icon do Kong
const kongIcon = "data:image/svg+xml;base64,PHN2ZyB4bWxuczp4bGluaz0iaHR0cDovL3d3dy53My5vcmcvMTk5OS94bGluayIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiBoZWlnaHQ9IjQwIiB2aWV3Qm94PSIwIDAgNDUgNDAiIGZpbGw9Im5vbmUiIHdpZHRoPSI0NSIgPgogICAgICAgICAgICAgICAgPGcgY2xpcC1wYXRoPSJ1cmwoI2NsaXAwXzExM183MTgpIiBmaWxsPSJub25lIj4KICAgICAgICAgICAgICAgICAgICA8cGF0aCBkPSJNMTQuNjI0IDMyLjc3OUwxMy41MzAyIDM0LjE2MjFMMTYuMDA1MSAzOC4wMTQ2TDE1Ljc0NyAzOS43OTYySDI2LjI0NjNMMjYuOTczMSAzOC4wMTQ2TDIyLjc1MDIgMzIuNzc5SDE0LjYyNFoiIGZpbGw9InVybCgmcXVvdDsjcGFpbnQwX2xpbmVhcl8xMTNfNzE4JnF1b3Q7KSI+PC9wYXRoPgogICAgICAgICAgICAgICAgICAgIDxwYXRoIGQ9Ik0yMC4zNjYxIDkuMzM0MzdMMTYuNTY4NCAxNS45NTY4TDM1LjA5MiAzNy43OTM4TDM0LjU2NSAzOS43OTYySDQzLjA2MTlMNDQuNTk5MSAzMi42OTE5TDI0Ljc3ODEgOS4zMzA3NUwyMC4zNjYxIDkuMzM0MzdaIiBmaWxsPSJ1cmwoJnF1b3Q7I3BhaW50MV9saW5lYXJfMTEzXzcxOCZxdW90OykiPjwvcGF0aD4KICAgICAgICAgICAgICAgICAgICA8cGF0aCBkPSJNMjIuODg4MyA0LjM1NThMMjEuMDgyMSA3LjY2ODgySDI1LjU2M0wzMy4yNTMxIDE2Ljc4NkwzNy44MjQ4IDEzLjA0NTdWMTAuNjcwNUwzNi4yMzY4IDguNDQ3M0wzNy40MTA1IDcuMjMwNzJMMjguMjM3OCAwTDIyLjg4ODMgNC4zNTU4WiIgZmlsbD0idXJsKCZxdW90OyNwYWludDJfbGluZWFyXzExM183MTgmcXVvdDspIj48L3BhdGg+CiAgICAgICAgICAgICAgICAgICAgPHBhdGggZD0iTTkuMTAwMDYgMjIuODEwOUg2LjU5NjA5TDAgMzEuMTUzM1YzOS43OTYySDcuMDc1ODNMOC4zMjU5OSAzOC4xNzc1TDEzLjc4NDYgMzEuMTM1MkgyMS42ODE3TDI0LjExMyAyNy40MjM4TDE1LjU1MDggMTcuMzAwMUw5LjEwMDA2IDIyLjgxMDlaIiBmaWxsPSJ1cmwoJnF1b3Q7I3BhaW50M19saW5lYXJfMTEzXzcxOCZxdW90OykiPjwvcGF0aD4KICAgICAgICAgICAgICAgIDwvZz4KICAgICAgICAgICAgICAgIDxkZWZzPgogICAgICAgICAgICAgICAgICAgIDxsaW5lYXJHcmFkaWVudCBpZD0icGFpbnQwX2xpbmVhcl8xMTNfNzE4IiB4MT0iMC4wMzcxMTMyIiB5MT0iMzkuNzczNCIgeDI9IjM0LjU3MjMiIHkyPSI0Ljk5MTA1IiBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgICAgICAgICAgICAgICAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMxMTU1Q0IiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMURCNTdDIj48L3N0b3A+CiAgICAgICAgICAgICAgICAgICAgPC9saW5lYXJHcmFkaWVudD4KICAgICAgICAgICAgICAgICAgICA8bGluZWFyR3JhZGllbnQgaWQ9InBhaW50MV9saW5lYXJfMTEzXzcxOCIgeDE9IjAuMDM3MTMzMiIgeTE9IjM5Ljc3MzQiIHgyPSIzNC41NzIzIiB5Mj0iNC45OTEwMSIgZ3JhZGllbnRVbml0cz0idXNlclNwYWNlT25Vc2UiPgogICAgICAgICAgICAgICAgICAgICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMTE1NUNCIj48L3N0b3A+CiAgICAgICAgICAgICAgICAgICAgICAgIDxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzFEQjU3QyI+PC9zdG9wPgogICAgICAgICAgICAgICAgICAgIDwvbGluZWFyR3JhZGllbnQ+CiAgICAgICAgICAgICAgICAgICAgPGxpbmVhckdyYWRpZW50IGlkPSJwYWludDJfbGluZWFyXzExM183MTgiIHgxPSIwLjAzNzEwOTEiIHkxPSIzOS43NzM0IiB4Mj0iMzQuNTcyMyIgeTI9IjQuOTkxMDMiIGdyYWRpZW50VW5pdHM9InVzZXJTcGFjZU9uVXNlIj4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzExNTVDQiI+PC9zdG9wPgogICAgICAgICAgICAgICAgICAgICAgICA8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxREI1N0MiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICA8L2xpbmVhckdyYWRpZW50PgogICAgICAgICAgICAgICAgICAgIDxsaW5lYXJHcmFkaWVudCBpZD0icGFpbnQzX2xpbmVhcl8xMTNfNzE4IiB4MT0iMC4wMzcxMjMyIiB5MT0iMzkuNzczNCIgeDI9IjM0LjU3MjMiIHkyPSI0Ljk5MTAzIiBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgICAgICAgICAgICAgICAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMxMTU1Q0IiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMURCNTdDIj48L3N0b3A+CiAgICAgICAgICAgICAgICAgICAgPC9saW5lYXJHcmFkaWVudD4KICAgICAgICAgICAgICAgICAgICA8Y2xpcFBhdGggaWQ9ImNsaXAwXzExM183MTgiPgogICAgICAgICAgICAgICAgICAgICAgICA8cmVjdCB3aWR0aD0iNDQuNiIgaGVpZ2h0PSI0MCIgZmlsbD0id2hpdGUiPjwvcmVjdD4KICAgICAgICAgICAgICAgICAgICA8L2NsaXBQYXRoPgogICAgICAgICAgICAgICAgPGxpbmVhckdyYWRpZW50IGlkPSJwYWludDBfbGluZWFyXzExM183MTgiIHgxPSIwLjAzNzExMzIiIHkxPSIzOS43NzM0IiB4Mj0iMzQuNTcyMyIgeTI9IjQuOTkxMDUiIGdyYWRpZW50VW5pdHM9InVzZXJTcGFjZU9uVXNlIj4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzExNTVDQiI+PC9zdG9wPgogICAgICAgICAgICAgICAgICAgICAgICA8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxREI1N0MiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICA8L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0icGFpbnQxX2xpbmVhcl8xMTNfNzE4IiB4MT0iMC4wMzcxMzMyIiB5MT0iMzkuNzczNCIgeDI9IjM0LjU3MjMiIHkyPSI0Ljk5MTAxIiBncmFkaWVudFVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+CiAgICAgICAgICAgICAgICAgICAgICAgIDxzdG9wIHN0b3AtY29sb3I9IiMxMTU1Q0IiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMURCNTdDIj48L3N0b3A+CiAgICAgICAgICAgICAgICAgICAgPC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9InBhaW50Ml9saW5lYXJfMTEzXzcxOCIgeDE9IjAuMDM3MTA5MSIgeTE9IjM5Ljc3MzQiIHgyPSIzNC41NzIzIiB5Mj0iNC45OTEwMyIgZ3JhZGllbnRVbml0cz0idXNlclNwYWNlT25Vc2UiPgogICAgICAgICAgICAgICAgICAgICAgICA8c3RvcCBzdG9wLWNvbG9yPSIjMTE1NUNCIj48L3N0b3A+CiAgICAgICAgICAgICAgICAgICAgICAgIDxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzFEQjU3QyI+PC9zdG9wPgogICAgICAgICAgICAgICAgICAgIDwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJwYWludDNfbGluZWFyXzExM183MTgiIHgxPSIwLjAzNzEyMzIiIHkxPSIzOS43NzM0IiB4Mj0iMzQuNTcyMyIgeTI9IjQuOTkxMDMiIGdyYWRpZW50VW5pdHM9InVzZXJTcGFjZU9uVXNlIj4KICAgICAgICAgICAgICAgICAgICAgICAgPHN0b3Agc3RvcC1jb2xvcj0iIzExNTVDQiI+PC9zdG9wPgogICAgICAgICAgICAgICAgICAgICAgICA8c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxREI1N0MiPjwvc3RvcD4KICAgICAgICAgICAgICAgICAgICA8L2xpbmVhckdyYWRpZW50PjwvZGVmcz4KICAgICAgICAgICAgPC9zdmc+";

async function registerRuntime() {
  console.log('========================================================================');
  console.log('🚀 [PASSO 1] REGISTRANDO O RUNTIME KONG NO FEDERATED API MANAGEMENT');
  console.log('========================================================================\n');

  // Primeiro remove se já existia registro anterior
  await client.delete(`/api/assetcatalog/v1/runtimes/${runtimeId}`);

  const payload = {
    id: runtimeId,
    name: runtimeName,
    description:
      process.env.RUNTIME_DESCRIPTION ||
      `${providerLabel} Gateway integrado ao Federated API Management`,
    tags: process.env.RUNTIME_TAGS
      ? process.env.RUNTIME_TAGS.split(',').map((t) => t.trim())
      : [process.env.CLIENT_NAME, process.env.GATEWAY_LINE, providerLabel].filter(Boolean),
    region: process.env.RUNTIME_REGION || 'North America',
    location: process.env.RUNTIME_LOCATION || 'Montreal',
    host: process.env.RUNTIME_URL || 'http://localhost:8000',
    type: runtimeType,
    deploymentType: process.env.RUNTIME_DEPLOYMENT_TYPE || 'ON_PREMISE',
    ...(runtimeType === 'KONG' ? { icon: kongIcon } : {}),
    capacity: {
      value: 1000,
      unit: 'per minute'
    },
    heartbeatInterval: 60,
    publishAssets: true,
    syncAssets: true,
    sendMetrics: true
  };

  console.log('📤 Enviando payload de registro (padrão oficial KONG):');
  console.log(JSON.stringify({ ...payload, icon: '<svg-data-uri>' }, null, 2));

  const res = await client.post('/api/assetcatalog/v1/runtimes', payload);
  console.log(`\n📥 Resposta do Registro: HTTP ${res.status}`);

  if (res.status === 200 || res.status === 201) {
    console.log(`✅ Runtime '${runtimeName}' (ID: ${runtimeId}) registrado com sucesso!`);
  } else if (res.status === 409) {
    console.log(`ℹ️  Runtime '${runtimeId}' já estava registrado (HTTP 409).`);
  } else {
    console.error(`❌ Erro ao registrar runtime:`, res.data);
    return;
  }

  // Enviar Heartbeat inicial
  console.log('\n💓 [PASSO 2] ENVIANDO HEARTBEAT ATIVO...');
  const hbRes = await client.post('/api/engine/v2/runtimes/heartbeat', {
    runtimeId,
    status: 'ACTIVE',
    created: Date.now(),
  });
  console.log(`📥 Resposta Heartbeat: HTTP ${hbRes.status}`);
  if (hbRes.status === 200 || hbRes.status === 201 || hbRes.status === 202 || hbRes.status === 204) {
    console.log(`✅ Heartbeat enviado com sucesso! Status do Runtime marcado como ACTIVE.`);
  }

  // Consultar e Listar
  console.log('\n========================================================================');
  console.log('📋 [PASSO 3] CONSULTANDO O RUNTIME NO PAINEL DO SAAS');
  console.log('========================================================================\n');

  const getRes = await client.get(`/api/assetcatalog/v1/runtimes/${runtimeId}`);
  if (getRes.status === 200) {
    console.log('🎉 RUNTIME ATIVO ENCONTRADO NO CATÁLOGO DO SAAS:');
    console.log('------------------------------------------------');
    console.log(`🆔 ID:              ${getRes.data.id}`);
    console.log(`🏷️  Nome:            ${getRes.data.name}`);
    console.log(`🦍 Tipo:            ${getRes.data.type}`);
    console.log(`🏢 Deployment Type: ${getRes.data.deploymentType} (On premises)`);
    console.log(`🌐 Localização:     ${getRes.data.location}`);
    console.log(`📍 Região:          ${getRes.data.region}`);
    console.log(`🔗 Host:            ${getRes.data.host}`);
    console.log(`🏷️  Tags:            ${(getRes.data.tags || []).join(', ')}`);
    console.log('------------------------------------------------\n');
    console.log('👉 Você já pode conferir na tela do SaaS:');
    console.log('   https://dev5468355.a-vir-d1.apicp.ipaas.automation.ibm.com/controlplane/insights/runtimes\n');
    console.log('ℹ️  Para excluir o runtime após testar na tela, execute:');
    console.log(`   node kong-test/test-runtime-lifecycle.js delete ${target}\n`);
  } else {
    console.log(`Status da consulta: HTTP ${getRes.status}`, getRes.data);
  }
}

async function deleteRuntime() {
  console.log('========================================================================');
  console.log(`🗑️  [EXCLUSÃO] EXCLUINDO RUNTIME "${runtimeId}" DO SAAS`);
  console.log('========================================================================\n');

  const res = await client.delete(`/api/assetcatalog/v1/runtimes/${runtimeId}`);
  console.log(`📥 Resposta da Exclusão: HTTP ${res.status}`);

  if (res.status === 200 || res.status === 204) {
    console.log(`✅ Runtime '${runtimeId}' deletado com sucesso do SaaS!`);
  } else if (res.status === 404) {
    console.log(`ℹ️  Runtime '${runtimeId}' não encontrado no catálogo (já foi excluído).`);
  } else {
    console.error(`⚠️  Resposta ao deletar: HTTP ${res.status}`, res.data);
  }

  // Confirmar que não existe mais
  const checkRes = await client.get(`/api/assetcatalog/v1/runtimes/${runtimeId}`);
  console.log(`🔍 Verificação pós-exclusão: HTTP ${checkRes.status} (${checkRes.status === 404 ? 'Confirmado: Não existe mais no catálogo' : 'Ainda presente'})`);
  console.log('\n========================================================================\n');
}

if (action === 'delete') {
  deleteRuntime();
} else {
  registerRuntime();
}

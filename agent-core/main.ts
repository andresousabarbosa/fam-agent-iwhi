import dotenv from 'dotenv';
import { ControlPlaneAgent } from './controlPlaneAgent';
import { buildMetricsPayload } from './metrics';
import { GatewayAdapter } from './types';
import { printHeader, printSubHeader, printError } from './formatter';

dotenv.config();

/**
 * Orquestrador comum a todos os agentes: Gateway (via GatewayAdapter) -> Control Plane.
 *
 * O adapter diz COMO ler o gateway (saúde, APIs, métricas).
 * Este arquivo cuida do resto: nome do runtime, registro, heartbeat, publicação e envio de métricas.
 *
 * Nome do runtime: <CLIENT_NAME>-gateway-<GATEWAY_LINE>-<provider do adapter>
 */

const STARTUP_ATTEMPTS = 10;
const STARTUP_WAIT_MS = 3000;

const slug = (value: string) =>
  value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runAgent(adapter: GatewayAdapter): Promise<void> {
  try {
    process.on('uncaughtException', (error) => {
      console.error('❌ Uncaught Exception:', error);
    });
    process.on('unhandledRejection', (reason) => {
      console.error('❌ Unhandled Rejection:', reason);
    });

    // Variáveis do Control Plane
    const cpUrl = process.env.CONTROL_PLANE_URL;
    const cpUsername = process.env.CONTROL_PLANE_USERNAME;
    const cpPassword = process.env.CONTROL_PLANE_PASSWORD;
    if (!cpUrl || !cpUsername || !cpPassword) {
      printError('Missing Control Plane environment variables');
      console.log('Required: CONTROL_PLANE_URL, CONTROL_PLANE_USERNAME, CONTROL_PLANE_PASSWORD');
      process.exit(1);
    }

    const envProvider = (process.env.GATEWAY_PROVIDER || '').trim().toLowerCase();
    if (envProvider && envProvider !== adapter.provider) {
      console.warn(
        `⚠️  GATEWAY_PROVIDER='${envProvider}' diverge do adapter '${adapter.provider}'. Prevalece o adapter.`
      );
    }

    printHeader(`🔗 Agente: ${adapter.label} Gateway → WebMethods Control Plane`);
    console.log(`\n📡 ${adapter.label} URL: ${adapter.gatewayUrl}`);
    console.log(`☁️  Control Plane: ${cpUrl}\n`);

    // Coleta inicial do gateway (com espera, caso o gateway ainda esteja subindo)
    printSubHeader(`Coletando informações das APIs do ${adapter.label}...`);
    let gatewayApis = null;
    for (let attempt = 1; attempt <= STARTUP_ATTEMPTS && !gatewayApis; attempt++) {
      try {
        await adapter.init?.();
        gatewayApis = await adapter.getApis();
      } catch (error) {
        console.warn(
          `⚠️  Gateway indisponível (tentativa ${attempt}/${STARTUP_ATTEMPTS}): ${(error as Error).message}`
        );
        if (attempt < STARTUP_ATTEMPTS) await sleep(STARTUP_WAIT_MS);
      }
    }
    if (!gatewayApis) {
      printError(`Não foi possível ler as APIs do ${adapter.label} em ${adapter.gatewayUrl}`);
      process.exit(1);
    }

    console.log(`📊 ${gatewayApis.length} API(s) encontrada(s)\n`);
    gatewayApis.forEach((api, index) => {
      console.log(`   ${index + 1}. ID: ${api.id}, Nome: ${api.name}, Status: ${api.status}, Policies: ${api.policiesCount}`);
    });
    console.log('');

    // APIs no formato do Control Plane
    const apis = gatewayApis.map((api) => ({
      id: api.id,
      name: api.name,
      description: api.description,
      version: api.version,
      versionSetId: api.id,
      type: 'REST',
      status: api.status,
      runtimeAPIId: api.id,
      tags: [],
      created: Date.now(),
      lastModified: Date.now(),
      policiesCount: api.policiesCount,
    }));

    // Padrão de nome do runtime: <cliente>-gateway-<linha-de-negocio>-<provider>
    const clientName = process.env.CLIENT_NAME || '';
    const gatewayLine = process.env.GATEWAY_LINE || '';
    const derivedRuntimeName = [clientName, 'gateway', gatewayLine, adapter.provider]
      .filter(Boolean)
      .map(slug)
      .join('-');

    const region = process.env.RUNTIME_REGION || 'sa-east-1';

    // RUNTIME_ID / RUNTIME_NAME explícitos têm precedência sobre o padrão derivado
    const runtimeConfig: any = {
      id: process.env.RUNTIME_ID || derivedRuntimeName,
      name: process.env.RUNTIME_NAME || derivedRuntimeName,
      type: process.env.RUNTIME_TYPE || adapter.provider.toUpperCase(),
      deploymentType: process.env.RUNTIME_DEPLOYMENT_TYPE || 'ON_PREMISE',
      description:
        process.env.RUNTIME_DESCRIPTION ||
        `${adapter.label} Gateway${gatewayLine ? ` - ${gatewayLine}` : ''}${clientName ? ` (${clientName})` : ''} integrado ao Federated API Management`,
      location: process.env.RUNTIME_LOCATION || 'Sao Paulo',
      region,
      country: process.env.RUNTIME_COUNTRY || 'Brazil',
      state: process.env.RUNTIME_STATE || 'Sao Paulo',
      city: process.env.RUNTIME_CITY || 'Sao Paulo',
      latitude: parseFloat(process.env.RUNTIME_LATITUDE || '-23.5505'),
      longitude: parseFloat(process.env.RUNTIME_LONGITUDE || '-46.6333'),
      tags: (
        process.env.RUNTIME_TAGS ||
        [clientName, gatewayLine, adapter.label, 'Brazil', region].filter(Boolean).join(',')
      ).split(',').map((t: string) => t.trim()),
      capacity: {
        value: parseInt(process.env.RUNTIME_CAPACITY_VALUE || '1000000', 10),
        unit: process.env.RUNTIME_CAPACITY_UNIT || 'per minute',
      },
      url: process.env.RUNTIME_URL || adapter.gatewayUrl,
      icon: adapter.iconDataUri,
    };

    const cpAgent = new ControlPlaneAgent(
      {
        url: cpUrl,
        username: cpUsername,
        password: cpPassword,
        isTlsEnabled: process.env.CONTROL_PLANE_TLS_ENABLED === 'true',
        caCertPath: process.env.CONTROL_PLANE_CA_CERT_PATH,
        clientCertPath: process.env.CONTROL_PLANE_CLIENT_CERT_PATH,
        clientKeyPath: process.env.CONTROL_PLANE_CLIENT_KEY_PATH,
      },
      runtimeConfig
    );

    // Intervalos (segundos nas variáveis, milissegundos aqui)
    const heartbeatInterval = parseInt(process.env.HEARTBEAT_INTERVAL || '60', 10) * 1000;
    const metricsInterval = parseInt(process.env.METRICS_SEND_INTERVAL || '30', 10) * 1000;

    // Heartbeat reflete a saúde real do gateway
    const healthProvider = async () => {
      const healthy = await adapter.checkHealth();
      if (!healthy) {
        console.warn(`⚠️  ${adapter.label} não respondeu ao health check: heartbeat INACTIVE`);
      }
      return healthy;
    };

    // Métricas lidas do gateway, no formato do Control Plane
    const metricsProvider = async () => {
      const samples = await adapter.getMetrics(metricsInterval);
      if (!samples || samples.length === 0) {
        console.log(`ℹ️  Sem tráfego novo no ${adapter.label} neste período; nada a enviar`);
        return null;
      }
      const payload = buildMetricsPayload(samples);
      console.log(
        `📊 Métricas lidas do ${adapter.label}: ${payload.apiTransactionMetricsList.length} API(s), ` +
          `${payload.runtimeTransactionMetrics.apiMetrics.transactionCount} transações`
      );
      return payload;
    };

    await cpAgent.start(heartbeatInterval, metricsInterval, metricsProvider, apis, healthProvider);

    process.on('SIGTERM', () => {
      console.log('\n📍 Recebido SIGTERM, encerrando...');
      cpAgent.stop();
      process.exit(0);
    });
    process.on('SIGINT', () => {
      console.log('\n📍 Recebido SIGINT, encerrando...');
      cpAgent.stop();
      process.exit(0);
    });
  } catch (error) {
    printError((error as Error).message);
    process.exit(1);
  }
}

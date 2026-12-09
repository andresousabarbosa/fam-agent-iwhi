import dotenv from 'dotenv';
import axios, { AxiosInstance } from 'axios';
import https from 'https';
import fs from 'fs';

dotenv.config();

/**
 * WebMethods Control Plane Agent
 * Conecta ao Control Plane, registra o runtime e envia heartbeats + métricas
 */

interface ControlPlaneConfig {
  url: string;
  username: string;
  password: string;
  isTlsEnabled: boolean;
  caCertPath?: string;
  clientCertPath?: string;
  clientKeyPath?: string;
}

interface RuntimeConfig {
  id: string;
  name: string;
  type: string;
  deploymentType: string;
  description: string;
  location: string;
  region: string;
  country?: string;
  state?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  tags?: string[];
  capacity: {
    value: number;
    unit: string;
  };
  url: string;
  icon?: string;
}

interface HeartbeatPayload {
  runtime_id: string;
  runtime_name: string;
  timestamp: string;
  status: string;
}

interface MetricsPayload {
  runtime_id: string;
  runtime_name: string;
  timestamp: string;
  metrics: Array<{
    metric_type: string;
    value: number;
    unit: string;
  }>;
}

export class ControlPlaneAgent {
  private cpClient: AxiosInstance;
  private cpConfig: ControlPlaneConfig;
  private runtimeConfig: RuntimeConfig;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private metricsInterval: NodeJS.Timeout | null = null;

  constructor(cpConfig: ControlPlaneConfig, runtimeConfig: RuntimeConfig) {
    this.cpConfig = cpConfig;
    this.runtimeConfig = runtimeConfig;

    // Criar cliente axios para o Control Plane com autenticação básica
    const auth = Buffer.from(
      `${cpConfig.username}:${cpConfig.password}`
    ).toString('base64');

    const clientConfig: any = {
      baseURL: cpConfig.url,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${auth}`,
      },
      timeout: 30000,
      validateStatus: () => true, // Não lançar erro em qualquer status
    };

    const httpsAgentOptions: https.AgentOptions = {
      rejectUnauthorized: process.env.INSECURE_SSL === 'true' || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' ? false : cpConfig.isTlsEnabled,
    };

    if (cpConfig.caCertPath && fs.existsSync(cpConfig.caCertPath)) {
      httpsAgentOptions.ca = fs.readFileSync(cpConfig.caCertPath);
    }

    if (cpConfig.clientCertPath && fs.existsSync(cpConfig.clientCertPath)) {
      httpsAgentOptions.cert = fs.readFileSync(cpConfig.clientCertPath);
    }

    if (cpConfig.clientKeyPath && fs.existsSync(cpConfig.clientKeyPath)) {
      httpsAgentOptions.key = fs.readFileSync(cpConfig.clientKeyPath);
    }

    clientConfig.httpsAgent = new https.Agent(httpsAgentOptions);

    this.cpClient = axios.create(clientConfig);
  }

  /**
   * Registrar tipo de runtime no Control Plane
   */
  async registerRuntimeType(): Promise<boolean> {
    try {
      const payload = {
        id: this.runtimeConfig.type,
        name: this.runtimeConfig.type.replace(/_/g, ' '),
      };

      const response = await this.cpClient.post(
        '/api/assetcatalog/v1/runtimes/types',
        payload
      );

      if (response.status === 200 || response.status === 201) {
        console.log(
          `✅ Runtime type '${this.runtimeConfig.type}' registrado com sucesso`
        );
        return true;
      }
      return false;
    } catch (error: any) {
      if (error.response?.status === 409) {
        console.log(
          `ℹ️  Runtime type '${this.runtimeConfig.type}' já existe`
        );
        return true;
      }
      console.error(
        `❌ Erro ao registrar runtime type: ${(error as Error).message}`
      );
      return false;
    }
  }

  /**
   * Registrar o runtime no Control Plane
   */
  async registerRuntime(): Promise<boolean> {
    try {
      const payload: any = {
        id: this.runtimeConfig.id,
        name: this.runtimeConfig.name,
        type: this.runtimeConfig.type,
        deploymentType: this.runtimeConfig.deploymentType,
        description: this.runtimeConfig.description,
        location: this.runtimeConfig.location,
        region: this.runtimeConfig.region,
        host: this.runtimeConfig.url || 'http://localhost:8000',
        tags: this.runtimeConfig.tags || ['Kong', 'Docker', 'ECommerce', 'Brazil', 'sa-east-1'],
        status: 'active',
        createdAt: new Date().toISOString(),
        heartbeatInterval: 60,
        publishAssets: true,
        syncAssets: true,
        sendMetrics: true,
      };

      if (this.runtimeConfig.country && this.runtimeConfig.state && this.runtimeConfig.city) {
        payload.country = this.runtimeConfig.country;
        payload.state = this.runtimeConfig.state;
        payload.city = this.runtimeConfig.city;
      }

      if (this.runtimeConfig.latitude !== undefined) {
        payload.latitude = this.runtimeConfig.latitude;
      }

      if (this.runtimeConfig.longitude !== undefined) {
        payload.longitude = this.runtimeConfig.longitude;
      }

      if (this.runtimeConfig.capacity) {
        payload.capacity = this.runtimeConfig.capacity;
      }

      if (this.runtimeConfig.icon) {
        payload.icon = this.runtimeConfig.icon;
      }

      console.log(`📤 Enviando payload: ${JSON.stringify(payload)}`);

      const response = await this.cpClient.post(
        '/api/assetcatalog/v1/runtimes',
        payload
      );

      console.log(`📥 Status: ${response.status}, Data: ${JSON.stringify(response.data)}`);

      if (response.status === 200 || response.status === 201) {
        console.log(`✅ Runtime '${this.runtimeConfig.name}' registrado`);
        return true;
      }

      if (response.status === 409) {
        console.log(
          `ℹ️  Runtime '${this.runtimeConfig.name}' já está registrado`
        );
        return true;
      }

      console.error(
        `❌ Erro ao registrar runtime: Status ${response.status}`
      );
      if (response.data) {
        console.error(`❌ Detalhes: ${JSON.stringify(response.data)}`);
      }
      return false;
    } catch (error: any) {
      console.error(
        `❌ Erro ao registrar runtime: ${error.message}`
      );
      return false;
    }
  }

  /**
   * Enviar heartbeat ao Control Plane
   * Endpoint: POST /api/engine/v2/runtimes/heartbeat
   */
  async sendHeartbeat(isActive: boolean = true): Promise<boolean> {
    try {
      const payload = {
        runtimeId: this.runtimeConfig.id,
        status: isActive ? 'ACTIVE' : 'INACTIVE',
        active: isActive ? 1 : 0,
        created: Date.now(),
      };

      console.log(`[DEBUG] Enviando heartbeat para: /api/engine/v2/runtimes/heartbeat`);
      console.log(`[DEBUG] Payload: ${JSON.stringify(payload)}`);

      const response = await this.cpClient.post(
        '/api/engine/v2/runtimes/heartbeat',
        payload
      );

      console.log(`[DEBUG] Heartbeat response status: ${response.status}`);

      if (response.status === 200 || response.status === 201 || response.status === 202 || response.status === 204) {
        console.log(
          `💓 Heartbeat enviado para '${this.runtimeConfig.name}'`
        );
        return true;
      } else {
        console.log(`⚠️  Heartbeat status: ${response.status}`);
      }
      return false;
    } catch (error: any) {
      console.error(
        `⚠️  Erro ao enviar heartbeat: ${error.message}`
      );
      if (error.response) {
        console.error(`   Status: ${error.response.status}`);
        console.error(`   Data: ${JSON.stringify(error.response.data)}`);
      }
      return false;
    }
  }

  /**
   * Enviar métricas ao Control Plane
   * Endpoint: POST /api/engine/v2/runtimes/{runtimeId}/metrics
   */
  async sendMetrics(metricsData: any): Promise<boolean> {
    try {
      // Payload no formato esperado pelo SDK
      const payload = {
        timestamp: Date.now(),
        apiTransactionMetricsList: metricsData.apiTransactionMetricsList || [],
        runtimeTransactionMetrics: metricsData.runtimeTransactionMetrics || null,
      };

      console.log(`📤 Enviando métricas ao Control Plane...`);
      console.log(`   Endpoint: /api/engine/v2/runtimes/${this.runtimeConfig.id}/metrics`);
      console.log(`   APIs: ${payload.apiTransactionMetricsList.length}, Timestamp: ${new Date(payload.timestamp).toISOString()}`);

      // Log each API name in the metrics
      console.log(`   APIs in payload:`);
      payload.apiTransactionMetricsList.forEach((api: any, index: number) => {
        console.log(`     ${index + 1}. ${api.apiName} (ID: ${api.apiId}) - ${api.apiMetrics.transactionCount} transactions`);
      });
      
      const response = await this.cpClient.post(
        `/api/engine/v2/runtimes/${this.runtimeConfig.id}/metrics`,
        payload
      );

      console.log(`📥 Response status: ${response.status}`);
      if (response.status === 200 || response.status === 201 || response.status === 202 || response.status === 204) {
        console.log(
          `✅ Métricas enviadas com sucesso para '${this.runtimeConfig.name}'`
        );
        return true;
      } else {
        console.log(`⚠️  Status inesperado ao enviar métricas: ${response.status}`);
        if (response.data) console.log(`   Resposta: ${JSON.stringify(response.data)}`);
      }
      return false;
    } catch (error) {
      console.error(
        `⚠️  Erro ao enviar métricas: ${(error as Error).message}`
      );
      return false;
    }
  }
  /**
   * Deletar runtime do Control Plane
   */
  async deleteRuntime(): Promise<boolean> {
    try {
      console.log(`🗑️  Deletando runtime '${this.runtimeConfig.name}'...`);
      
      const response = await this.cpClient.delete(
        `/api/assetcatalog/v1/runtimes/${this.runtimeConfig.id}`
      );

      if (response.status === 200 || response.status === 204) {
        console.log(`✅ Runtime '${this.runtimeConfig.name}' deletado com sucesso`);
        return true;
      } else if (response.status === 404) {
        console.log(`ℹ️  Runtime '${this.runtimeConfig.name}' não encontrado (já deletado)`);
        return true;
      } else {
        console.warn(`⚠️  Status inesperado ao deletar runtime: ${response.status}`);
        return false;
      }
    } catch (error: any) {
      if (error.response?.status === 404) {
        console.log(`ℹ️  Runtime '${this.runtimeConfig.name}' não encontrado (já deletado)`);
        return true;
      }
      console.warn(`⚠️  Erro ao deletar runtime: ${error.message}`);
      return false;
    }
  }

  /**
   * Iniciar agente - registrar e agendar heartbeats/métricas
   */
  async start(
    heartbeatInterval: number = 60000,
    metricsInterval: number = 180000,
    metricsProvider?: () => Promise<any>,
    apisToPublish?: any[],
    healthProvider?: () => Promise<boolean>
  ): Promise<void> {
    console.log('\n🚀 Iniciando Control Plane Agent...\n');

    // Deletar runtime existente se configurado
    const shouldDeleteRuntime = process.env.DELETE_RUNTIME_BEFORE_REGISTER === 'true';
    if (shouldDeleteRuntime) {
      await this.deleteRuntime();
    }

    // Registrar tipo de runtime
    const typeRegistered = await this.registerRuntimeType();
    if (!typeRegistered) {
      console.warn('⚠️  Falha ao registrar tipo de runtime, continuando...');
    }

    // Registrar runtime
    const runtimeRegistered = await this.registerRuntime();
    if (!runtimeRegistered) {
      console.error('❌ Falha ao registrar runtime. Continuando em modo degradado...');
    }

    // Deletar APIs existentes antes de publicar (se habilitado)
    const shouldDeleteAPIs = process.env.DELETE_APIS_BEFORE_PUBLISH === 'true';
    if (shouldDeleteAPIs) {
      // Incluir APIs antigas com IDs numéricos (1-8) da versão anterior
      const oldNumericAPIs = [
        { id: '1', name: 'Old API 1' },
        { id: '2', name: 'Old API 2' },
        { id: '3', name: 'Old API 3' },
        { id: '4', name: 'Old API 4' },
        { id: '5', name: 'Old API 5' },
        { id: '6', name: 'Old API 6' },
        { id: '7', name: 'Old API 7' },
        { id: '8', name: 'Old API 8' },
        { id: 'Kong Microservices API', name: 'Kong Microservices API' },
        { id: 'Kong Rate Limiting API', name: 'Kong Rate Limiting API' },
        { id: 'Kong OAuth2 API', name: 'Kong OAuth2 API' },
        { id: 'Kong GraphQL Gateway', name: 'Kong GraphQL Gateway' },
        { id: 'Kong Service Mesh API', name: 'Kong Service Mesh API' },
        { id: 'Kong Analytics API', name: 'Kong Analytics API' },
      ];

      // Combinar APIs antigas com as atuais
      const apisToDelete = [...oldNumericAPIs, ...(apisToPublish || [])];

      if (apisToDelete.length > 0) {
        await this.deleteAPIs(apisToDelete);
      }
    }

    // Publicar APIs se fornecidas
    if (apisToPublish && apisToPublish.length > 0) {
      console.log(`\n📤 Publicando ${apisToPublish.length} API(s)...\n`);
      await this.publishAssets(apisToPublish);
    }

    // Atualizar status para ativo
    console.log('🔄 Atualizando status do runtime para ativo...');
    await this.updateRuntimeStatus('active');

    // Enviar primeiro heartbeat imediatamente
    console.log('💓 Enviando primeiro heartbeat...');
    await this.sendHeartbeat(healthProvider ? await healthProvider() : true);

    // Agendar heartbeats
    console.log(
      `📍 Heartbeat agendado a cada ${heartbeatInterval / 1000}s`
    );
    const heartbeatTimer = setInterval(async () => {
      console.log('[DEBUG] Heartbeat timer disparado');
      await this.sendHeartbeat(healthProvider ? await healthProvider() : true);
    }, heartbeatInterval);
    // Garantir que o timer mantém o processo vivo
    if (heartbeatTimer.ref) heartbeatTimer.ref();
    this.heartbeatInterval = heartbeatTimer;

    // Agendar envio de métricas se provider foi fornecido
    // Endpoint: POST /api/engine/v2/runtimes/{runtimeId}/metrics
    if (metricsProvider) {
      console.log(
        `📊 Métricas agendadas a cada ${metricsInterval / 1000}s`
      );
      this.metricsInterval = setInterval(async () => {
        try {
          const metricsData = await metricsProvider();
          if (metricsData) {
            await this.sendMetrics(metricsData);
          }
        } catch (error) {
          console.error(
            `⚠️  Erro ao coletar/enviar métricas: ${(error as Error).message}`
          );
        }
      }, metricsInterval);
    }

    console.log('✅ Agent iniciado! Agora publicando APIs...');
  }

  /**
   * Atualizar status do runtime usando PUT
   */
  async updateRuntimeStatus(newStatus: string): Promise<boolean> {
    try {
      const payload: any = {
        id: this.runtimeConfig.id,
        name: this.runtimeConfig.name,
        type: this.runtimeConfig.type,
        deploymentType: this.runtimeConfig.deploymentType,
        description: this.runtimeConfig.description,
        location: this.runtimeConfig.location,
        region: this.runtimeConfig.region,
        host: this.runtimeConfig.url || 'http://localhost:8000',
        tags: this.runtimeConfig.tags || ['Kong', 'Docker', 'ECommerce', 'Brazil', 'sa-east-1'],
        status: newStatus,
        heartbeatInterval: 60,
        publishAssets: true,
        syncAssets: true,
        sendMetrics: true,
      };

      if (this.runtimeConfig.country && this.runtimeConfig.state && this.runtimeConfig.city) {
        payload.country = this.runtimeConfig.country;
        payload.state = this.runtimeConfig.state;
        payload.city = this.runtimeConfig.city;
      }

      if (this.runtimeConfig.latitude !== undefined) {
        payload.latitude = this.runtimeConfig.latitude;
      }

      if (this.runtimeConfig.longitude !== undefined) {
        payload.longitude = this.runtimeConfig.longitude;
      }

      if (this.runtimeConfig.capacity) {
        payload.capacity = this.runtimeConfig.capacity;
      }

      if (this.runtimeConfig.icon) {
        payload.icon = this.runtimeConfig.icon;
      }

      const response = await this.cpClient.put(
        `/api/assetcatalog/v1/runtimes/${this.runtimeConfig.id}`,
        payload
      );

      if (response.status === 200) {
        console.log(
          `✅ Runtime status atualizado para: ${newStatus}`
        );
        return true;
      }
      return false;
    } catch (error) {
      console.warn(
        `⚠️  Erro ao atualizar status: ${(error as Error).message}`
      );
      return false;
    }
  }

  /**
   * Deletar APIs do runtime
   * Endpoint: DELETE /api/assetcatalog/v1/runtimes/{runtimeId}/apis/{apiId}
   */
  async deleteAPIs(apis: any[]): Promise<boolean> {
    if (!apis || apis.length === 0) {
      console.log('ℹ️  Nenhuma API para deletar');
      return true;
    }

    try {
      let successCount = 0;
      let failureCount = 0;

      console.log(`🗑️  Deletando ${apis.length} API(s) existentes...\n`);

      for (const api of apis) {
        try {
          const endpoint = `/api/assetcatalog/v1/runtimes/${this.runtimeConfig.id}/apis/${api.id}`;

          console.log(`[HTTP] DELETE ${this.cpConfig.url}${endpoint}`);
          console.log(`[API] ${api.name} (ID: ${api.id})`);

          const response = await this.cpClient.delete(endpoint);

          console.log(`[HTTP STATUS] ${response.status}`);

          if (response.status === 200 || response.status === 204) {
            successCount++;
            console.log(`✅ API ${api.name} deletada com sucesso\n`);
          } else if (response.status === 404) {
            console.log(`ℹ️  API ${api.name} não encontrada (já deletada)\n`);
            successCount++;
          } else {
            failureCount++;
            console.warn(`⚠️  API ${api.name} retornou status ${response.status}\n`);
          }
        } catch (apiError: any) {
          // Se a API não existe (404), considerar sucesso
          if (apiError.response?.status === 404) {
            successCount++;
            console.log(`ℹ️  API ${api.name} não encontrada (já deletada)\n`);
          } else {
            failureCount++;
            console.warn(`⚠️  Erro ao deletar ${api.name}: ${apiError.message}\n`);
          }
        }
      }

      if (successCount > 0) {
        console.log(`✅ ${successCount}/${apis.length} API(s) deletada(s)\n`);
      }

      return failureCount === 0;
    } catch (error) {
      console.warn(`⚠️  Erro ao deletar APIs: ${(error as Error).message}`);
      return false;
    }
  }

  /**
   * Publicar APIs como assets do runtime
   * Endpoint: POST /api/assetcatalog/v1/runtimes/{id}/apis
   * Envia um POST por API (não batch)
   */
  async publishAssets(assets: any[]): Promise<boolean> {
    if (!assets || assets.length === 0) {
      console.log('ℹ️  Nenhuma API para publicar');
      return true;
    }

    try {
      let successCount = 0;
      let failureCount = 0;

      // Publicar cada API individualmente
      for (const api of assets) {
        try {
          const endpoint = `/api/assetcatalog/v1/runtimes/${this.runtimeConfig.id}/apis`;

          console.log(`\n[HTTP] POST ${this.cpConfig.url}${endpoint}`);
          console.log(`[API] ${api.name}`);
          console.log(`[REQUEST PAYLOAD] ${JSON.stringify(api, null, 2)}`);

          const response = await this.cpClient.post(endpoint, api);

          console.log(`[HTTP STATUS] ${response.status}`);
          if (response.data) {
            console.log(`[RESPONSE PAYLOAD] ${JSON.stringify(response.data, null, 2)}`);
          }

          if (response.status === 201 || response.status === 200) {
            successCount++;
            console.log(`✅ API ${api.name} publicada com sucesso`);
          } else {
            failureCount++;
            console.warn(
              `⚠️  API ${api.name} retornou status ${response.status}`
            );
          }
        } catch (apiError) {
          failureCount++;
          console.warn(
            `⚠️  Erro ao publicar ${api.name}: ${(apiError as Error).message}`
          );
        }
      }

      if (successCount > 0) {
        console.log(
          `✅ ${successCount}/${assets.length} API(s) publicada(s) no Control Plane`
        );
      }

      return failureCount === 0;
    } catch (error) {
      console.warn(
        `⚠️  Erro ao publicar APIs: ${(error as Error).message}`
      );
      return false;
    }
  }

  /**
   * Parar agente
   */
  stop(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
    }
    console.log('🛑 Agent stopped');
  }
}

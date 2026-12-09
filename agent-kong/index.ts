import { runAgent } from '../agent-core/main';
import { KongAdapter } from './adapter';

/**
 * Ponto de entrada do agente Kong.
 * Variáveis específicas: KONG_ADMIN_URL (padrão http://localhost:8001) e KONG_ADMIN_TOKEN (opcional).
 */
runAgent(
  new KongAdapter(process.env.KONG_ADMIN_URL || 'http://localhost:8001', process.env.KONG_ADMIN_TOKEN)
);

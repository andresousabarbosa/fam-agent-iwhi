import { runAgent } from '../agent-core/main';
import { SensediaAdapter } from './adapter';

/**
 * Ponto de entrada do agente Sensedia.
 * Variáveis específicas: SENSEDIA_API_URL (padrão http://localhost:8002) e SENSEDIA_API_TOKEN (opcional).
 */
runAgent(
  new SensediaAdapter(process.env.SENSEDIA_API_URL || 'http://localhost:8002', process.env.SENSEDIA_API_TOKEN)
);

/**
 * Mock da Sensedia API Manager.
 *
 * ATENÇÃO - CONTRATO NÃO VALIDADO: este mock foi escrito SEM a documentação oficial da Sensedia.
 * O que está marcado [SUPOSIÇÃO] precisa ser conferido contra a API real antes de apontar o agente
 * para um tenant Sensedia. Trocar o mock pelo gateway real = ajustar o agent-sensedia, não o agent-core.
 *
 *   GET /api-manager/api/v3/apis                 lista de APIs
 *       [SUPOSIÇÃO] resposta como array de objetos, com id, name, description, basePath, version,
 *       status e policiesCount (campos e nomes a confirmar).
 *   GET /api-manager/api/v3/metrics/apis?from=&to=
 *       [SUPOSIÇÃO TOTAL] endpoint hipotético de analytics. Devolve, por API, os totais DO PERÍODO
 *       (não cumulativos), por classe de status. Na Sensedia real pode ser outro endpoint/formato.
 *   Autenticação: header Sensedia-Auth: <token>   [SUPOSIÇÃO] nome do header a confirmar.
 *
 * Controle da demo (não existe na Sensedia real):
 *   GET|POST /__mock/health   {"up": false} derruba o gateway (todas as rotas respondem 503)
 */
const http = require('http');
const apis = require('./apis.json');

const PORT = parseInt(process.env.PORT || '8002', 10);
const TOKEN = process.env.MOCK_TOKEN || '';

let gatewayUp = true;

// Tráfego simulado em memória, acumulado em um log de amostras por segundo.
const samples = []; // { t, api, code, totalMs, gatewayMs, backendMs }
const pick = (list) => list[Math.floor(Math.random() * list.length)];

setInterval(() => {
  const now = Date.now();
  for (const a of apis) {
    const n = Math.max(0, Math.round(a.rps * (0.5 + Math.random())));
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let code = pick([200, 200, 200, 201]);
      let factor = 1;
      if (r < a.errorRate * 0.2) {
        code = pick([500, 502, 503]);
        factor = 1.6;
      } else if (r < a.errorRate) {
        code = pick([400, 401, 404, 429]);
        factor = 0.3;
      }
      const gatewayMs = 3 + Math.random() * 9;
      const backendMs = a.backendMs * factor * (0.7 + Math.random() * 0.6);
      samples.push({ t: now, api: a.id, code, gatewayMs, backendMs, totalMs: gatewayMs + backendMs });
    }
  }
  // mantém só os últimos 30 minutos
  const limit = now - 30 * 60 * 1000;
  while (samples.length && samples[0].t < limit) samples.shift();
}, 1000);

const classOf = (code) => (code >= 500 ? '5xx' : code >= 400 ? '4xx' : '2xx');

function metricsBetween(from, to) {
  return apis.map((a) => {
    const byClass = {};
    for (const c of ['2xx', '4xx', '5xx']) byClass[c] = { count: 0, total: 0, gateway: 0, backend: 0 };
    for (const s of samples) {
      if (s.api !== a.id || s.t < from || s.t > to) continue;
      const b = byClass[classOf(s.code)];
      b.count += 1;
      b.total += s.totalMs;
      b.gateway += s.gatewayMs;
      b.backend += s.backendMs;
    }
    const avg = (sum, n) => (n > 0 ? Math.round((sum / n) * 100) / 100 : 0);
    return {
      apiId: a.id,
      apiName: a.name,
      from,
      to,
      statusClasses: Object.fromEntries(
        Object.entries(byClass).map(([c, b]) => [
          c,
          {
            requests: b.count,
            avgTotalLatencyMs: avg(b.total, b.count),
            avgGatewayLatencyMs: avg(b.gateway, b.count),
            avgBackendLatencyMs: avg(b.backend, b.count),
          },
        ])
      ),
    };
  });
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://mock');
  const route = `${req.method} ${url.pathname}`;
  console.log(`[sensedia-mock] ${route}${url.search}`);

  if (url.pathname === '/__mock/health') {
    if (req.method === 'POST') {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        try {
          gatewayUp = JSON.parse(raw || '{}').up !== false;
          json(res, 200, { up: gatewayUp });
        } catch {
          json(res, 400, { message: 'JSON inválido' });
        }
      });
      return;
    }
    return json(res, 200, { up: gatewayUp });
  }

  if (!gatewayUp) return json(res, 503, { message: 'Service unavailable' });

  if (TOKEN && req.headers['sensedia-auth'] !== TOKEN) {
    return json(res, 401, { message: 'Invalid credentials' });
  }

  switch (route) {
    case 'GET /api-manager/api/v3/apis':
      return json(
        res,
        200,
        apis.map((a) => ({
          id: a.id,
          name: a.name,
          description: a.description,
          basePath: a.basePath,
          version: a.version,
          status: 'ACTIVE',
          policiesCount: a.policies,
        }))
      );
    case 'GET /api-manager/api/v3/metrics/apis': {
      const to = parseInt(url.searchParams.get('to') || String(Date.now()), 10);
      const from = parseInt(url.searchParams.get('from') || String(to - 30000), 10);
      return json(res, 200, metricsBetween(from, to));
    }
    default:
      return json(res, 404, { message: 'Not found' });
  }
});

server.listen(PORT, () => console.log(`[sensedia-mock] API Manager simulada em http://0.0.0.0:${PORT}`));

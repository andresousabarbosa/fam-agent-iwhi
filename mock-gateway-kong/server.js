/**
 * Mock do Kong Gateway (Admin API + plugin Prometheus).
 *
 * Reproduz, no formato do Kong 3.x, só o que o agente consome:
 *   GET /status    saúde do gateway
 *   GET /services  serviços (cada serviço é uma "API" do gateway)
 *   GET /plugins   plugins (policiesCount = plugins ligados ao serviço)
 *   GET /metrics   plugin Prometheus: CONTADORES CUMULATIVOS desde o start do gateway
 *
 * Os dados vêm de services.json. O tráfego é simulado em memória: os contadores só crescem,
 * como no Kong real, então quem consome precisa calcular a diferença entre duas leituras.
 *
 * Controle da demo (não existe no Kong real):
 *   GET|POST /__mock/health   {"up": false} derruba o gateway (todas as rotas respondem 503)
 */
const http = require('http');
const crypto = require('crypto');
const services = require('./services.json');

const PORT = parseInt(process.env.PORT || '8001', 10);
const WORKSPACE = 'default';
const BUCKETS = [1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
const STARTED_AT = Math.floor(Date.now() / 1000) - 86400 * 30;

let gatewayUp = true;

const uuid = (seed) => {
  const h = crypto.createHash('md5').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};

// ---------- dados no formato da Admin API ----------
const kongServices = services.map((s) => ({
  id: uuid(`service:${s.name}`),
  name: s.name,
  protocol: 'http',
  host: s.host,
  port: s.port,
  path: s.path,
  retries: 5,
  connect_timeout: 60000,
  write_timeout: 60000,
  read_timeout: 60000,
  enabled: true,
  tags: [`description:${s.description}`],
  created_at: STARTED_AT,
  updated_at: STARTED_AT,
}));

const kongPlugins = services.flatMap((s, i) =>
  s.plugins.map((name) => ({
    id: uuid(`plugin:${s.name}:${name}`),
    name,
    enabled: true,
    protocols: ['grpc', 'grpcs', 'http', 'https'],
    service: { id: kongServices[i].id },
    route: null,
    consumer: null,
    created_at: STARTED_AT,
    tags: null,
  }))
);

// ---------- tráfego simulado (contadores cumulativos) ----------
const newHistogram = () => ({ buckets: BUCKETS.map(() => 0), sum: 0, count: 0 });
const state = new Map(
  services.map((s) => [
    s.name,
    {
      codes: {},
      request: newHistogram(), // latência total
      kong: newHistogram(), // tempo dentro do Kong
      upstream: newHistogram(), // tempo no backend
    },
  ])
);

const observe = (h, ms) => {
  h.sum += ms;
  h.count += 1;
  BUCKETS.forEach((le, i) => {
    if (ms <= le) h.buckets[i] += 1;
  });
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

function simulateOneSecond() {
  for (const s of services) {
    const st = state.get(s.name);
    const n = Math.max(0, Math.round(s.rps * (0.5 + Math.random())));
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let code;
      let upstreamFactor = 1;
      if (r < s.errorRate * 0.2) {
        code = pick([500, 502, 503]);
        upstreamFactor = 1.6;
      } else if (r < s.errorRate) {
        code = pick([400, 401, 404, 429]);
        upstreamFactor = 0.3;
      } else {
        code = pick([200, 200, 200, 201]);
      }
      const kongMs = 2 + Math.random() * 8;
      const upstreamMs = s.upstreamMs * upstreamFactor * (0.7 + Math.random() * 0.6);
      st.codes[code] = (st.codes[code] || 0) + 1;
      observe(st.kong, kongMs);
      observe(st.upstream, upstreamMs);
      observe(st.request, kongMs + upstreamMs);
    }
  }
}
setInterval(simulateOneSecond, 1000);

// ---------- /metrics no formato Prometheus do plugin do Kong ----------
function renderMetrics() {
  const out = [];
  const lbl = (s) => `service="${s}",route="${s}-route",workspace="${WORKSPACE}"`;

  out.push('# HELP kong_http_requests_total HTTP status codes per consumer/service/route in Kong');
  out.push('# TYPE kong_http_requests_total counter');
  for (const s of services) {
    for (const [code, count] of Object.entries(state.get(s.name).codes)) {
      out.push(`kong_http_requests_total{${lbl(s.name)},code="${code}",source="service"} ${count}`);
    }
  }

  const histograms = [
    ['kong_request_latency_ms', 'Total latency incurred during requests', 'request'],
    ['kong_kong_latency_ms', 'Latency added by Kong and enabled plugins', 'kong'],
    ['kong_upstream_latency_ms', 'Latency added by upstream response', 'upstream'],
  ];
  for (const [metric, help, key] of histograms) {
    out.push(`# HELP ${metric} ${help}`);
    out.push(`# TYPE ${metric} histogram`);
    for (const s of services) {
      const h = state.get(s.name)[key];
      BUCKETS.forEach((le, i) => out.push(`${metric}_bucket{${lbl(s.name)},le="${le}"} ${h.buckets[i]}`));
      out.push(`${metric}_bucket{${lbl(s.name)},le="+Inf"} ${h.count}`);
      out.push(`${metric}_sum{${lbl(s.name)}} ${h.sum.toFixed(3)}`);
      out.push(`${metric}_count{${lbl(s.name)}} ${h.count}`);
    }
  }
  return out.join('\n') + '\n';
}

// ---------- servidor HTTP ----------
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://mock');
  const route = `${req.method} ${url.pathname}`;
  console.log(`[kong-mock] ${route}`);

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

  if (!gatewayUp) return json(res, 503, { message: 'An unexpected error occurred' });

  switch (route) {
    case 'GET /status':
      return json(res, 200, {
        database: { reachable: true },
        server: {
          connections_accepted: 100000,
          connections_active: 3,
          connections_handled: 100000,
          connections_reading: 0,
          connections_waiting: 2,
          connections_writing: 1,
          total_requests: Object.values(Object.fromEntries(state)).reduce((n, st) => n + st.request.count, 0),
        },
      });
    case 'GET /services':
      return json(res, 200, { data: kongServices, next: null });
    case 'GET /plugins':
      return json(res, 200, { data: kongPlugins, next: null });
    case 'GET /metrics':
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4' });
      return res.end(renderMetrics());
    default:
      return json(res, 404, { message: 'Not found' });
  }
});

server.listen(PORT, () => console.log(`[kong-mock] Admin API simulada em http://0.0.0.0:${PORT}`));

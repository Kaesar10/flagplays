// Servidor estático + API de pago para FlagPlays. Sin dependencias.
// Uso: npm start  (ejecuta: node --env-file-if-exists=.env server.mjs)
//      node --env-file-if-exists=.env server.mjs [puerto]
//
// La configuración se lee del fichero .env de la raíz (ignorado por git; ver .env.example).
// Node >= 22.9 admite --env-file-if-exists=.env (arranca aunque no exista el fichero).
//
// Variables de entorno:
//   STRIPE_SECRET_KEY      Clave secreta de Stripe (sk_test_... en pruebas, sk_live_... en producción).
//   STRIPE_PRICE_ID        Price (price_...) real que se cobra. Lo decide el servidor, no el cliente.
//   STRIPE_WEBHOOK_SECRET  Secreto whsec_... para verificar la cabecera stripe-signature.
//   BASE_URL               Origen público, sin barra final (por defecto http://127.0.0.1:5173).
//                          success_url = BASE_URL + /landing/gracias.html
//                          cancel_url  = BASE_URL + /landing/
//
// Rutas:
//   GET  *             Estáticos (index.html raíz, landing/, assets/, styles/...).
//   POST /api/checkout  ->  200 { url } | 400 { error } | 502 { error } | 503 { error }
//   POST /api/webhook  Webhook de Stripe. Verifica SIEMPRE stripe-signature con STRIPE_WEBHOOK_SECRET
//                      (HMAC-SHA256 de timestamp + "." + payload). Si falta el secreto o no empieza
//                      por whsec_, NO se procesa el evento: se responde 400. Nunca se marca un pago
//                      sin firma verificada.
//                      -> 200 { received: true } | 400 { error }
//   Cada checkout.session.completed se registra en consola y se añade a pagos.log (raíz del proyecto).
//
// El .env de la raíz se carga al arrancar desde este mismo fichero (cargarEnvLocal), así que
// `node server.mjs` a secas ya lee las variables. Las variables ya definidas en el entorno real
// (panel de Render, shell) tienen prioridad y no se sobrescriben.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { appendFile, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, timingSafeEqual } from 'node:crypto';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

// Cargador mínimo de .env (sin dependencias). Solo rellena lo que falte: lo que ya venga del
// entorno real manda. Si no hay .env (Render), no hace nada y devuelve false.
function cargarEnvLocal() {
  let texto;
  try {
    texto = readFileSync(join(ROOT, '.env'), 'utf8');
  } catch {
    return false;
  }
  for (const linea of texto.split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;
    const m = limpia.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let valor = m[2].trim();
    if (valor.length >= 2 && ((valor.startsWith('"') && valor.endsWith('"')) || (valor.startsWith("'") && valor.endsWith("'")))) {
      valor = valor.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = valor;
  }
  return true;
}

const ENV_LOCAL = cargarEnvLocal();
const PORT = Number(process.env.PORT || process.argv[2] || 5173);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
};

const STRIPE_API = 'https://api.stripe.com/v1';
const MAX_BODY_BYTES = 1_000_000;

// ---------- utilidades HTTP ----------

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function readRaw(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('Cuerpo de la petición demasiado grande.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const raw = await readRaw(req);
  if (raw.length === 0) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw new Error('JSON no válido en el cuerpo de la petición.');
  }
}

// ---------- Stripe ----------

async function createCheckoutSession({ priceId, baseUrl }) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    const err = new Error('Pago no configurado: falta STRIPE_SECRET_KEY.');
    err.code = 'NO_KEY';
    throw err;
  }

  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('line_items[0][price]', priceId);
  params.set('line_items[0][quantity]', '1');
  params.set('success_url', baseUrl + '/landing/gracias.html');
  params.set('cancel_url', baseUrl + '/landing/');

  const response = await fetch(STRIPE_API + '/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detalle = (data && data.error && data.error.message) || 'Stripe respondió ' + response.status;
    const err = new Error(detalle);
    err.code = 'STRIPE_ERROR';
    throw err;
  }
  return data;
}

function parseSignatureHeader(header) {
  const partes = {};
  for (const trozo of String(header || '').split(',')) {
    const i = trozo.indexOf('=');
    if (i === -1) continue;
    const clave = trozo.slice(0, i).trim();
    const valor = trozo.slice(i + 1).trim();
    if (!clave) continue;
    (partes[clave] ||= []).push(valor);
  }
  return { timestamp: (partes.t || [])[0], firmas: partes.v1 || [] };
}

function verifySignature(payload, header, secret) {
  const { timestamp, firmas } = parseSignatureHeader(header);
  if (!timestamp || firmas.length === 0) return false;
  const esperado = createHmac('sha256', secret).update(timestamp + '.' + payload).digest('hex');
  const esperadoBuf = Buffer.from(esperado, 'utf8');
  return firmas.some((firma) => {
    const firmaBuf = Buffer.from(firma, 'utf8');
    return firmaBuf.length === esperadoBuf.length && timingSafeEqual(firmaBuf, esperadoBuf);
  });
}

// ---------- rutas de API ----------

function baseUrlActual() {
  return (process.env.BASE_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
}

async function handleCheckout(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido: usa POST.' });
  }

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  // El precio lo decide el servidor: se ignora cualquier priceId que mande el cliente.
  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) {
    return sendJson(res, 400, { error: 'Falta configurar STRIPE_PRICE_ID en el entorno.' });
  }

  try {
    const session = await createCheckoutSession({ priceId, baseUrl: baseUrlActual() });
    if (!session || !session.url) {
      return sendJson(res, 502, { error: 'Stripe no devolvió una URL de checkout.' });
    }
    return sendJson(res, 200, { url: session.url });
  } catch (err) {
    if (err && err.code === 'NO_KEY') {
      return sendJson(res, 503, { error: 'Pago no configurado (STRIPE_SECRET_KEY)' });
    }
    return sendJson(res, 502, { error: (err && err.message) || 'Error al crear la sesión de pago.' });
  }
}

// Registra un pago en consola y lo añade a pagos.log (una línea por pago, separada por tabuladores).
async function registrarPago(session, email) {
  const importe = session.amount_total ?? 'n/d';
  const moneda = session.currency || 'n/d';
  const estado = session.payment_status || 'n/d';
  console.log(
    `[stripe] PAGO sesión=${session.id || 'n/d'} email=${email} importe=${importe} ${moneda} estado=${estado}`
  );
  const linea = [new Date().toISOString(), session.id || 'n/d', email, importe, moneda, estado].join('\t') + '\n';
  try {
    const ruta = join(ROOT, 'pagos.log');
    let existe = true;
    try {
      await stat(ruta);
    } catch {
      existe = false;
    }
    const cabecera = existe ? '' : ['fecha', 'sesion', 'email', 'importe_centimos', 'moneda', 'estado'].join('\t') + '\n';
    await appendFile(ruta, cabecera + linea, 'utf8');
  } catch (err) {
    console.error('[stripe] no se pudo escribir pagos.log: ' + err.message);
  }
}

async function handleWebhook(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido: usa POST.' });
  }

  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  // Sin secreto válido no se procesa nada: fail closed. Un pago nunca se marca sin firma verificada.
  if (!secret.startsWith('whsec_')) {
    console.warn(
      secret
        ? '[stripe] webhook RECHAZADO: STRIPE_WEBHOOK_SECRET no empieza por whsec_. Evento no procesado.'
        : '[stripe] webhook RECHAZADO: falta STRIPE_WEBHOOK_SECRET. Evento no procesado.'
    );
    return sendJson(res, 400, {
      error: 'Webhook no configurado: falta STRIPE_WEBHOOK_SECRET. No se procesa ningún evento sin verificar la firma.',
    });
  }

  let raw;
  try {
    raw = await readRaw(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
  const payload = raw.toString('utf8');

  if (!verifySignature(payload, req.headers['stripe-signature'], secret)) {
    console.warn('[stripe] webhook RECHAZADO: firma stripe-signature ausente o no válida. Evento no procesado.');
    return sendJson(res, 400, { error: 'Firma de Stripe no válida.' });
  }

  let event;
  try {
    event = JSON.parse(payload);
  } catch {
    return sendJson(res, 400, { error: 'El payload firmado no es JSON válido.' });
  }

  if (event && event.type === 'checkout.session.completed') {
    const session = (event.data && event.data.object) || {};
    const email =
      (session.customer_details && session.customer_details.email) || session.customer_email || 'n/d';
    await registrarPago(session, email);
  } else {
    console.log('[stripe] evento recibido: ' + ((event && event.type) || 'desconocido'));
  }

  return sendJson(res, 200, { received: true });
}

// ---------- servidor ----------

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    if (pathname === '/api/checkout') {
      await handleCheckout(req, res);
      return;
    }
    if (pathname === '/api/webhook') {
      await handleWebhook(req, res);
      return;
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
      return;
    }

    let staticPath = pathname;
    if (staticPath.endsWith('/')) staticPath += 'index.html';
    const target = normalize(join(ROOT, staticPath));
    if (!target.startsWith(ROOT.endsWith(sep) ? ROOT : ROOT + sep)) {
      res.writeHead(403).end('403');
      return;
    }
    const info = await stat(target);
    if (info.isDirectory()) {
      res.writeHead(301, { Location: staticPath + '/' }).end();
      return;
    }
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — no encontrado');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`FlagPlays escuchando en http://${HOST}:${PORT}`);
  const ok = (v) => (v ? 'sí' : 'NO');
  console.log(
    `Stripe: STRIPE_SECRET_KEY=${ok(process.env.STRIPE_SECRET_KEY)} ` +
      `STRIPE_PRICE_ID=${ok(process.env.STRIPE_PRICE_ID)} ` +
      `STRIPE_WEBHOOK_SECRET=${ok(process.env.STRIPE_WEBHOOK_SECRET)} ` +
      `BASE_URL=${process.env.BASE_URL || '(por defecto http://127.0.0.1:5173)'}`
  );
});

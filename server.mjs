// Servidor estático + API de pago para FlagPlays. Sin dependencias.
// Uso: node server.mjs [puerto]
//
// Variables de entorno:
//   STRIPE_SECRET_KEY      Clave secreta de Stripe (sk_test_... en pruebas, sk_live_... en producción).
//   STRIPE_PRICE_ID        Price (price_...) por defecto si POST /api/checkout no recibe priceId.
//   STRIPE_WEBHOOK_SECRET  Secreto whsec_... para verificar la cabecera stripe-signature.
//   BASE_URL               Origen para success_url/cancel_url (por defecto http://127.0.0.1:5173).
//
// Rutas:
//   GET  *             Estáticos (index.html raíz, landing/, assets/, styles/...).
//   POST /api/checkout { priceId? }  ->  200 { url } | 400 { error } | 502 { error }
//   POST /api/webhook  Webhook de Stripe con firma obligatoria -> 200 { received: true } | 400 { error }
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, timingSafeEqual } from 'node:crypto';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.argv[2] || process.env.PORT || 5173);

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
  params.set('success_url', baseUrl + '/landing/index.html?estado=exito');
  params.set('cancel_url', baseUrl + '/landing/index.html?estado=cancelado');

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

  const priceId = (body && body.priceId) || process.env.STRIPE_PRICE_ID;
  if (!priceId) {
    return sendJson(res, 400, { error: 'Falta priceId en el body (o define STRIPE_PRICE_ID).' });
  }

  try {
    const session = await createCheckoutSession({ priceId, baseUrl: baseUrlActual() });
    if (!session || !session.url) {
      return sendJson(res, 502, { error: 'Stripe no devolvió una URL de checkout.' });
    }
    return sendJson(res, 200, { url: session.url });
  } catch (err) {
    if (err && err.code === 'NO_KEY') {
      return sendJson(res, 400, { error: err.message });
    }
    return sendJson(res, 502, { error: (err && err.message) || 'Error al crear la sesión de pago.' });
  }
}

async function handleWebhook(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido: usa POST.' });
  }

  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return sendJson(res, 400, { error: 'Webhook no configurado: falta STRIPE_WEBHOOK_SECRET.' });
  }

  let raw;
  try {
    raw = await readRaw(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
  const payload = raw.toString('utf8');

  if (!verifySignature(payload, req.headers['stripe-signature'], secret)) {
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
    console.log('[stripe] checkout.session.completed sesión=' + session.id + ' email=' + email);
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

server.listen(PORT, '127.0.0.1', () => {
  console.log(`FlagPlays en http://127.0.0.1:${PORT}`);
});

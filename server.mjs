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
import { createReadStream, readFileSync } from 'node:fs';
import { appendFile, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { correoConfigurado, emailValido, enviarCorreoCompra } from './server-lib/correo.mjs';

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

// La variable STRIPE_API_BASE solo se usa en las pruebas locales para apuntar a un Stripe falso.
const STRIPE_API = (process.env.STRIPE_API_BASE || 'https://api.stripe.com/v1').replace(/\/+$/, '');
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
  // Stripe sustituye {CHECKOUT_SESSION_ID} por la sesión real. La página de gracias usa ese
  // identificador para preguntar al servidor si la compra está pagada antes de dar las descargas.
  params.set('success_url', baseUrl + '/landing/gracias.html?session_id={CHECKOUT_SESSION_ID}');
  params.set('cancel_url', baseUrl + '/landing/#precios');
  params.set('metadata[producto]', 'flagplays');
  // Consentimiento expreso recogido en la landing con dos casillas separadas antes de pagar.
  // Queda registrado en la sesión de Stripe (y se le recuerda al comprador en la pasarela).
  params.set('metadata[acepta_terminos]', 'si');
  params.set('metadata[suministro_inmediato]', 'si');
  params.set('metadata[fecha_aceptacion]', new Date().toISOString());
  params.set(
    'custom_text[submit][message]',
    'Al pagar aceptas las condiciones de compra y solicitas el suministro inmediato de FlagPlays. Una vez iniciada la descarga, pierdes el derecho de desistimiento de 14 días naturales.'
  );
  // Configuración fiscal opcional. NO se activa por defecto: primero hay que decidir con el
  // asesor si el precio incluye IVA, darse de alta en Stripe Tax y probar en modo test.
  // CHECKOUT_AUTOMATIC_TAX=1 añade IVA según las direcciones y recoge NIF/dirección de facturación.
  // CHECKOUT_INVOICE=1 pide a Stripe que genere una factura por cada pago.
  if (process.env.CHECKOUT_AUTOMATIC_TAX === '1') {
    params.set('automatic_tax[enabled]', 'true');
    params.set('billing_address_collection', 'required');
    params.set('tax_id_collection[enabled]', 'true');
    params.set('customer_creation', 'always');
  }
  if (process.env.CHECKOUT_INVOICE === '1') {
    params.set('invoice_creation[enabled]', 'true');
    params.set('invoice_creation[invoice_data][description]', 'Licencia FlagPlays');
    params.set('invoice_creation[invoice_data][footer]', 'Gracias por tu compra. Para descargar la app abre el enlace de tu correo de compra.');
    params.set('invoice_creation[invoice_data][metadata][producto]', 'flagplays');
  }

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
  // Stripe recomienda tolerar como mucho cinco minutos de desfase (evita reenviar eventos viejos).
  const edad = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(edad) || edad > 300) return false;
  const esperado = createHmac('sha256', secret).update(timestamp + '.' + payload).digest('hex');
  const esperadoBuf = Buffer.from(esperado, 'utf8');
  return firmas.some((firma) => {
    const firmaBuf = Buffer.from(firma, 'utf8');
    return firmaBuf.length === esperadoBuf.length && timingSafeEqual(firmaBuf, esperadoBuf);
  });
}

// ---------- entrega verificada de las descargas ----------

// Los únicos ficheros que se entregan tras pagar. Se sirven por /api/descarga, nunca como
// estáticos: así la página de gracias y los enlaces no son un acceso gratuito a la app.
const ENTREGAS = {
  windows: {
    ruta: 'dist/Instalador-FlagPlays-1.1.0.exe',
    nombre: 'Instalador-FlagPlays-1.1.0.exe',
    tipo: 'application/vnd.microsoft.portable-executable',
  },
  android: {
    ruta: 'dist/FlagPlays.apk',
    nombre: 'FlagPlays.apk',
    tipo: 'application/vnd.android.package-archive',
  },
  portable: {
    ruta: 'dist/FlagPlays-Windows-x64.zip',
    nombre: 'FlagPlays-Windows-x64.zip',
    tipo: 'application/zip',
  },
};

const SESION_ID_RE = /^cs_(live|test)_[A-Za-z0-9]{10,}$/;
const verificadas = new Map(); // sesión -> { ok, hasta }
const VERIFICACION_MS = 5 * 60 * 1000;
const emailsEnviadas = new Set(); // caché del proceso; la definitiva es metadata.email_compra en Stripe
const emailsEnCurso = new Map();
const intentosRecuperar = new Map();

function crearDescargas(sessionId) {
  const descargas = {};
  for (const archivo of Object.keys(ENTREGAS)) {
    const firma = firmaDescarga(sessionId, archivo);
    const qs = new URLSearchParams({ sesion: sessionId, archivo, firma });
    descargas[archivo] = '/api/descarga?' + qs.toString();
  }
  return descargas;
}

async function getCheckoutSession(sessionId) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    const err = new Error('Pago no configurado.');
    err.code = 'NO_KEY';
    throw err;
  }
  const response = await fetch(STRIPE_API + '/checkout/sessions/' + encodeURIComponent(sessionId), {
    headers: { Authorization: 'Bearer ' + key },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const err = new Error((data && data.error && data.error.message) || 'Stripe respondió ' + response.status);
    err.code = 'STRIPE_ERROR';
    err.status = response.status;
    throw err;
  }
  return data;
}

function sesionPagada(session) {
  return (
    session &&
    session.object === 'checkout.session' &&
    session.mode === 'payment' &&
    session.status === 'complete' &&
    session.payment_status === 'paid' &&
    session.metadata &&
    session.metadata.producto === 'flagplays'
  );
}

// Firma el enlace de descarga con un HMAC derivado de la clave de Stripe. Sin la firma, el
// endpoint de descarga no sirve nada aunque se conozca el identificador de la sesión.
function firmaDescarga(sessionId, archivo) {
  return createHmac('sha256', process.env.STRIPE_SECRET_KEY || '')
    .update('descarga|' + sessionId + '|' + archivo)
    .digest('hex')
    .slice(0, 32);
}

function firmaValida(recibida, sessionId, archivo) {
  const esperada = Buffer.from(firmaDescarga(sessionId, archivo), 'utf8');
  const dada = Buffer.from(String(recibida || ''), 'utf8');
  return dada.length === esperada.length && timingSafeEqual(dada, esperada);
}

async function marcarEmailEnviado(sessionId, resultado) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return false;
  const params = new URLSearchParams();
  params.set('metadata[email_compra]', 'enviado');
  params.set('metadata[email_compra_en]', new Date().toISOString());
  params.set('metadata[email_compra_proveedor]', resultado.provider || 'desconocido');
  if (resultado.id) params.set('metadata[email_compra_id]', String(resultado.id).slice(0, 120));
  try {
    const r = await fetch(STRIPE_API + '/checkout/sessions/' + encodeURIComponent(sessionId), {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) {
      console.error(`[email] no se pudo guardar email_compra en Stripe para ${sessionId}: HTTP ${r.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[email] no se pudo guardar email_compra en Stripe para ${sessionId}: ${err.message}`);
    return false;
  }
}

// Envía el correo de una compra pagada. Idempotente:
// - metadata.email_compra en Stripe sobrevive a reinicios;
// - emailsEnviadas / emailsEnCurso evitan repetir en el mismo proceso;
// - Resend recibe además una Idempotency-Key estable.
async function procesarEmailCompra(session, source = 'webhook', { forzar = false } = {}) {
  const id = session && session.id;
  if (!id || !SESION_ID_RE.test(id)) return { estado: 'sesion-invalida' };
  if (!sesionPagada(session)) return { estado: 'no-pagada' };
  if (
    !forzar &&
    (emailsEnviadas.has(id) || (session.metadata && session.metadata.email_compra === 'enviado'))
  ) {
    console.log(`[email] compra ${id}: ya enviado; no se repite (${source}).`);
    return { estado: 'ya-enviado' };
  }
  if (emailsEnCurso.has(id)) return await emailsEnCurso.get(id);

  const trabajo = (async () => {
    if (!correoConfigurado()) {
      console.warn(`[email] compra ${id}: correo sin configurar; no se envía (${source}).`);
      return { estado: 'sin-configurar' };
    }
    const resultado = await enviarCorreoCompra({
      session,
      descargas: crearDescargas(id),
      baseUrl: baseUrlActual(),
      idempotencyKey: forzar
        ? `flagplays-compra-${id}-reenvio-${Date.now()}`
        : `flagplays-compra-${id}`,
    });
    emailsEnviadas.add(id);
    await marcarEmailEnviado(id, resultado);
    console.log(`[email] compra ${id}: correo enviado vía ${resultado.provider} (${source}).`);
    return { estado: 'enviado', ...resultado };
  })();

  emailsEnCurso.set(id, trabajo);
  try {
    return await trabajo;
  } finally {
    emailsEnCurso.delete(id);
  }
}

function iniciarEmailCompra(session, source) {
  if (!correoConfigurado()) return;
  procesarEmailCompra(session, source).catch((err) => {
    console.error(`[email] compra ${session && session.id}: fallo al enviar (${source}): ${err.message}`);
  });
}

async function handleEstadoCompra(req, res, url) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido: usa GET.' });
  }
  const sessionId = url.searchParams.get('session_id') || '';
  if (!SESION_ID_RE.test(sessionId)) {
    return sendJson(res, 400, { pagado: false, error: 'Falta el identificador de tu compra.' });
  }

  const guardada = verificadas.get(sessionId);
  let session;
  if (guardada && guardada.hasta > Date.now()) {
    session = guardada.session;
  } else {
    try {
      session = await getCheckoutSession(sessionId);
    } catch (err) {
      if (err.code === 'NO_KEY') {
        return sendJson(res, 503, { pagado: false, error: 'No se puede verificar el pago ahora mismo.' });
      }
      if (err.status === 404 || err.status === 400) {
        return sendJson(res, 404, { pagado: false, error: 'No existe ninguna compra con ese identificador.' });
      }
      console.error('[entrega] no se pudo consultar la sesión de Stripe: ' + err.message);
      return sendJson(res, 502, { pagado: false, error: 'No se pudo verificar el pago ahora mismo. Inténtalo de nuevo en un minuto.' });
    }
  }

  if (!sesionPagada(session)) {
    // No se cachea: una sesión puede pasar a pagada en cuanto Stripe confirma el cobro.
    return sendJson(res, 200, { pagado: false });
  }
  verificadas.set(sessionId, { session, hasta: Date.now() + VERIFICACION_MS });

  const descargas = crearDescargas(sessionId);
  // Red de seguridad: si el webhook aún no ha pasado (o falló el envío), la propia visita a
  // la página de gracias reintenta el correo en segundo plano. La marca en metadata evita
  // duplicados y emailsEnCurso evita carreras dentro del mismo proceso.
  iniciarEmailCompra(session, 'gracias');
  return sendJson(res, 200, {
    pagado: true,
    descargas,
    emailConfigurado: correoConfigurado(),
    emailEnviado: Boolean(session.metadata && session.metadata.email_compra === 'enviado'),
  });
}

async function handleDescarga(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método no permitido: usa GET.' });
  }
  const archivo = url.searchParams.get('archivo') || '';
  const sessionId = url.searchParams.get('sesion') || '';
  const entrega = Object.prototype.hasOwnProperty.call(ENTREGAS, archivo) ? ENTREGAS[archivo] : null;
  if (!entrega || !SESION_ID_RE.test(sessionId) || !firmaValida(url.searchParams.get('firma'), sessionId, archivo)) {
    return sendJson(res, 403, { error: 'Enlace de descarga no válido. Abre de nuevo la página de tu compra.' });
  }

  const ruta = join(ROOT, entrega.ruta);
  let info;
  try {
    info = await stat(ruta);
  } catch {
    console.error('[entrega] falta el fichero ' + entrega.ruta);
    return sendJson(res, 404, { error: 'Ese archivo todavía no está disponible. Escríbenos para que te lo enviemos.' });
  }

  res.writeHead(200, {
    'Content-Type': entrega.tipo,
    'Content-Length': info.size,
    'Content-Disposition': 'attachment; filename="' + entrega.nombre + '"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(ruta).on('error', (err) => {
    console.error('[entrega] error al leer ' + entrega.ruta + ': ' + err.message);
    res.destroy(err);
  }).pipe(res);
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

  // La renuncia al desistimiento de contenido digital exige consentimiento previo y expreso.
  // Sin la casilla marcada (acepta: true) no se crea la sesión de pago.
  if (!body || body.acepta !== true) {
    return sendJson(res, 400, {
      error: 'Debes aceptar las condiciones de compra y el suministro inmediato antes de pagar.',
    });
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

function permitirRecuperacion(clave) {
  const ahora = Date.now();
  const ventana = 15 * 60 * 1000;
  const recientes = (intentosRecuperar.get(clave) || []).filter((t) => ahora - t < ventana);
  if (recientes.length >= 4) {
    intentosRecuperar.set(clave, recientes);
    return false;
  }
  recientes.push(ahora);
  intentosRecuperar.set(clave, recientes);
  if (intentosRecuperar.size > 5000) {
    for (const [k, v] of intentosRecuperar) {
      if (!v.some((t) => ahora - t < ventana)) intentosRecuperar.delete(k);
    }
  }
  return true;
}

// Recuperación de acceso: el comprador escribe el correo con el que pagó y le reenviamos el
// último enlace de descarga de una compra FlagPlays pagada. La respuesta es siempre genérica
// para no revelar qué correos han comprado. Los pedidos viven en Stripe (fuente persistente).
async function handleRecuperar(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Método no permitido: usa POST.' });
  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
  const email = String((body && body.email) || '').trim().toLowerCase();
  if (!emailValido(email)) {
    return sendJson(res, 400, { error: 'Escribe un correo electrónico válido.' });
  }
  if (!correoConfigurado()) {
    return sendJson(res, 503, {
      error: 'La recuperación automática por correo no está disponible ahora mismo. Escríbenos a kaesar10@gmail.com.',
    });
  }
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = forwarded || (req.socket && req.socket.remoteAddress) || 'desconocida';
  if (!permitirRecuperacion(ip + '|' + email)) {
    return sendJson(res, 429, { error: 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.' });
  }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return sendJson(res, 503, { error: 'No se puede consultar la compra ahora mismo.' });
  try {
    const qs = new URLSearchParams({
      'customer_details[email]': email,
      status: 'complete',
      limit: '30',
    });
    const respuesta = await fetch(STRIPE_API + '/checkout/sessions?' + qs.toString(), {
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(12000),
    });
    const datos = await respuesta.json().catch(() => null);
    if (!respuesta.ok || !datos) throw new Error('Stripe respondió ' + respuesta.status);
    const compras = (datos.data || [])
      .filter(
        (s) =>
          s &&
          sesionPagada(s) &&
          String((s.customer_details && s.customer_details.email) || s.customer_email || '')
            .trim()
            .toLowerCase() === email
      )
      .sort((a, b) => (b.created || 0) - (a.created || 0));
    if (compras[0]) {
      try {
        await procesarEmailCompra(compras[0], 'recuperar', { forzar: true });
      } catch (err) {
        console.error(`[recuperar] fallo al reenviar el correo de ${compras[0].id}: ${err.message}`);
        return sendJson(res, 502, {
          error: 'No se pudo reenviar el correo ahora mismo. Inténtalo de nuevo dentro de un rato.',
        });
      }
    } else {
      console.log('[recuperar] solicitud sin compras pagadas asociadas.');
    }
    return sendJson(res, 200, {
      ok: true,
      mensaje: 'Si ese correo corresponde a una compra pagada, te hemos reenviado el acceso.',
    });
  } catch (err) {
    console.error('[recuperar] error: ' + err.message);
    return sendJson(res, 502, { error: 'No se pudo consultar la compra ahora mismo. Inténtalo de nuevo en un minuto.' });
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
  if (process.env.PAGOS_LOG === '0') return;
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
    if (!session.metadata || session.metadata.producto !== 'flagplays') {
      console.log('[stripe] checkout completado de otro producto: se ignora.');
    } else {
      await registrarPago(session, email);
      if (session.payment_status === 'paid') {
        try {
          await procesarEmailCompra(session, 'webhook');
        } catch (err) {
          // Devolver 5xx hace que Stripe reintente el webhook. No marcamos email_compra hasta
          // que el proveedor confirme, así que el reintento (o la página de gracias) lo reenvía.
          console.error(`[email] no se pudo enviar el correo de ${session.id}: ${err.message}`);
          return sendJson(res, 500, {
            error: 'No se pudo completar el envío del correo de compra. Se reintentará.',
          });
        }
      } else {
        console.log(`[stripe] pago pendiente de confirmación para ${session.id}; no se envía correo todavía.`);
      }
    }
  } else {
    console.log('[stripe] evento recibido: ' + ((event && event.type) || 'desconocido'));
  }

  return sendJson(res, 200, { received: true });
}

function handleSeo(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método no permitido: usa GET.' });
  }
  const base = baseUrlActual();
  let body;
  let tipo;
  if (pathname === '/robots.txt') {
    tipo = 'text/plain; charset=utf-8';
    body = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /landing/gracias.html',
      'Disallow: /landing/recuperar.html',
      'Sitemap: ' + base + '/sitemap.xml',
      '',
    ].join('\n');
  } else {
    tipo = 'application/xml; charset=utf-8';
    const rutas = [
      '/',
      '/docs/terminos.html',
      '/docs/privacidad.html',
      '/docs/aviso-legal.html',
      '/docs/licencia.html',
    ];
    const esc = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    body =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      rutas.map((r) => `  <url><loc>${esc(base + r)}</loc></url>`).join('\n') +
      '\n</urlset>\n';
  }
  res.writeHead(200, {
    'Content-Type': tipo,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function handleSalud(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método no permitido: usa GET.' });
  }
  const email = correoConfigurado();
  return sendJson(res, 200, {
    ok: true,
    servicio: 'flagplays',
    version: '1.1.0',
    ahora: new Date().toISOString(),
    uptime_s: Math.round(process.uptime()),
    config: {
      stripe: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID),
      webhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      email,
    },
  });
}

function handleConfigPublica(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'Método no permitido: usa GET.' });
  }
  const ga = String(process.env.GA_MEASUREMENT_ID || '').trim();
  return sendJson(res, 200, {
    gaMeasurementId: /^G-[A-Z0-9]{4,}$/i.test(ga) ? ga : '',
    emailConfigurado: correoConfigurado(),
  });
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
    if (pathname === '/api/recuperar') {
      await handleRecuperar(req, res);
      return;
    }
    if (pathname === '/api/health') {
      handleSalud(req, res);
      return;
    }
    if (pathname === '/api/config') {
      handleConfigPublica(req, res);
      return;
    }
    if (pathname === '/api/webhook') {
      await handleWebhook(req, res);
      return;
    }
    if (pathname === '/api/compra') {
      await handleEstadoCompra(req, res, url);
      return;
    }
    if (pathname === '/api/descarga') {
      await handleDescarga(req, res, url);
      return;
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
      return;
    }
    if (pathname === '/robots.txt' || pathname === '/sitemap.xml') {
      handleSeo(req, res, pathname);
      return;
    }

    // Las descargas solo salen por /api/descarga con la firma de una compra pagada.
    if (pathname === '/dist' || pathname.startsWith('/dist/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — no encontrado');
      return;
    }

    // Nunca se sirven ficheros ocultos: .env (claves de Stripe), .git, etc.
    if (pathname.split('/').some((trozo) => trozo.startsWith('.'))) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — no encontrado');
      return;
    }

    // pagos.log contiene correos de clientes y datos de compras: solo para el registro interno.
    if (pathname === '/pagos.log' || pathname.toLowerCase().endsWith('.log')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — no encontrado');
      return;
    }

    // La raíz pública es la landing de venta. La app (la demo del iframe) vive en
    // /index.html; el manifest PWA ya usa start_url "./index.html".
    let staticPath = pathname;
    if (staticPath === '/') staticPath = '/landing/index.html';
    else if (staticPath.endsWith('/')) staticPath += 'index.html';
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
      'Referrer-Policy': pathname === '/landing/gracias.html' ? 'no-referrer' : 'strict-origin-when-cross-origin',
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

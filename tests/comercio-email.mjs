// Integración del correo de compra y la recuperación de acceso, con Stripe y Brevo falsos.
// No toca servicios reales ni escribe pagos.log.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { createHmac } from 'node:crypto';
import { join } from 'node:path';
import { configCorreo, correoConfigurado, enviarCorreoCompra } from '../server-lib/correo.mjs';

const ROOT = join(import.meta.dirname, '..');
const PAID = 'cs_live_qaEmailPagada1234567890';
const PAID2 = 'cs_live_qaEmailPagadaDos1234567';
const SECRET = 'whsec_qa_correo_local';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

async function esperar(cond, ms = 6000) {
  const final = Date.now() + ms;
  while (Date.now() < final) {
    if (await cond()) return true;
    await sleep(50);
  }
  return false;
}

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const s = createNetServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

const baseSesion = {
  object: 'checkout.session', mode: 'payment', status: 'complete', payment_status: 'paid',
  amount_total: 2900, currency: 'eur', created: 1766400000,
};
const sessions = new Map([
  [PAID, { ...baseSesion, id: PAID, customer_details: { email: 'cliente@ejemplo.test', name: 'Cliente Prueba' }, metadata: { producto: 'flagplays' } }],
  [PAID2, { ...baseSesion, id: PAID2, created: 1766400100, customer_details: { email: 'otro@ejemplo.test' }, metadata: { producto: 'flagplays' } }],
]);
let ultimoCheckout = '';
let llamadasCheckout = 0;
const stripeUpdates = [];

const fakeStripe = createServer(async (req, res) => {
  const responder = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/v1/checkout/sessions') {
    let b = ''; for await (const c of req) b += c;
    ultimoCheckout = b; llamadasCheckout++;
    return responder(200, { id: 'cs_live_qaCreada123456789012', url: 'https://checkout.stripe.com/c/pay/cs_live_qaCreada123456789012' });
  }
  if (req.method === 'GET' && u.pathname === '/v1/checkout/sessions') {
    const email = u.searchParams.get('customer_details[email]');
    const data = [...sessions.values()].filter((s) => !email || String(s.customer_details?.email || '').toLowerCase() === email.toLowerCase());
    return responder(200, { object: 'list', data });
  }
  if (u.pathname.startsWith('/v1/checkout/sessions/')) {
    const id = decodeURIComponent(u.pathname.slice('/v1/checkout/sessions/'.length));
    const s = sessions.get(id);
    if (!s) return responder(404, { error: { message: 'No such checkout.session' } });
    if (req.method === 'GET') return responder(200, s);
    if (req.method === 'POST') {
      let b = ''; for await (const c of req) b += c;
      const form = new URLSearchParams(b);
      for (const [k, v] of form) { const m = k.match(/^metadata\[(.+)\]$/); if (m) s.metadata[m[1]] = v; }
      stripeUpdates.push(Object.fromEntries(form));
      return responder(200, s);
    }
  }
  return responder(404, { error: { message: 'ruta falsa desconocida ' + u.pathname } });
});

const emails = [];
let fallosEmail = 0;
const fakeEmail = createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c;
  if (req.method !== 'POST' || req.url !== '/v3/smtp/email') {
    res.writeHead(404).end('no');
    return;
  }
  if (fallosEmail > 0) {
    fallosEmail--;
    res.writeHead(500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: 'fallo simulado de Brevo' }));
    return;
  }
  emails.push({ headers: req.headers, body: JSON.parse(b) });
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ messageId: 'mensaje-qa-' + emails.length }));
});

await new Promise((r) => fakeStripe.listen(0, '127.0.0.1', r));
await new Promise((r) => fakeEmail.listen(0, '127.0.0.1', r));
const stripeBase = 'http://127.0.0.1:' + fakeStripe.address().port + '/v1';
const emailBase = 'http://127.0.0.1:' + fakeEmail.address().port;

function firmar(payload, t = Math.floor(Date.now() / 1000)) {
  return 't=' + t + ',v1=' + createHmac('sha256', SECRET).update(t + '.' + payload).digest('hex');
}
function evento(id, session) {
  return JSON.stringify({ id, type: 'checkout.session.completed', data: { object: session } });
}
function webhook(base, evt) {
  return fetch(base + '/api/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': firmar(evt) }, body: evt });
}

function entorno(baseUrl, extra = {}) {
  return {
    ...process.env, PORT: '', STRIPE_SECRET_KEY: 'sk_test_qa_correo', STRIPE_PRICE_ID: 'price_qa_correo',
    STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_API_BASE: stripeBase, BASE_URL: baseUrl,
    EMAIL_PROVIDER: 'brevo', EMAIL_FROM: 'FlagPlays <hola@flagplays.ejemplo>', EMAIL_REPLY_TO: 'soporte@flagplays.ejemplo',
    BREVO_API_KEY: 'clave-brevo-falsa', EMAIL_API_BASE: emailBase, RESEND_API_KEY: '', GA_MEASUREMENT_ID: 'G-TEST123456',
    PAGOS_LOG: '0', CHECKOUT_AUTOMATIC_TAX: '', CHECKOUT_INVOICE: '', ...extra,
  };
}

const hijos = [];
async function lanzar(extra = {}) {
  const puerto = await puertoLibre();
  const baseUrl = extra.BASE_URL_QA || 'https://flagplays.ejemplo';
  const env = entorno(baseUrl, extra);
  env.PORT = String(puerto);
  const hijo = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  hijos.push(hijo);
  let salida = '';
  hijo.stdout.on('data', (d) => (salida += d));
  hijo.stderr.on('data', (d) => (salida += d));
  const base = 'http://127.0.0.1:' + puerto;
  const listo = await esperar(async () => { try { return (await fetch(base + '/api/health')).ok; } catch { return false; } }, 5000);
  assert.ok(listo, 'el servidor de prueba arranca: ' + salida.slice(-500));
  return { hijo, base, salida: () => salida };
}

try {
  // --- Configuración y plantilla ---
  ok(!correoConfigurado({}), 'sin variables de correo, el módulo no finge estar configurado');
  ok(!configCorreo({ EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'x' }).valido, 'falta EMAIL_FROM y se detecta');
  const cfg = configCorreo({ EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_qa', EMAIL_FROM: 'FlagPlays <hola@flagplays.ejemplo>' });
  ok(cfg.valido && cfg.from.nombre === 'FlagPlays' && cfg.from.email === 'hola@flagplays.ejemplo' && cfg.apiBase === 'https://api.resend.com', 'configuración de Resend y remitente con nombre');
  let capturaResend;
  const respResend = await enviarCorreoCompra({
    session: sessions.get(PAID),
    descargas: { windows: '/api/descarga?archivo=windows', android: '/api/descarga?archivo=android', portable: '/api/descarga?archivo=portable' },
    baseUrl: 'https://flagplays.ejemplo',
    env: { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_qa', EMAIL_FROM: 'FlagPlays <hola@flagplays.ejemplo>' },
    idempotencyKey: 'flagplays-compra-' + PAID,
    fetchImpl: async (url, opts) => { capturaResend = { url, opts }; return new Response(JSON.stringify({ id: 'email_qa_1' }), { status: 200, headers: { 'content-type': 'application/json' } }); },
  });
  ok(capturaResend.url === 'https://api.resend.com/emails' && capturaResend.opts.headers.Authorization === 'Bearer re_qa' && capturaResend.opts.headers['Idempotency-Key'] === 'flagplays-compra-' + PAID, 'variante Resend: URL, autorización e idempotencia');
  const cuerpoResend = JSON.parse(capturaResend.opts.body);
  ok(cuerpoResend.to[0] === 'cliente@ejemplo.test' && cuerpoResend.from === 'FlagPlays <hola@flagplays.ejemplo>' && respResend.id === 'email_qa_1', 'variante Resend: destinatario y remitente');
  ok(cuerpoResend.html.includes('https://flagplays.ejemplo/landing/gracias.html?session_id=' + PAID) && cuerpoResend.text.includes('29,00') && cuerpoResend.text.includes('/api/descarga?archivo=android'), 'plantilla con página de gracias, importe y tres descargas');

  // --- Servidor con email configurado ---
  const srv = await lanzar();
  const h = await (await fetch(srv.base + '/api/health')).json();
  ok(h.ok === true && h.config.stripe === true && h.config.webhook === true && h.config.email === true, 'health refleja configuración de email, Stripe y webhook');
  ok(!JSON.stringify(h).includes('clave-brevo-falsa') && !JSON.stringify(h).includes(SECRET), 'health no expone secretos');
  const configPublica = await (await fetch(srv.base + '/api/config')).json();
  ok(configPublica.gaMeasurementId === 'G-TEST123456', '/api/config publica solo el ID de analítica');

  // La página de gracias verifica y, en segundo plano, envía el correo.
  let r = await fetch(srv.base + '/api/compra?session_id=' + PAID);
  let j = await r.json();
  ok(r.status === 200 && j.pagado === true && j.emailConfigurado === true && Object.keys(j.descargas).length === 3, '/api/compra pagada devuelve descargas y emailConfigurado');
  ok(await esperar(() => emails.length === 1), 'la verificación de la compra dispara el correo en segundo plano');
  ok(await esperar(() => sessions.get(PAID).metadata.email_compra === 'enviado'), 'Stripe conserva la marca email_compra=enviado');
  const e1 = emails[0];
  ok(e1.headers['api-key'] === 'clave-brevo-falsa' && e1.body.sender.email === 'hola@flagplays.ejemplo' && e1.body.to[0].email === 'cliente@ejemplo.test', 'Brevo recibe remitente, destinatario y clave correctos');
  ok(e1.body.subject.includes('FlagPlays') && e1.body.htmlContent.includes('29,00') && e1.body.htmlContent.includes('https://flagplays.ejemplo/landing/gracias.html?session_id=' + PAID), 'el correo incluye importe, enlace de gracias y contenido HTML');
  for (const archivo of ['windows', 'android', 'portable']) {
    ok(new RegExp('/api/descarga\\?[^\\s]*archivo=' + archivo + '&firma=[0-9a-f]{32}').test(e1.body.textContent), 'el texto del correo incluye la descarga firmada de ' + archivo);
  }
  ok(e1.body.htmlContent.includes('maquetado') === false && e1.body.htmlContent.includes('Hola, Cliente'), 'saludo personalizado y sin restos de plantilla');
  const actualizacion = stripeUpdates.find((u) => u['metadata[email_compra]'] === 'enviado');
  ok(Boolean(actualizacion) && actualizacion['metadata[email_compra_proveedor]'] === 'brevo' && actualizacion['metadata[email_compra_id]'] === 'mensaje-qa-1', 'la marca guardada incluye proveedor e id del mensaje');

  // Webhook duplicado: no reenvía.
  r = await webhook(srv.base, evento('evt_qa_correo_dup', await (await fetch(stripeBase + '/checkout/sessions/' + PAID)).json()));
  ok(r.status === 200, 'webhook duplicado responde 200');
  await sleep(350);
  ok(emails.length === 1, 'un webhook repetido no manda un segundo correo');

  // Fallo del proveedor: el webhook responde 500 y el reintento entrega una sola vez.
  fallosEmail = 1;
  let evt2 = evento('evt_qa_correo_2', await (await fetch(stripeBase + '/checkout/sessions/' + PAID2)).json());
  r = await webhook(srv.base, evt2);
  const respuestaFallo = await r.text();
  ok(r.status === 500, 'si el proveedor falla, el webhook responde 500 para que Stripe reintente: HTTP ' + r.status + ' ' + respuestaFallo.slice(0, 200) + ' · ' + srv.salida().slice(-600));
  ok(!sessions.get(PAID2).metadata.email_compra, 'un envío fallido no se marca como enviado');
  r = await webhook(srv.base, evt2);
  ok(r.status === 200, 'el reintento del webhook responde 200');
  ok(await esperar(() => emails.length === 2), 'el reintento envía el correo una sola vez');
  ok(emails[1].body.to[0].email === 'otro@ejemplo.test' && sessions.get(PAID2).metadata.email_compra === 'enviado', 'el reintento corresponde a la segunda compra');

  // Recuperación de acceso por correo.
  r = await fetch(srv.base + '/api/recuperar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'CLIENTE@ejemplo.test' }) });
  j = await r.json();
  ok(r.status === 200 && j.ok === true && j.mensaje.includes('Si ese correo'), 'recuperar devuelve un mensaje genérico');
  ok(await esperar(() => emails.length === 3), 'recuperar reenvía el acceso al comprador');
  ok(emails[2].body.to[0].email === 'cliente@ejemplo.test', 'el reenvío va al correo de la compra');
  r = await fetch(srv.base + '/api/recuperar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nadie@ejemplo.test' }) });
  j = await r.json();
  await sleep(300);
  ok(r.status === 200 && j.ok === true && emails.length === 3, 'correo sin compra recibe la misma respuesta genérica y no se envía nada');
  r = await fetch(srv.base + '/api/recuperar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'no-es-email' }) });
  ok(r.status === 400, 'recuperar valida el correo');
  r = await fetch(srv.base + '/api/recuperar');
  ok(r.status === 405, 'recuperar solo admite POST');

  // Facturación opcional: por defecto no se activa.
  r = await fetch(srv.base + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acepta: true }) });
  ok(r.status === 200 && llamadasCheckout === 1, 'checkout de prueba creado contra Stripe falso');
  let form = new URLSearchParams(ultimoCheckout);
  ok(!form.has('automatic_tax[enabled]') && !form.has('invoice_creation[enabled]'), 'por defecto el checkout no activa impuestos ni facturas');

  const srvFiscal = await lanzar({ CHECKOUT_AUTOMATIC_TAX: '1', CHECKOUT_INVOICE: '1' });
  r = await fetch(srvFiscal.base + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acepta: true }) });
  ok(r.status === 200 && llamadasCheckout === 2, 'checkout con banderas fiscales creado contra Stripe falso');
  form = new URLSearchParams(ultimoCheckout);
  ok(form.get('automatic_tax[enabled]') === 'true' && form.get('billing_address_collection') === 'required' && form.get('tax_id_collection[enabled]') === 'true' && form.get('customer_creation') === 'always', 'CHECKOUT_AUTOMATIC_TAX añade impuesto, dirección y NIF');
  ok(form.get('invoice_creation[enabled]') === 'true' && form.get('invoice_creation[invoice_data][description]') === 'Licencia FlagPlays' && form.get('metadata[producto]') === 'flagplays', 'CHECKOUT_INVOICE pide factura sin perder la metadata del pedido');
} finally {
  for (const h of hijos) h.kill();
  fakeStripe.close();
  fakeEmail.close();
  await sleep(250);
}

console.log(`OK: ${n} comprobaciones de correo, recuperación y fiscalidad (tests/comercio-email.mjs).`);

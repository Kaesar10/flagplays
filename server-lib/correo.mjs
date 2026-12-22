// Correo transaccional de FlagPlays. Sin dependencias: habla por HTTP con Brevo o Resend.
//
// Variables de entorno:
//   EMAIL_PROVIDER   "brevo" | "resend" (opcional si solo hay una clave)
//   EMAIL_FROM       "FlagPlays <hola@tudominio.com>" (o solo el correo)
//   EMAIL_REPLY_TO   correo de respuesta (por defecto, el de EMAIL_FROM)
//   BREVO_API_KEY    clave de API de Brevo (https://app.brevo.com/settings/keys/api)
//   RESEND_API_KEY   alternativa: clave de Resend (https://resend.com/api-keys)
//   EMAIL_API_BASE   solo para QA: origen falso (https://api.brevo.com por defecto)

const BREVO_BASE = 'https://api.brevo.com';
const RESEND_BASE = 'https://api.resend.com';
const CORREO_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function emailValido(valor) {
  return typeof valor === 'string' && valor.length <= 254 && CORREO_RE.test(valor.trim());
}

function parseRemitente(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return null;
  const m = texto.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  if (m) {
    const nombre = m[1].replace(/^["']|["']$/g, '').trim() || 'FlagPlays';
    const email = m[2].trim();
    return emailValido(email) ? { nombre, email } : null;
  }
  return emailValido(texto) ? { nombre: 'FlagPlays', email: texto } : null;
}

export function configCorreo(env = process.env) {
  const pedido = String(env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const hayBrevo = Boolean(String(env.BREVO_API_KEY || '').trim());
  const hayResend = Boolean(String(env.RESEND_API_KEY || '').trim());
  const provider = pedido || (hayBrevo ? 'brevo' : hayResend ? 'resend' : '');
  const key = provider === 'brevo' ? env.BREVO_API_KEY : provider === 'resend' ? env.RESEND_API_KEY : '';
  const from = parseRemitente(env.EMAIL_FROM);
  const replyTo = String(env.EMAIL_REPLY_TO || (from && from.email) || '').trim();
  const apiBase = String(
    env.EMAIL_API_BASE || (provider === 'resend' ? RESEND_BASE : BREVO_BASE)
  ).replace(/\/+$/, '');
  const valido = (provider === 'brevo' || provider === 'resend') && Boolean(key) && Boolean(from);
  return {
    provider,
    key: String(key || '').trim(),
    from,
    replyTo: emailValido(replyTo) ? replyTo : from ? from.email : '',
    apiBase,
    valido,
  };
}

export function correoConfigurado(env = process.env) {
  return configCorreo(env).valido;
}

function esc(valor) {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function dinero(session) {
  const importe = Number(session.amount_total || 0) / 100;
  const moneda = String(session.currency || 'eur').toUpperCase();
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda }).format(importe);
  } catch {
    return importe.toFixed(2) + ' ' + moneda;
  }
}

function URLde(baseUrl, ruta) {
  if (/^https?:\/\//i.test(ruta || '')) return ruta;
  return String(baseUrl || '').replace(/\/+$/, '') + (String(ruta || '').startsWith('/') ? '' : '/') + (ruta || '');
}

// Construye el correo de compra. `descargas` es el mismo objeto que devuelve /api/compra:
// { windows: '/api/descarga?...', android: '...', portable: '...' }.
export function construirCorreoCompra({ session, descargas, baseUrl, soporte = 'kaesar10@gmail.com' }) {
  if (!session || !session.id) throw new Error('Sesión de compra no válida para el correo.');
  if (!descargas || !descargas.windows || !descargas.android || !descargas.portable) {
    throw new Error('Faltan enlaces de descarga para el correo.');
  }
  const email = (session.customer_details && session.customer_details.email) || session.customer_email || '';
  if (!emailValido(email)) throw new Error('La compra no tiene un correo de destino válido.');

  const nombre = String((session.customer_details && session.customer_details.name) || '').trim();
  const saludo = nombre ? `Hola, ${esc(nombre.split(/\s+/)[0])}:` : 'Hola:';
  const graciasUrl = URLde(baseUrl, '/landing/gracias.html?session_id=' + encodeURIComponent(session.id));
  const absolutas = Object.fromEntries(
    Object.entries(descargas).map(([clave, ruta]) => [clave, URLde(baseUrl, ruta)])
  );
  const importe = dinero(session);
  const subject = 'Tu licencia de FlagPlays ya está lista';

  const filas = [
    ['Windows 10 u 11 · instalador (.exe)', absolutas.windows],
    ['Windows · carpeta portable (.zip)', absolutas.portable],
    ['Android · APK', absolutas.android],
  ];
  const listaHtml = filas
    .map(
      ([texto, url]) =>
        `<li style="margin:0 0 10px"><a href="${esc(url)}" style="color:#9ef01a;font-weight:700;text-decoration:none">${esc(texto)}</a></li>`
    )
    .join('');
  const listaTexto = filas.map(([texto, url]) => `- ${texto}: ${url}`).join('\n');

  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#07130c;color:#eaf7ec;font-family:Arial,Helvetica,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#07130c">
    <tr><td align="center" style="padding:28px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#0e1f14;border:1px solid #294d37;border-radius:20px">
        <tr><td style="padding:30px 32px 6px">
          <img src="${esc(URLde(baseUrl, '/landing/apple-touch-icon.png'))}" width="64" height="64" alt="FlagPlays" style="display:block;border:0;border-radius:16px">
          <p style="margin:18px 0 0;color:#9ef01a;font-size:13px;font-weight:700;letter-spacing:2px;text-transform:uppercase">Compra completada</p>
          <h1 style="margin:10px 0 14px;font-size:30px;line-height:1.1;color:#ffffff">Tu licencia de FlagPlays ya está lista</h1>
          <p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#eaf7ec">${saludo}</p>
          <p style="margin:0 0 20px;font-size:16px;line-height:1.6;color:#c9ddce">Gracias por tu compra. El pago de <strong style="color:#ffffff">${esc(importe)}</strong> se ha completado y ya puedes descargar FlagPlays para Windows o Android.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td style="border-radius:12px;background:#9ef01a">
            <a href="${esc(graciasUrl)}" style="display:inline-block;padding:14px 22px;color:#07130c;font-size:16px;font-weight:800;text-decoration:none;border-radius:12px">Abrir mis descargas</a>
          </td></tr></table>
          <p style="margin:0 0 10px;font-size:14px;color:#c9ddce">También puedes descargar directamente:</p>
          <ul style="margin:0 0 24px;padding:0 0 0 20px;font-size:14px;line-height:1.6">${listaHtml}</ul>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#c9ddce">Este enlace es personal y no caduca: guarda este correo para volver a descargar cuando lo necesites. La licencia es de por vida, sin suscripciones.</p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#c9ddce">¿Algún problema? Responde a este correo o escríbenos a <a href="mailto:${esc(soporte)}" style="color:#9ef01a">${esc(soporte)}</a>.</p>
          <p style="margin:0 0 28px;font-size:13px;color:#8fa899">Referencia de compra: ${esc(session.id)} · <a href="${esc(URLde(baseUrl, '/docs/terminos.html'))}" style="color:#8fa899">Condiciones de compra</a></p>
        </td></tr>
      </table>
      <p style="max-width:600px;margin:16px auto 0;color:#6f8a78;font-size:12px;line-height:1.6">FlagPlays · César Enrique Frías Ramos · NIF 79203555L · Sanlúcar la Mayor (Sevilla), España</p>
    </td></tr>
  </table>
</body>
</html>`;

  const texto = [
    'FlagPlays — Tu licencia ya está lista',
    '',
    saludo,
    '',
    `Gracias por tu compra. El pago de ${importe} se ha completado.`,
    'Abre tu página de descargas: ' + graciasUrl,
    '',
    'Descargas directas:',
    listaTexto,
    '',
    'Guarda este correo: el enlace es personal y no caduca. La licencia es de por vida, sin suscripciones.',
    '',
    `¿Algún problema? Responde a este correo o escribe a ${soporte}.`,
    `Referencia de compra: ${session.id}`,
  ].join('\n');

  return { to: email.trim(), subject, html, text: texto };
}

// Envía el correo de compra. Lanza un error si no hay configuración o si el proveedor falla.
export async function enviarCorreoCompra({ session, descargas, baseUrl, env = process.env, fetchImpl = fetch, idempotencyKey }) {
  const config = configCorreo(env);
  if (!config.valido) {
    const err = new Error('Correo no configurado: faltan EMAIL_FROM y BREVO_API_KEY o RESEND_API_KEY.');
    err.code = 'EMAIL_NO_CONFIG';
    throw err;
  }
  const mensaje = construirCorreoCompra({ session, descargas, baseUrl, soporte: env.EMAIL_REPLY_TO || 'kaesar10@gmail.com' });
  const cabeceras = { 'Content-Type': 'application/json', Accept: 'application/json' };
  let url;
  let cuerpo;
  if (config.provider === 'brevo') {
    url = config.apiBase + '/v3/smtp/email';
    cabeceras['api-key'] = config.key;
    cuerpo = {
      sender: { name: config.from.nombre, email: config.from.email },
      to: [{ email: mensaje.to }],
      replyTo: config.replyTo ? { email: config.replyTo, name: 'FlagPlays' } : undefined,
      subject: mensaje.subject,
      htmlContent: mensaje.html,
      textContent: mensaje.text,
      tags: ['flagplays-compra'],
    };
  } else {
    url = config.apiBase + '/emails';
    cabeceras.Authorization = 'Bearer ' + config.key;
    if (idempotencyKey) cabeceras['Idempotency-Key'] = idempotencyKey;
    cuerpo = {
      from: `${config.from.nombre} <${config.from.email}>`,
      to: [mensaje.to],
      reply_to: config.replyTo || undefined,
      subject: mensaje.subject,
      html: mensaje.html,
      text: mensaje.text,
    };
  }

  let respuesta;
  try {
    respuesta = await fetchImpl(url, {
      method: 'POST',
      headers: cabeceras,
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    const e = new Error('No se pudo contactar con el proveedor de correo: ' + (err && err.message));
    e.code = 'EMAIL_NETWORK';
    throw e;
  }
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detalle = (datos && (datos.message || datos.error || datos.name)) || 'HTTP ' + respuesta.status;
    const err = new Error('El proveedor de correo rechazó el envío: ' + String(detalle).slice(0, 300));
    err.code = 'EMAIL_API';
    err.status = respuesta.status;
    throw err;
  }
  return {
    provider: config.provider,
    to: mensaje.to,
    id: (datos && (datos.messageId || datos.id)) || null,
  };
}

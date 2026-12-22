#!/usr/bin/env node
// Exporta las ventas pagadas de FlagPlays desde Stripe (que es el registro persistente de pedidos).
// Uso:
//   node tools/exportar-ventas.mjs                 (CSV por pantalla)
//   node tools/exportar-ventas.mjs ventas.csv      (escribe el CSV)
//   node tools/exportar-ventas.mjs ventas.csv 2026-12-01 2026-12-31
// No modifica nada en Stripe. La clave se lee del entorno o de .env (nunca se imprime).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

function cargarEnvLocal() {
  let texto;
  try { texto = readFileSync(resolve('.env'), 'utf8'); } catch { return; }
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.trim().match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}
cargarEnvLocal();

const key = process.env.STRIPE_SECRET_KEY || '';
if (!key) {
  console.error('Falta STRIPE_SECRET_KEY (entorno o .env).');
  process.exit(1);
}
const [outArg, desdeArg, hastaArg] = process.argv.slice(2);
const apiBase = (process.env.STRIPE_API_BASE || 'https://api.stripe.com/v1').replace(/\/+$/, '');
if (apiBase === 'https://api.stripe.com/v1' && !/^(sk|rk)_live_/.test(key)) {
  console.error('Aviso: la clave no parece live; el listado será del entorno de pruebas.');
}

const isoDia = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? Math.floor(new Date(v + 'T00:00:00Z').getTime() / 1000) : null;
const desde = isoDia(desdeArg);
const hasta = isoDia(hastaArg);
if ((desdeArg && desde === null) || (hastaArg && hasta === null)) {
  console.error('Las fechas deben ser YYYY-MM-DD.');
  process.exit(2);
}

async function stripeGet(pathname, params) {
  const url = new URL(apiBase + pathname);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + key } });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error((data && data.error && data.error.message) || 'Stripe HTTP ' + r.status);
  return data;
}

const ventas = [];
let startingAfter = '';
let paginas = 0;
try {
  while (paginas < 50) {
    const params = { status: 'complete', limit: 100 };
    if (startingAfter) params.starting_after = startingAfter;
    if (desde !== null) params['created[gte]'] = desde;
    if (hasta !== null) params['created[lte]'] = hasta + 86399;
    const page = await stripeGet('/checkout/sessions', params);
    const lote = Array.isArray(page.data) ? page.data : [];
    for (const s of lote) {
      if (s && s.metadata && s.metadata.producto === 'flagplays' && s.payment_status === 'paid') ventas.push(s);
    }
    paginas++;
    if (!page.has_more || !lote.length) break;
    startingAfter = lote[lote.length - 1].id;
  }
} catch (err) {
  console.error('No se pudieron leer las ventas de Stripe: ' + err.message);
  process.exit(1);
}

ventas.sort((a, b) => (a.created || 0) - (b.created || 0));
const csvCell = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
const cabecera = ['fecha_iso', 'email', 'nombre', 'importe_eur', 'moneda', 'estado', 'sesion', 'email_compra', 'email_enviado_en', 'proveedor_email'];
const filas = ventas.map((s) => [
  s.created ? new Date(s.created * 1000).toISOString() : '',
  (s.customer_details && s.customer_details.email) || s.customer_email || '',
  (s.customer_details && s.customer_details.name) || '',
  ((s.amount_total ?? 0) / 100).toFixed(2),
  String(s.currency || '').toUpperCase(),
  s.payment_status || '',
  s.id || '',
  (s.metadata && s.metadata.email_compra) || '',
  (s.metadata && s.metadata.email_compra_en) || '',
  (s.metadata && s.metadata.email_compra_proveedor) || '',
]);
const csv = [cabecera, ...filas].map((fila) => fila.map(csvCell).join(',')).join('\r\n') + '\r\n';
if (outArg) {
  const destino = resolve(outArg);
  writeFileSync(destino, csv, 'utf8');
  console.error(`Exportadas ${ventas.length} ventas pagadas de FlagPlays a ${destino}`);
} else {
  process.stdout.write(csv);
  console.error(`\n${ventas.length} ventas pagadas de FlagPlays (${paginas} página(s) de Stripe).`);
}

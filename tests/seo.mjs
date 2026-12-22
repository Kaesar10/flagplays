// SEO técnico: robots.txt y sitemap.xml dinámicos según BASE_URL, JSON-LD válido y página de recuperación.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer as createNetServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

const puerto = await new Promise((resolve, reject) => {
  const s = createNetServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const hijo = spawn(process.execPath, ['server.mjs'], {
  cwd: ROOT,
  env: {
    ...process.env, PORT: String(puerto), BASE_URL: 'https://flagplays.ejemplo',
    STRIPE_SECRET_KEY: 'sk_test_qa_seo', STRIPE_PRICE_ID: 'price_qa_seo',
    STRIPE_WEBHOOK_SECRET: 'whsec_qa_seo', GA_MEASUREMENT_ID: '', PAGOS_LOG: '0',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const base = 'http://127.0.0.1:' + puerto;
try {
  let listo = false;
  for (let i = 0; i < 40 && !listo; i++) {
    await sleep(150);
    try { listo = (await fetch(base + '/api/health')).ok; } catch {}
  }
  ok(listo, 'servidor de prueba arranca');

  const r = await fetch(base + '/robots.txt');
  const robots = await r.text();
  ok(r.status === 200 && (r.headers.get('content-type') || '').includes('text/plain'), 'robots.txt responde 200 text/plain');
  ok(robots.includes('User-agent: *') && robots.includes('Allow: /'), 'robots permite el rastreo general');
  ok(robots.includes('Disallow: /api/') && robots.includes('Disallow: /landing/gracias.html') && robots.includes('Disallow: /landing/recuperar.html'), 'robots excluye API y páginas privadas');
  ok(robots.includes('Sitemap: https://flagplays.ejemplo/sitemap.xml') && !robots.includes('onrender'), 'robots usa BASE_URL y no el dominio antiguo');
  ok((await fetch(base + '/robots.txt', { method: 'HEAD' })).status === 200, 'robots admite HEAD');
  ok((await fetch(base + '/robots.txt', { method: 'POST' })).status === 405, 'robots rechaza POST');

  const s = await fetch(base + '/sitemap.xml');
  const sitemap = await s.text();
  ok(s.status === 200 && (s.headers.get('content-type') || '').includes('application/xml'), 'sitemap.xml responde 200 application/xml');
  for (const ruta of ['/', '/docs/terminos.html', '/docs/privacidad.html', '/docs/aviso-legal.html', '/docs/licencia.html']) {
    ok(sitemap.includes('<loc>https://flagplays.ejemplo' + ruta + '</loc>'), 'sitemap incluye ' + ruta);
  }
  ok(!sitemap.includes('gracias.html') && !sitemap.includes('recuperar.html') && !sitemap.includes('onrender'), 'sitemap no incluye páginas privadas ni dominio antiguo');
  ok(sitemap.startsWith('<?xml') && sitemap.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'), 'sitemap tiene el formato sitemaps.org');

  const html = readFileSync(join(ROOT, 'landing/index.html'), 'utf8');
  const bloques = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  ok(bloques.length === 1, 'hay un bloque JSON-LD');
  const datos = JSON.parse(bloques[0][1]);
  const grafo = datos['@graph'] || [];
  const app = grafo.find((x) => x['@type'] === 'SoftwareApplication');
  const faq = grafo.find((x) => x['@type'] === 'FAQPage');
  ok(Boolean(app) && app.name === 'FlagPlays' && app.offers?.['@type'] === 'Offer', 'JSON-LD incluye SoftwareApplication con oferta');
  ok(app?.offers?.price === '29.00' && app?.offers?.priceCurrency === 'EUR' && app?.offers?.availability === 'https://schema.org/InStock', 'la oferta estructura 29 EUR');
  ok(app?.applicationCategory === 'SportsApplication' && /Windows/.test(app?.operatingSystem || '') && /Android/.test(app?.operatingSystem || ''), 'la app declara categoría y sistemas operativos');
  ok(Array.isArray(app?.featureList) && app.featureList.length >= 5, 'la app enumera funcionalidades');
  ok(Boolean(faq) && Array.isArray(faq.mainEntity) && faq.mainEntity.length === 6, 'FAQPage incluye las 6 preguntas');
  ok(faq.mainEntity.every((q) => q['@type'] === 'Question' && q.acceptedAnswer?.['@type'] === 'Answer' && q.acceptedAnswer.text.length > 10), 'cada pregunta FAQ tiene respuesta');
  const preguntasHtml = [...html.matchAll(/<summary>([^<]+)<\/summary>/g)].map((m) => m[1].replaceAll('&amp;', '&'));
  ok(faq.mainEntity.every((q) => preguntasHtml.includes(q.name)), 'las preguntas del JSON-LD coinciden con el HTML visible');
  ok(!bloques[0][1].includes('<script') && !bloques[0][1].includes('</script'), 'el JSON-LD no contiene etiquetas de script anidadas');

  const rec = await fetch(base + '/landing/recuperar.html');
  const recHtml = await rec.text();
  ok(rec.status === 200 && recHtml.includes('noindex') && recHtml.includes('id="form-recuperar"') && recHtml.includes('/api/recuperar'), 'la página de recuperación existe, es noindex y tiene formulario funcional');
  const gracias = await (await fetch(base + '/landing/gracias.html')).text();
  ok(gracias.includes('recuperar.html') && gracias.includes('emailConfigurado'), 'gracias enlaza la recuperación y refleja el estado del correo');
  const pagina = await fetch(base + '/landing/analitica.js');
  const analitica = await pagina.text();
  ok(pagina.status === 200 && analitica.includes('googletagmanager.com/gtag/js') && analitica.includes('localStorage') && analitica.includes("preferencia === 'aceptar'"), 'analitica.js se sirve y solo carga GA tras aceptar');

  // Sin GA configurado, /api/config no publica ningún ID.
  const cfg = await (await fetch(base + '/api/config')).json();
  ok(cfg.gaMeasurementId === '', 'sin GA_MEASUREMENT_ID, /api/config devuelve vacío');
} finally {
  hijo.kill();
  await sleep(150);
}
console.log(`OK: ${n} comprobaciones SEO y de rastreo (tests/seo.mjs).`);

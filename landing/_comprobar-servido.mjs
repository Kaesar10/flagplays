// Comprueba que el servidor sirve todos los recursos de la landing con 200.
// Arranca antes `node server.mjs` (usa http://127.0.0.1:5173).
const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const rutas = [
  '/',
  '/index.html',
  '/landing/index.html',
  '/landing/landing.css',
  '/landing/landing.js',
  '/landing/favicon.png',
  '/landing/apple-touch-icon.png',
  '/landing/img/logo-flagplays-512.webp',
  '/landing/img/logo-flagplays-256.webp',
  '/landing/img/logo-flagplays-128.webp',
  '/landing/img/estadio.webp',
  '/landing/img/estadio-800.webp',
  '/landing/img/campo.webp',
  '/landing/img/flag-football.webp',
  '/landing/img/og-flagplays.jpg',
  '/landing/fuentes/inter-latin.woff2',
  '/landing/fuentes/barlow-condensed-800-latin.woff2',
  '/docs/terminos.html',
  '/docs/privacidad.html',
];

let fallos = 0;
for (const ruta of rutas) {
  try {
    const res = await fetch(BASE + ruta, { redirect: 'follow' });
    const buf = await res.arrayBuffer();
    const ok = res.status === 200 && buf.byteLength > 0;
    if (!ok) fallos++;
    console.log(`${ok ? 'OK  ' : 'FALLO'} ${res.status} ${String(buf.byteLength).padStart(8)} B  ${res.headers.get('content-type') || '-'}  ${ruta}`);
  } catch (err) {
    fallos++;
    console.log(`FALLO --- ${ruta} -> ${err.message}`);
  }
}
console.log(fallos === 0 ? '\nTodo servido correctamente.' : `\n${fallos} recurso(s) con problemas.`);
process.exit(fallos === 0 ? 0 : 1);

// Comprueba que el servidor sirve todos los recursos de la landing con 200.
const BASE = 'http://127.0.0.1:5173';
const rutas = [
  '/landing/index.html',
  '/landing/landing.css',
  '/landing/landing.js',
  '/landing/logo.svg',
  '/landing/img/estadio.jpg',
  '/landing/img/campo.jpg',
  '/landing/img/flag-football.jpg',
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

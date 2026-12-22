// Comprobaciones estáticas de la landing de venta (estructura, assets, consentimiento y créditos).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const html = leer('landing/index.html');
const css = leer('landing/landing.css');
const js = leer('landing/landing.js');
const gracias = leer('landing/gracias.html');
const main = leer('src/main.js');

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

ok(/<base href="\/landing\/">/.test(html), 'la landing usa base /landing/ para servirse también en la raíz');
ok(/<main id="contenido" tabindex="-1">/.test(html) && /<\/main>/.test(html), 'contenido dentro de <main>');
ok(/class="saltar" href="#contenido"/.test(html), 'enlace para saltar al contenido');
ok((html.match(/<h1\b/g) || []).length === 1, 'un único h1');
ok(/<html lang="es">/.test(html), 'idioma español declarado');
ok(/rel="canonical" href="https:\/\/flagplays\.onrender\.com\/"/.test(html), 'URL canónica');
ok(/property="og:image" content="https:\/\/flagplays\.onrender\.com\/landing\/img\/og-flagplays\.jpg"/.test(html), 'imagen Open Graph declarada');
ok(fs.existsSync(path.join(root, 'landing/img/og-flagplays.jpg')), 'la imagen Open Graph existe');
ok(/rel="icon" href="favicon\.png"/.test(html) && fs.existsSync(path.join(root, 'landing/favicon.png')), 'favicon PNG declarado y presente');
ok(/rel="apple-touch-icon" href="apple-touch-icon\.png"/.test(html) && fs.existsSync(path.join(root, 'landing/apple-touch-icon.png')), 'icono táctil de Apple propio');
ok(/class="marca"/.test(html) && /id="titulo-marca"/.test(html) && /<img src="img\/logo-flagplays-512\.webp"[^>]+srcset="img\/logo-flagplays-256\.webp 256w, img\/logo-flagplays-512\.webp 512w"[^>]+width="260"/.test(html), 'sección de marca con el icono 3D en grande y srcset responsive');
const iconos = [128, 256, 512].map((s) => {
  const b = fs.readFileSync(path.join(root, `landing/img/logo-flagplays-${s}.webp`));
  return b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' && b.length > 1000;
});
ok(iconos.every(Boolean), 'icono WanGP en WebP en tres tamaños');
ok((html.match(/img\/logo-flagplays-128\.webp/g) || []).length === 2 && (gracias.match(/img\/logo-flagplays-128\.webp/g) || []).length === 2, 'cabecera, pie y gracias usan el icono nuevo');
ok(fs.existsSync(path.join(root, 'landing/apple-touch-icon.png')) && !/logo\.svg/.test(html), 'ya no se usa el logo SVG antiguo');

// La demo no puede tapar la app con el modal de términos, pero la app normal sí debe seguir pidiéndolos.
ok(/<iframe src="\/index\.html\?demo=1" title="Demo interactiva de FlagPlays" loading="lazy"><\/iframe>/.test(html), 'iframe de demo en modo demo y carga diferida');
ok(/modoDemo = new URLSearchParams\(window\.location\.search\)\.get\('demo'\) === '1'/.test(main), 'main.js detecta el modo demo');
ok(/if \(!isAccepted\(\) && !modoDemo\)/.test(main), 'el modo demo no muestra el diálogo bloqueante');
ok(/ensureTermsAccepted/.test(main), 'la app normal sigue llamando a la aceptación de términos');

// Consentimiento de compra.
ok(/id="acepto-terminos"[^>]*required/.test(html) && /id="acepto-inmediato"[^>]*required/.test(html), 'dos casillas obligatorias de consentimiento');
ok(/id="btn-comprar"[^>]*\bdisabled\b/.test(html), 'botón de compra deshabilitado por defecto');
ok(/acepta:\s*true/.test(js) && /body:\s*JSON\.stringify\(\{ acepta: true \}\)/.test(js), 'el checkout envía acepta:true');
ok(!/href="[^"]*\.(?:exe|apk|zip)"/i.test(html), 'la landing no enlaza binarios directamente');

// Créditos obligatorios de las fotos CC.
for (const [autor, licencia] of [
  ['nickgraywfu', 'by-sa/2.0'],
  ['Lectrician2', 'by-sa/4.0'],
  ['USAG-Humphreys', 'by/2.0'],
]) {
  ok(html.includes(autor), `crédito visible: ${autor}`);
  ok(html.includes(licencia), `enlace a la licencia de ${autor}`);
}
ok(/id="creditos"/.test(html), 'bloque de créditos con ancla');
ok(/SIL Open Font License/.test(html), 'crédito de las tipografías');
ok(fs.existsSync(path.join(root, 'landing/fuentes/OFL-Inter.txt')) && fs.existsSync(path.join(root, 'landing/fuentes/OFL-BarlowCondensed.txt')), 'licencias de las fuentes incluidas');

// Assets locales: todos existen y la landing ya no arrastra los PNG pesados de docs/.
const refs = new Set();
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const v = m[1];
  if (/^(#|https?:|mailto:|\/index\.html|\/api\/|\/landing\/$)/.test(v)) continue;
  refs.add(v.split(/[?#]/)[0]);
}
for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
  for (const parte of m[1].split(',')) refs.add(parte.trim().split(/\s+/)[0]);
}
let faltan = [];
for (const r of refs) {
  if (!fs.existsSync(path.join(root, 'landing', r))) faltan.push(r);
}
ok(faltan.length === 0, `todos los assets referidos existen${faltan.length ? ': ' + faltan.join(', ') : ''}`);
ok(!/docs\/captura-[^"]+\.png/.test(html), 'las capturas de características usan versiones WebP optimizadas');
ok(!/<img[^>]+src="[^"]+\.jpe?g"/.test(html), 'las fotos de la landing usan WebP');
ok((html.match(/<figure class="reveal">/g) || []).length === 9, 'hay nueve tarjetas de funcionalidades');
for (const titulo of ['Rutas, pase y motion', 'Muñequeras a medida', 'Catálogo y libreta']) {
  ok(html.includes('<strong>' + titulo + '</strong>'), `tarjeta nueva: ${titulo}`);
}
for (const m of css.matchAll(/url\('([^']+)'\)/g)) {
  const r = m[1];
  if (/^(data:|https?:)/.test(r)) continue;
  ok(fs.existsSync(path.join(root, 'landing', r)), `recurso CSS existe: ${r}`);
}
ok(!/url\(['"]?https?:/.test(css), 'las fuentes y fondos son locales, sin peticiones a terceros');
ok(/@font-face/.test(css) && /Barlow Condensed/.test(css) && /'Inter'/.test(css), 'tipografías autoalojadas declaradas');
ok(/\.nav \.nav-cta/.test(css) && /@media \(max-width: 400px\)/.test(css), 'CTA de cabecera y ajuste para móviles pequeños');
ok(/prefers-reduced-motion/.test(css) && /prefers-reduced-motion/.test(js), 'se respeta el movimiento reducido');
ok(/class="progreso"/.test(html) && /actualizarScrollUI/.test(js), 'barra de progreso y cabecera reactiva al scroll');

// Gracias: estilos y pie nuevos, sin acceso directo a los binarios.
ok(/<a class="logo" href="index\.html"/.test(gracias), 'logo de gracias enlaza a la landing');
ok(/class="footer-top"/.test(gracias) && /class="footer-legal"/.test(gracias), 'pie de gracias actualizado');
ok(!/href="[^"]*dist\//.test(gracias) && /data-descarga="windows"/.test(gracias), 'gracias no expone los binarios por enlace directo');
ok(/emailConfigurado/.test(gracias) && /recuperar\.html/.test(gracias), 'gracias menciona el correo condicionalmente y enlaza la recuperación');
ok(/recuperar el acceso desde la web/.test(html) && /recuperar\.html/.test(html), 'la FAQ explica la recuperación por correo');
ok(/<span data-si-correo hidden>/.test(html), 'el texto de correo de la FAQ está oculto hasta que el servidor lo activa');

// Analítica: sin ID no hay nada; con consentimiento se carga GA desde analitica.js.
const analitica = leer('landing/analitica.js');
const recuperar = leer('landing/recuperar.html');
ok(/id="aviso-cookies"[^>]+role="dialog"[^>]+hidden/.test(html) && /data-cookies="rechazar"/.test(html) && /data-cookies="aceptar"/.test(html), 'aviso de cookies con aceptar y rechazar');
ok(/id="abrir-cookies"[^>]+hidden/.test(html) && /<script src="analitica\.js" defer><\/script>/.test(html), 'preferencias de cookies reabribles y script de analítica externo');
ok(!/googletagmanager\.com|gtag\(/i.test(html) && !/<script[^>]+src="https?:/i.test(html), 'la landing no carga rastreadores de terceros en el HTML');
ok(/googletagmanager\.com\/gtag\/js/.test(analitica) && /preferencia === 'aceptar'/.test(analitica) && /navigator\.globalPrivacyControl/.test(analitica) && /navigator\.doNotTrack/.test(analitica), 'analitica.js solo carga GA tras aceptar y respeta GPC/DNT');
ok(/data-si-correo/.test(analitica) && /emailConfigurado/.test(analitica), 'la FAQ muestra el texto de correo solo si el servidor lo confirma');
ok(/localStorage\.getItem/.test(analitica) && /cargarGtag\(\)/.test(analitica) && /window\.location\.reload\(\)/.test(analitica), 'la decisión se recuerda y se puede retirar');
ok(/id="form-recuperar"/.test(recuperar) && /\/api\/recuperar/.test(recuperar) && /noindex/.test(recuperar), 'página de recuperación con formulario y noindex');
ok(/\.cookies\s*\{/.test(css) && /\.cookies\[hidden\]/.test(css) && /\.footer-cookies/.test(css), 'estilos del aviso y del enlace de cookies');

console.log(`OK: ${n} comprobaciones de la landing (tests/landing.mjs).`);

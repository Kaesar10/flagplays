// Utilidad de comprobación (no se carga en la web).
// Comprueba que todos los recursos locales referidos por la landing (imágenes, fuentes,
// CSS, JS, documentos) existen y muestra los más pesados.
// Uso: node landing/_verificar-imagenes.mjs
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(aqui, 'index.html'), 'utf8');
const css = readFileSync(join(aqui, 'landing.css'), 'utf8');

const refs = new Set();
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const v = m[1];
  if (/^(#|https?:|mailto:|\/index\.html|\/api\/|\/landing\/$)/.test(v)) continue;
  refs.add(v.split(/[?#]/)[0]);
}
for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
  for (const parte of m[1].split(',')) refs.add(parte.trim().split(/\s+/)[0]);
}
for (const m of css.matchAll(/url\('([^']+)'\)/g)) {
  if (!/^(data:|https?:)/.test(m[1])) refs.add(m[1]);
}

const filas = [];
let fallos = 0;
for (const ref of [...refs].sort()) {
  const ruta = normalize(join(aqui, ref));
  const existe = existsSync(ruta);
  if (!existe) fallos++;
  filas.push({ ref, kb: existe ? Math.round(statSync(ruta).size / 1024) : null });
}
filas.sort((a, b) => (b.kb ?? -1) - (a.kb ?? -1));
for (const f of filas) {
  console.log(`${f.kb === null ? 'FALTA' : 'OK   '} ${String(f.kb ?? '').padStart(5)} kB  ${f.ref}`);
}
console.log(fallos === 0 ? `\nTodo OK: ${filas.length} recursos locales existen.` : `\n${fallos} recurso(s) faltan.`);
process.exitCode = fallos ? 1 : 0;

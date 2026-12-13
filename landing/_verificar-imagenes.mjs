// Utilidad de comprobación (no se carga en la web).
// Lee las dimensiones reales de los JPEG de landing/img y comprueba
// que los ficheros referenciados desde el HTML/CSS existen.
// Uso: node landing/_verificar-imagenes.mjs

import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));

function dimensionesJpeg(ruta) {
  const buf = readFileSync(ruta);
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marcador = buf[i + 1];
    const esSof = marcador >= 0xc0 && marcador <= 0xcf
      && marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc;
    if (esSof) {
      const alto = buf.readUInt16BE(i + 5);
      const ancho = buf.readUInt16BE(i + 7);
      return { ancho, alto };
    }
    const longitud = buf.readUInt16BE(i + 2);
    i += 2 + longitud;
  }
  return null;
}

const fotos = ['campo.jpg', 'estadio.jpg', 'flag-football.jpg'];
console.log('--- Fotos en landing/img/ ---');
for (const foto of fotos) {
  const ruta = join(aqui, 'img', foto);
  if (!existsSync(ruta)) { console.log(foto + ': NO EXISTE'); continue; }
  const dim = dimensionesJpeg(ruta);
  const kb = Math.round(statSync(ruta).size / 1024);
  console.log(
    foto.padEnd(20) + kb + ' kB  ' + (dim ? dim.ancho + 'x' + dim.alto : 'cabecera no reconocida')
  );
}

console.log('--- Referencias desde el HTML/CSS ---');
const html = readFileSync(join(aqui, 'index.html'), 'utf8');
const css = readFileSync(join(aqui, 'landing.css'), 'utf8');
const referencias = [...new Set(
  [...(html + css).matchAll(/(?:src="|url\(['"]?)([\w./-]+\.(?:png|jpe?g|svg|webp))/g)].map((m) => m[1])
)];

for (const ref of referencias) {
  if (ref.startsWith('http')) continue;
  const ruta = join(aqui, ref);
  const ok = existsSync(ruta);
  console.log((ok ? 'OK   ' : 'FALTA') + ' ' + ref);
}

console.log('--- Comprobaciones del SVG del campo ---');
console.log(
  'balon dentro de <g transform> externo: ' +
  (html.includes('translate(243 205) rotate(-28)') ? 'sigue el conflicto' : 'revisar a mano')
);
console.log('circulos de defensa: ' + (html.match(/class="defensas"[\s\S]*?<\/g>/)?.[0].match(/<circle/g) || []).length);
console.log('circulos de ataque: ' + (html.match(/class="jugadores"[\s\S]*?<\/g>/)?.[0].match(/<circle/g) || []).length);

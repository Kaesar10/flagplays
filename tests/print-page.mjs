// La página del PDF puede ser la propia muñequera (12 × 7 cm, por ejemplo).
import assert from 'node:assert/strict';
import {
  wristbandLayout,
  renderWristbandSheet,
  pageSizeOf,
  pageCssText,
} from '../src/print.js';
import { createPlay, jugadoresFormacionBase } from '../src/model.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const jugada = (name) =>
  createPlay({ name, players: jugadoresFormacionBase('offense') });

const docex7 = { paper: 'card', size: 'custom', customWcm: 12, customHcm: 7 };

// --- medidas de página -------------------------------------------------------
const size = pageSizeOf(docex7);
ok(size.key === 'card', 'el papel «muñequera» es un tipo de página propio');
ok(size.w === 120 && size.h === 70, `la página mide 120 × 70 mm (${size.w} × ${size.h})`);
ok(size.margin === 0, 'la página-muñequera va sin margen');

const css = pageCssText(docex7);
ok(css.includes('@page { size: 120mm 70mm; margin: 0mm; }'), 'la regla @page pide 120 × 70 mm exactos');
ok(css.includes('height: calc(var(--pr-page-h) - 0.2mm)'), 'la hoja ocupa el alto justo de la página');

const a4 = pageCssText({ paper: 'A4', size: 'custom', customWcm: 12, customHcm: 7 });
ok(a4.includes('@page { size: A4 portrait; margin: 8mm; }'), 'A4 sigue igual');
ok(!pageCssText({ paper: 'A4' }).includes('120mm'), 'A4 no hereda medidas de la muñequera');

const carta = pageCssText({ paper: 'Letter' });
ok(carta.includes('size: Letter portrait; margin: 8mm;'), 'Carta sigue igual');

const preset = pageSizeOf({ paper: 'card', size: '3.5x5' });
ok(Math.round(preset.w) === 89 && Math.round(preset.h) === 127, 'con un tamaño predefinido la página es esa tarjeta');

// --- rejilla -----------------------------------------------------------------
const layout = wristbandLayout(docex7);
ok(layout.paper === 'card', 'la rejilla sabe que la página es la muñequera');
ok(layout.cols === 1 && layout.rows === 1 && layout.cardsPerPage === 1, 'una muñequera por página');
ok(layout.cardW === 120 && layout.cardH === 70, 'la celda es de 120 × 70 mm');
ok(layout.shrunk === false, 'no se encoge: cabe exacta');

const forzada = wristbandLayout({ ...docex7, cols: 3, rows: 2 });
ok(forzada.cols === 1 && forzada.rows === 1, 'en página-muñequera manda una por página');

const a4Layout = wristbandLayout({ paper: 'A4', size: 'custom', customWcm: 12, customHcm: 7 });
ok(a4Layout.cardsPerPage > 1, 'en A4 siguen saliendo varias por hoja');

// --- hoja generada ------------------------------------------------------------
const plays = [jugada('Uno'), jugada('Dos'), jugada('Tres')];
const html = renderWristbandSheet(plays, { ...docex7, cutLines: true, playsPerCard: 1 });
const paginas = (html.match(/<section class="pr-page/g) || []).length;
ok(paginas === 3, `tres jugadas → tres páginas (${paginas})`);
ok(html.includes('pr-page--card'), 'cada página lleva la clase de página-muñequera');
ok(html.includes('--pr-page-w:120mm;--pr-page-h:70mm;--pr-page-pad:0mm'), 'la hoja mide 120 × 70 mm y va a sangre');
ok(!html.includes('pr-crop'), 'sin marcas de corte: la tarjeta es la página');
ok((html.match(/class="pr-wb-card/g) || []).length === 3, 'una tarjeta por página');
ok(!html.includes('pr-page--a4'), 'no se cuela el estilo de A4');

const unaSola = renderWristbandSheet(plays, { ...docex7, playsPerCard: 4 });
ok((unaSola.match(/<section class="pr-page/g) || []).length === 1, 'varias jugadas por celda siguen cabiendo en la misma muñequera');
ok((unaSola.match(/<section class="pr-page/g) || []).length === 1, 'con 4 jugadas por celda y 3 jugadas: una página');

const hojaA4 = renderWristbandSheet(plays, { paper: 'A4', size: 'custom', customWcm: 12, customHcm: 7 });
ok(hojaA4.includes('pr-page--a4'), 'A4 se sigue generando como antes');
ok(hojaA4.includes('--pr-page-w:210mm;--pr-page-h:297mm'), 'A4 mide 210 × 297 mm');
ok(!hojaA4.includes('--pr-page-pad'), 'A4 conserva su margen normal');

console.log(`\nPágina de muñequera: ${n} comprobaciones en verde.`);

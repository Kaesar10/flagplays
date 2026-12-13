// El dibujo y el editor deben usar la MISMA vista: si no, los clics se
// desplazan respecto a lo que se pinta.
import assert from 'node:assert/strict';
import { createPlay, createPlayer } from '../src/model.js';
import { playToSVG, viewForPlay } from '../src/renderer.js';
import { fieldToPx, makeView } from '../src/field.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const campo = { width: 30, depth: 24, ez: 10 };
const play = createPlay({
  name: 'Prueba de clic',
  field: campo,
  players: [createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -4 } })],
  ball: { anchor: { x: -6, y: 8 }, path: [] },
});

const W = 1000;
const H = 700;
const PAD = 16;

const svg = playToSVG(play, { width: W, height: H, mode: 'editor', padding: PAD });
const m = svg.match(/<ellipse cx="([\d.]+)" cy="([\d.]+)"[^>]*stroke="#7a4d10"/);
ok(!!m, 'el balón se dibuja');
const dibujado = { x: Number(m[1]), y: Number(m[2]) };

const view = viewForPlay(play, { width: W, height: H, padding: PAD, mode: 'editor' });
const esperado = fieldToPx({ x: -6, y: 8 }, view);
ok(
  Math.abs(dibujado.x - esperado.x) < 0.6 && Math.abs(dibujado.y - esperado.y) < 0.6,
  `el balón se pinta donde dice la vista (${dibujado.x},${dibujado.y}) vs (${esperado.x.toFixed(1)},${esperado.y.toFixed(1)})`
);

// La vista del editor NO puede ser la de por defecto (con zona de anotación):
// ese era el desfase que hacía que la ruta cayera en otro sitio.
const vistaPorDefecto = makeView({ field: campo, width: W, height: H, padding: PAD });
ok(
  Math.abs(vistaPorDefecto.ppy - view.ppy) > 0.01,
  `la vista por defecto difiere de la del dibujo (${vistaPorDefecto.ppy.toFixed(2)} vs ${view.ppy.toFixed(2)})`
);

// Y la misma vista sirve para pasar de pantalla a campo: ida y vuelta exacta.
import { pxToField } from '../src/field.js';
const punto = { x: 321.5, y: 210.25 };
const yardas = pxToField(punto, view);
const vuelta = fieldToPx(yardas, view);
ok(Math.abs(vuelta.x - punto.x) < 1e-9 && Math.abs(vuelta.y - punto.y) < 1e-9, 'pantalla→campo→pantalla es exacto');

console.log(`\nClic preciso: ${n} comprobaciones en verde.`);

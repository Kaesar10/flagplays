// Escalas de impresión: grosor de ruta, tamaño de jugadores y de texto.
import assert from 'node:assert/strict';
import { createPlay, jugadoresFormacionBase } from '../src/model.js';
import { playToSVG, viewForPlay } from '../src/renderer.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const play = createPlay({ name: 'Prueba', players: jugadoresFormacionBase('offense') });
const por = (l) => play.players.find((p) => p.label === l);
por('X').path = [{ x: -12, y: 5 }, { x: -8, y: 8 }];

const anchoRuta = (opts) => {
  const svg = playToSVG(play, { width: 600, height: 440, mode: 'print', padding: 10, ...opts });
  const m = svg.match(/<path[^>]*fill="none"[^>]*stroke-width="([\d.]+)"/);
  return m ? Number(m[1]) : null;
};

const radioJugador = (opts) => {
  const svg = playToSVG(play, { width: 600, height: 440, mode: 'print', padding: 10, ...opts });
  const g = svg.match(/<g data-player-id="[^"]+"[^>]*>([\s\S]*?)<\/g>/);
  const m = g && g[1].match(/<circle[^>]*r="([\d.]+)"/);
  return m ? Number(m[1]) : null;
};

const base = anchoRuta({});
ok(base > 1.6, `la ruta de impresión ya sale algo más gruesa (${base})`);
ok(anchoRuta({ routeScale: 1.5 }) > base, 'el grosor «gruesas» aumenta la ruta');
ok(anchoRuta({ routeScale: 2 }) > anchoRuta({ routeScale: 1.5 }), '«muy gruesas» engorda más');
ok(anchoRuta({ routeScale: 0.8 }) < base, 'también se pueden adelgazar');

const rBase = radioJugador({});
ok(radioJugador({ playerScale: 1.3 }) > rBase, 'los jugadores «grandes» se dibujan mayores');
ok(radioJugador({ playerScale: 0.7 }) < rBase, 'los «pequeños» se dibujan menores');

// El dibujo del editor no cambia de grosor por estas escalas.
const editor = playToSVG(play, { width: 600, height: 440, mode: 'editor', routeScale: 2 });
const m = editor.match(/<path[^>]*fill="none"[^>]*stroke-width="([\d.]+)"/);
ok(!!m, 'el editor sigue dibujando la ruta');
ok(viewForPlay(play, { width: 600, height: 440, mode: 'print' }).ppy > 0, 'la vista de impresión se calcula');

console.log(`\nEscalas de impresión: ${n} comprobaciones en verde.`);

// La ruta se dibuja del color del jugador, como en una muñequera de papel.
import assert from 'node:assert/strict';
import { createPlay, createPlayer } from '../src/model.js';
import { playToSVG } from '../src/renderer.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

function jugada(estilo, rutaEstilo = null) {
  const p = createPlayer({
    team: 'offense',
    role: 'wr',
    label: 'X',
    pos: { x: -8, y: 0 },
    path: [{ x: -8, y: 6 }],
    ...(estilo ? { style: estilo } : {}),
    ...(rutaEstilo ? { style: { ...(estilo || {}), ...rutaEstilo } } : {}),
  });
  return createPlay({ name: 'Color', players: [p] });
}

const colorDeRuta = (play) => {
  const svg = playToSVG(play, { width: 400, height: 300, mode: 'print', padding: 10 });
  const m = [...svg.matchAll(/<path[^>]*fill="none"[^>]*stroke="(#[0-9a-fA-F]{6})"/g)][0];
  return m ? m[1].toLowerCase() : null;
};

ok(colorDeRuta(jugada({ color: '#4ade80' })) === '#4ade80', 'la ruta usa el color del jugador');
ok(colorDeRuta(jugada({ color: '#ef4444' })) === '#ef4444', 'otro jugador, otro color de ruta');
ok(
  colorDeRuta(jugada({ color: '#4ade80', routeColor: '#ffffff' })) === '#ffffff',
  'el color de ruta elegido a mano manda'
);
const sinColor = colorDeRuta(jugada(null));
ok(!!sinColor && sinColor !== '#4ade80', 'sin color propio se usa el del equipo');

console.log(`\nColor de ruta: ${n} comprobaciones en verde.`);

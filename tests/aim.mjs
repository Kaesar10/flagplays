// El trazo del pase debe terminar donde estará el receptor, no donde empezó.
import assert from 'node:assert/strict';
import { createPlay, createPlayer, passesOf } from '../src/model.js';
import { playToSVGInner, puntoDeRecepcion } from '../src/renderer.js';
import { makeView, fieldToPx } from '../src/field.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const qb = createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -4 } });
const z = createPlayer({ team: 'offense', role: 'wr', label: 'Z', pos: { x: 6, y: 0 } });
// el QB se mueve hacia la derecha y arriba
const play = createPlay({
  name: 'Z al mariscal',
  players: [qb, z],
  ball: {
    targetId: qb.id,
    throwerId: z.id,
    releaseAt: 0.9,
    passes: [{ fromId: z.id, toId: qb.id, releaseAt: 0.9 }],
    aimEnd: true,
  },
});
play.players[0].path = [
  { x: 0, y: -4 },
  { x: 4, y: 2 },
  { x: 12, y: 9 },
];

// 1) con aimEnd, apunta al final de la ruta
const destino = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(Math.abs(destino.x - 12) < 0.001 && Math.abs(destino.y - 9) < 0.001, 'apunta al final de la ruta del receptor');

// 2) sin aimEnd, apunta a donde estará al llegar el balón (ni al inicio ni al final)
play.ball.aimEnd = false;
const calculado = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(!(Math.abs(calculado.x - 0) < 0.001 && Math.abs(calculado.y + 4) < 0.001), 'no apunta a la posición inicial');
ok(calculado.x > 0.5, 'avanza sobre la ruta: ' + calculado.x.toFixed(2));
ok(calculado.x < 12, 'no se va hasta el final: ' + calculado.x.toFixed(2));

// 3) el SVG dibuja la línea hasta ese punto, no hasta el inicio.
// Las distancias se comparan en proporción: el lienzo del renderer usa su
// propio tamaño y padding, pero la escala es uniforme.
const svg = playToSVGInner(play, { width: 800, height: 600, mode: 'editor', showThrowLine: true });
const view = makeView({ field: play.field, width: 800, height: 600 });
const inicialPx = fieldToPx(play.players[0].pos, view);
const objetivoPx = fieldToPx(calculado, view);
const finalPx = fieldToPx(play.players[0].path.at(-1), view);
const zPx = fieldToPx(play.players[1].pos, view);
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const total = d(inicialPx, finalPx);
const lineas = [...svg.matchAll(/<line data-ball="1" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)];
ok(lineas.length >= 1, 'hay una línea de pase');
const ultima = lineas[lineas.length - 1];
const fin = { x: Number(ultima[3]), y: Number(ultima[4]) };
const salida = { x: Number(ultima[1]), y: Number(ultima[2]) };
ok(d(fin, objetivoPx) < total * 0.34, 'el final del trazo está donde el receptor');
ok(d(fin, inicialPx) > d(fin, objetivoPx), 'y más lejos de donde empezó');

// 4) la salida es desde Z, no desde el QB
ok(d(salida, zPx) < total * 0.34, 'el trazo sale del jugador que lanza (Z)');

console.log(`\nPase al receptor: ${n} comprobaciones en verde.`);

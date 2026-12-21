// El trazo del pase debe terminar donde estará el receptor, no donde empezó.
import assert from 'node:assert/strict';
import { createPlay, createPlayer, passesOf } from '../src/model.js';
import { playToSVGInner, puntoDeRecepcion, puntoDeSalida } from '../src/renderer.js';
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

// 1) con passAt = 1, apunta al final de la ruta
play.ball.passAt = 1;
const destino = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(Math.abs(destino.x - 12) < 0.001 && Math.abs(destino.y - 9) < 0.001, 'con passAt=1 apunta al final de la ruta del receptor');

// 2) en automático (passAt = null), apunta a donde estará al llegar el balón
play.ball.passAt = null;
const calculado = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(!(Math.abs(calculado.x - 0) < 0.001 && Math.abs(calculado.y + 4) < 0.001), 'no apunta a la posición inicial');
ok(calculado.x > 0.5, 'avanza sobre la ruta: ' + calculado.x.toFixed(2));
ok(calculado.x < 12, 'no se va hasta el final: ' + calculado.x.toFixed(2));

// 2b) passAt = 0: al inicio de su ruta (pase rápido, mucho antes que en automático)
play.ball.passAt = 0;
const alInicio = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(alInicio.y < calculado.y - 0.8 && alInicio.y > -4.2, 'con passAt=0 recibe al inicio de su ruta: y=' + alInicio.y.toFixed(2));
// y con passAt = 0.5: a mitad de la ruta
play.ball.passAt = 0.5;
const aMitad = puntoDeRecepcion(play, passesOf(play)[0], play.players[1], play.players[0], 5);
ok(aMitad.y > alInicio.y && aMitad.y < destino.y, 'con passAt=0.5 recibe a mitad de la ruta');
play.ball.passAt = null;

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

// 5) se puede elegir desde qué punto de su ruta lanza
const zeta = play.players[1];
zeta.path = [
  { x: 8, y: 2 },
  { x: 10, y: 6 },
];
const leg = passesOf(play)[0];
// por defecto: posición según el tiempo de lanzamiento
const porTiempo = puntoDeSalida(play, leg, zeta, 5);
ok(porTiempo && Number.isFinite(porTiempo.x), 'por defecto sale de la posición según el tiempo');
// punto 2 de su ruta
const desdePunto = puntoDeSalida(play, { ...leg, fromPoint: { x: 10, y: 6 }, fromIndex: 1 }, zeta, 5);
ok(desdePunto.x === 10 && desdePunto.y === 6, 'sale del punto de la ruta elegido');
// inicio de la ruta
const desdeInicio = puntoDeSalida(play, { ...leg, fromPoint: zeta.pos, fromIndex: -1 }, zeta, 5);
ok(desdeInicio.x === zeta.pos.x && desdeInicio.y === zeta.pos.y, 'sale del inicio de la ruta');
// el SVG usa ese punto
const svg2 = playToSVGInner(
  { ...play, ball: { ...play.ball, passes: [{ ...leg, fromPoint: { x: 10, y: 6 }, fromIndex: 1 }] } },
  { width: 800, height: 600, mode: 'editor', showThrowLine: true }
);
const l2 = [...svg2.matchAll(/<line data-ball="1" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)"/g)];
ok(l2.length >= 1, 'hay línea con salida elegida');
const puntoPx = fieldToPx({ x: 10, y: 6 }, view);
const salidaSvg = { x: Number(l2.at(-1)[1]), y: Number(l2.at(-1)[2]) };
const dd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
ok(dd(salidaSvg, puntoPx) < dd(salidaSvg, fieldToPx(zeta.pos, view)), 'la línea del SVG arranca en el punto elegido');

// 6) passesOf no debe perder la salida elegida
const conSalida = createPlay({
  name: 'Salida de prueba',
  players: [createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -4 } }),
            createPlayer({ team: 'offense', role: 'wr', label: 'Z', pos: { x: 6, y: 0 } })],
  ball: {
    passes: [{ fromId: 'zzz', toId: 'yyy', releaseAt: 0.9, fromPoint: { x: 3, y: 1 }, fromIndex: 2 }],
  },
});
const legSalida = passesOf(conSalida)[0];
ok(legSalida.fromPoint && legSalida.fromPoint.x === 3 && legSalida.fromPoint.y === 1, 'passesOf conserva el punto de salida');
ok(legSalida.fromIndex === 2, 'passesOf conserva el índice del punto');

// 7) con un balón suelto también se dibuja la línea del pase
const conBalon = {
  ...play,
  ball: {
    ...play.ball,
    anchor: { x: -2, y: 3 },
    path: [{ x: -2, y: 3 }, { x: 0, y: 6 }],
  },
};
const svgConBalon = playToSVGInner(conBalon, { width: 800, height: 600, mode: 'editor', showThrowLine: true });
ok(/data-ball-path="1"/.test(svgConBalon), 'dibuja el recorrido del balón suelto');
ok(/<line data-ball="1"/.test(svgConBalon), 'y también la línea del pase');

// 8) con passAt = 0 el trazo del pase (SVG) termina al inicio de la ruta, y sale antes
const playInicio = { ...play, ball: { ...play.ball, passAt: 0, aimEnd: true } };
const svgInicio = playToSVGInner(playInicio, { width: 800, height: 600, mode: 'editor', showThrowLine: true });
const li = [...svgInicio.matchAll(/<line data-ball="1" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)];
ok(li.length >= 1, 'con passAt=0 hay línea de pase');
if (li.length) {
  const finI = { x: Number(li.at(-1)[3]), y: Number(li.at(-1)[4]) };
  ok(dd(finI, fieldToPx(alInicio, view)) < total * 0.34, 'el trazo con passAt=0 acaba donde recibe al inicio');
}
const salidaInicio = puntoDeSalida(playInicio, { ...passesOf(playInicio)[0], fromPoint: undefined, fromIndex: undefined }, zeta, 5);
const salidaAuto = puntoDeSalida({ ...play, ball: { ...play.ball, passAt: null } }, { ...passesOf(play)[0], fromPoint: undefined, fromIndex: undefined }, zeta, 5);
ok(salidaInicio && Number.isFinite(salidaInicio.x), 'puntoDeSalida funciona con passAt');
ok(Math.hypot(salidaInicio.x - salidaAuto.x, salidaInicio.y - salidaAuto.y) > 0.01, 'con passAt=0 el lanzamiento sale antes que en automático');

console.log(`\nPase al receptor: ${n} comprobaciones en verde.`);

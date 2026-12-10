// Pruebas de los pases encadenados: cualquier jugador puede lanzar.
import assert from 'node:assert/strict';
import { createPlay, createPlayer, passesOf, throwerOf, normalizePlay } from '../src/model.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

function jugada(pases, extra = {}) {
  const qb = createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -4 } });
  const x = createPlayer({ team: 'offense', role: 'wr', label: 'X', pos: { x: 8, y: 0 } });
  const y = createPlayer({ team: 'offense', role: 'wr', label: 'Y', pos: { x: -8, y: 0 } });
  return createPlay({
    name: 'Prueba',
    players: [qb, x, y],
    ball: pases,
    ...extra,
  });
}

// 1) pase sencillo de toda la vida
const sencilla = jugada({ targetId: null });
const xId = sencilla.players.find((p) => p.label === 'X').id;
const qbId = sencilla.players.find((p) => p.role === 'qb').id;
sencilla.ball = { targetId: xId, throwerId: null, releaseAt: 1.2, passes: [] };
ok(passesOf(sencilla).length === 1, 'un pase sencillo genera un lanzamiento');
ok(passesOf(sencilla)[0].fromId === qbId, 'si no se elige lanzador, lanza el QB');
ok(passesOf(sencilla)[0].toId === xId, 'el receptor es el elegido');

// 2) cualquier jugador puede lanzar
const yId = sencilla.players.find((p) => p.label === 'Y').id;
const conLanzador = { ...sencilla, ball: { targetId: xId, throwerId: yId, releaseAt: 0.9, passes: [] } };
ok(throwerOf(conLanzador).id === yId, 'el lanzador puede ser cualquiera (pase del receptor)');

// 3) doble pase: QB -> X -> Y
const doble = {
  ...sencilla,
  ball: {
    targetId: xId,
    throwerId: qbId,
    releaseAt: 0.9,
    passes: [
      { fromId: qbId, toId: xId, releaseAt: 0.9 },
      { fromId: xId, toId: yId, releaseAt: 2.1 },
    ],
  },
};
const tramos = passesOf(doble);
ok(tramos.length === 2, 'el doble pase tiene dos tramos');
ok(tramos[0].fromId === qbId && tramos[0].toId === xId, 'primer tramo: QB a X');
ok(tramos[1].fromId === xId && tramos[1].toId === yId, 'segundo tramo: X a Y');
ok(tramos[1].releaseAt > tramos[0].releaseAt, 'el segundo pase sale más tarde');

// 4) un jugador sin balón no es lanzador
const sinPase = jugada({ targetId: null });
ok(passesOf(sinPase).length === 0, 'sin pase no hay lanzamientos');
ok(throwerOf(sinPase).role === 'qb', 'sin pase, el lanzador por defecto es el QB');

// 5) ida y vuelta por el normalizador (se guarda y se carga igual)
const cargada = normalizePlay(JSON.parse(JSON.stringify(doble)));
ok(cargada.ball.passes.length === 2, 'los tramos sobreviven a guardar y cargar');
ok(passesOf(cargada)[1].fromId === xId, 'el segundo tramo conserva su lanzador');

// 6) límite de seguridad: no se guardan más de cuatro tramos
const muchos = normalizePlay({
  ...JSON.parse(JSON.stringify(doble)),
  ball: {
    ...doble.ball,
    passes: new Array(9).fill(0).map((_, i) => ({ fromId: qbId, toId: i % 2 ? xId : yId })),
  },
});
ok(muchos.ball.passes.length <= 4, 'no se guardan más de cuatro tramos');

console.log(`\nPases: ${n} comprobaciones en verde.`);

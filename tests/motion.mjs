// Motion antes del snap + ruta después, en el mismo jugador.
import assert from 'node:assert/strict';
import { createPlay, createPlayer, startPos } from '../src/model.js';
import { playToSVGInner, pointAt, playerAtTime } from '../src/renderer.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const z = createPlayer({ team: 'offense', role: 'wr', label: 'Z', pos: { x: 8, y: 0 } });
const play = createPlay({ name: 'Motion y ruta', players: [z] });

// 1) sin motion, el jugador arranca donde está colocado
ok(startPos(play.players[0]).x === 8, 'sin motion arranca en su posición');

// 2) con motion, el motion se dibuja desde su posición y la ruta empieza al final
play.players[0].motion = [
  { x: 6, y: -1 },
  { x: 2, y: -1 },
];
play.players[0].path = [
  { x: 2, y: 4 },
  { x: 2, y: 10 },
];
const p = play.players[0];
const salida = startPos(p);
ok(salida.x === 2 && salida.y === -1, 'la ruta arranca donde acaba el motion');
ok(pointAt(p, 0).x === 2 && pointAt(p, 0).y === -1, 'al inicio de la ruta está en el final del motion');
ok(playerAtTime(p, 0, 3).y === -1, 'en t=0 está en el final del motion, no en la formación');
const fin = pointAt(p, 1);
ok(Math.abs(fin.y - 10) < 0.001, 'al final de la ruta llega al último punto');

// 3) el dibujo trae los dos trazos
const svg = playToSVGInner(play, { width: 800, height: 600, mode: 'editor' });
const trazos = [...svg.matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1]);
ok(trazos.length >= 2, `se dibujan dos trazos (motion y ruta): ${trazos.length}`);
ok(/stroke-dasharray="7 5"/.test(svg), 'el motion va discontinuo');
ok(svg.includes('data-route-player="' + p.id + '"'), 'la ruta se puede seleccionar en el editor');

// 4) la duración sale SOLO de la ruta: el motion es previo al snap (no alarga
//    el reloj de la jugada; en 3D se anima en la previa de 0,8 s).
const { computePlayDuration } = await import('../src/renderer.js');
const corta = createPlayer({ team: 'offense', role: 'wr', label: 'Y', pos: { x: -6, y: 0 } });
corta.motion = [{ x: 14, y: 0 }]; // motion larguísimo
corta.path = [{ x: 14, y: 1 }]; // ruta corta (1 yd desde el final del motion)
const conMotionLargo = createPlay({ name: 'Motion largo', players: [corta] });
const sinMotion = createPlay({
  name: 'Sin motion',
  players: [createPlayer({ ...corta, motion: null, path: [{ x: -6, y: 1 }] })],
});
ok(
  computePlayDuration(conMotionLargo) === computePlayDuration(sinMotion),
  'el motion no alarga el reloj: sólo cuenta la ruta'
);
ok(Math.abs(computePlayDuration(conMotionLargo) - 1.5) < 1e-9, 'ruta de 1 yd => duración mínima 1,5 s');
// 5) misma duración que la simulación (antes 3D y 2D no coincidían)
const { playDuration } = await import('../src/sim.js');
ok(Math.abs(computePlayDuration(play) - playDuration(play)) < 1e-9, 'diagrama y simulación usan la misma duración');
// 6) la ruta suave (smooth) se sigue como curva, no como recta
const sg = await import('../src/route-geom.js');
const curvo = createPlayer({ team: 'offense', role: 'wr', label: 'R', pos: { x: 0, y: 0 } });
curvo.path = [{ x: 8, y: 0, curve: 'line' }, { x: 8, y: 6, curve: 'smooth' }, { x: 8, y: 12, curve: 'line' }];
const medio = sg.routePointAtFraction(curvo, 0.5);
const gCurvo = sg.routeGeometry(curvo);
ok(gCurvo.total > 20 && gCurvo.total < 20.8, 'la curva suave mide lo suyo (recta 20 yd, curva ~20,2)');
ok(Math.abs(medio.x - 8) > 0.2, 'a mitad de ruta el punto va por la curva suave, no por la esquina recta');
ok(sg.routePointAtFraction(curvo, 0).x === 0 && sg.routePointAtFraction(curvo, 1).y === 12, 'inicio y final de la ruta se conservan');

console.log(`\nMotion + ruta: ${n} comprobaciones en verde.`);

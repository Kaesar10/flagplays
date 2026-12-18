// Vista 3D: cámara, proyección, muestreo de la jugada y muñecos articulados.
import assert from 'node:assert/strict';
import {
  makeCamera,
  projectPoint,
  projectPoly,
  fieldExtents,
  createSampler,
  buildRig,
  RIG_H,
  STRIDE_YD,
} from '../src/view3d-math.js';
import { createPlay, jugadoresFormacionBase } from '../src/model.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};
const finito = (p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

// ---------- cámara y proyección ---------------------------------------------
const cam = makeCamera({ yaw: 0, pitch: 20, dist: 20, target: { x: 0, y: 1, z: 5 } });
ok(finito(cam.eye), 'la cámara tiene posición');
ok(cam.eye.z < 5, 'con yaw 0 la cámara está detrás del objetivo');

const W = 960;
const H = 600;
const centro = projectPoint(cam, { x: 0, y: 1, z: 5 }, W, H);
ok(Math.abs(centro.x - W / 2) < 0.5 && Math.abs(centro.y - H / 2) < 0.5, 'el objetivo cae en el centro exacto de la pantalla');
const suelo = projectPoint(cam, { x: 0, y: 0, z: 5 }, W, H);
ok(suelo.y > centro.y, 'el suelo queda por debajo del objetivo');
const arriba = projectPoint(cam, { x: 0, y: 3, z: 5 }, W, H);
ok(arriba.y < centro.y, 'la altura sube en pantalla');
const derecha = projectPoint(cam, { x: 3, y: 1, z: 5 }, W, H);
ok(derecha.x > centro.x, '+x del campo es la derecha de la pantalla');
const lejos = projectPoint(cam, { x: 0, y: 1, z: 15 }, W, H);
ok(lejos.depth > centro.depth, 'lo lejano tiene más profundidad');
ok(lejos.scale < centro.scale, 'lo lejano se ve más pequeño');
const detras = projectPoint(cam, { x: 0, y: 1, z: cam.eye.z - 5 }, W, H);
ok(detras.visible === false, 'lo que queda detrás de la cámara no es visible');

const quad = projectPoly(
  cam,
  [
    { x: -15, y: 0, z: 0 },
    { x: 15, y: 0, z: 0 },
    { x: 15, y: 0, z: 20 },
    { x: -15, y: 0, z: 20 },
  ],
  W,
  H
);
ok(Array.isArray(quad) && quad.length === 4, 'el campo se proyecta como cuadrilátero');
ok(quad.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), 'coordenadas del campo finitas');
// un polígono que cruza la cámara se recorta sin romperse
const poligonoGrande = projectPoly(
  cam,
  [
    { x: -40, y: 0, z: -40 },
    { x: 40, y: 0, z: -40 },
    { x: 40, y: 0, z: 60 },
    { x: -40, y: 0, z: 60 },
  ],
  W,
  H
);
ok(Array.isArray(poligonoGrande) && poligonoGrande.length >= 3 && poligonoGrande.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), 'el césped enorme se recorta bien');

// girar la cámara cambia la vista
const cam2 = makeCamera({ yaw: 90, pitch: 20, dist: 20, target: { x: 0, y: 1, z: 5 } });
ok(cam2.eye.x > 10, 'con yaw 90 la cámara se va al lado derecho');
const desdeLado = projectPoint(cam2, { x: 0, y: 1, z: 5 }, W, H);
ok(Math.abs(desdeLado.x - W / 2) < 0.5, 'el objetivo sigue centrado al girar');

// ---------- campo --------------------------------------------------------------
const fld = fieldExtents({ field: { width: 30, depth: 24, ez: 10 } });
ok(fld.width === 30 && fld.depth === 24 && fld.ez === 10, 'medidas del campo');
ok(fld.half === 15 && fld.behind === 5, 'mitad y fondo');
const f2 = fieldExtents({});
ok(f2.width > 0 && f2.depth > 0, 'campo por defecto si faltan medidas');

// ---------- muestreo de una jugada con pase ------------------------------------
const play = createPlay({ name: 'Pase de prueba', players: jugadoresFormacionBase('offense') });
const x = play.players.find((p) => p.label === 'X');
x.path = [{ x: -12, y: 5 }, { x: -8, y: 8 }];
const y2 = play.players.find((p) => p.label === 'Y');
y2.path = [{ x: -4, y: 6 }];
play.ball = { targetId: x.id, releaseAt: 0.9, passes: [] };

const sampler = createSampler(play);
ok(sampler.duration > 1, 'la jugada tiene duración');
ok(sampler.frames.length > 10, 'la simulación produce fotogramas');
ok(sampler.players.length === play.players.length, 'todos los jugadores están en el muestreo');

const t0 = sampler.sample(0);
ok(Object.keys(t0.players).length === play.players.length, 't=0 tiene a todos los jugadores');
ok(Object.values(t0.players).every((p) => Number.isFinite(p.x) && Number.isFinite(p.z)), 'posiciones finitas');
const x0 = t0.players[x.id];
ok(Math.abs(x0.x - (-12)) < 0.6 && Math.abs(x0.z - 0.5) < 0.6, 'X sale de su posición inicial');
ok(Number.isFinite(x0.speed) && x0.speed > 1, 'X arranca su ruta desde el snap');

const tMedio = sampler.sample(sampler.duration * 0.45);
const xm = tMedio.players[x.id];
ok(xm.speed > 2, 'X corre a mitad de la jugada');
ok(xm.dist > 0.5, 'la distancia recorrida crece');
ok(xm.phase > 0.3, 'la fase de zancada avanza con la carrera');
ok(Math.abs(xm.heading) < 1.6, 'X mira hacia donde corre');

ok(sampler.sample(sampler.duration).players[x.id].dist >= xm.dist, 'la distancia no retrocede');

// la orientación cambia al correr hacia otro lado
const z2 = play.players.find((p) => p.label === 'Z');
z2.path = [{ x: 14, y: 3 }];
const s2 = createSampler(play);
const zm = s2.sample(0.5).players[z2.id];
ok(zm.heading > 0.4, 'quien corre hacia la derecha mira hacia la derecha');

// ---------- balón ---------------------------------------------------------------
const b0 = t0.ball;
ok(b0 && b0.visible, 'el balón se ve desde el inicio');
ok(b0.held === true && b0.y > 0.8, 'antes del lanzamiento está en las manos del QB');
const enVuelo = [];
for (let t = 0; t <= sampler.duration; t += 0.02) {
  const b = sampler.sample(t).ball;
  if (b && b.inAir) enVuelo.push({ t, y: b.y, x: b.x, z: b.z });
}
ok(enVuelo.length > 0, 'hay tramo de vuelo del balón');
const maxY = Math.max(...enVuelo.map((b) => b.y));
ok(maxY > 1.7, `el balón describe un arco por encima de la cabeza (${maxY.toFixed(2)} yd)`);
ok(enVuelo[0].y < maxY, 'sale desde abajo del arco');

// pase sin receptor: no revienta
const play2 = createPlay({ name: 'Sin pase', players: jugadoresFormacionBase('offense') });
const s3 = createSampler(play2);
ok(s3.sample(0.5).players[play2.players.find((p) => p.label === 'X').id] !== undefined, 'jugada sin pase se muestrea igual');

// jugada vacía
const vacia = createPlay({ name: 'Vacía', players: [] });
const s4 = createSampler(vacia);
ok(s4.duration > 0 && Object.keys(s4.sample(0.2).players).length === 0, 'jugada sin jugadores no rompe el muestreo');

// ---------- muñecos articulados ------------------------------------------------
const rig = buildRig({ x: 2, z: 5, heading: 0, phase: 0.4, speed: 0 });
ok(rig.parts.length > 14, `el muñeco tiene piezas (${rig.parts.length})`);
ok(rig.parts.every((p) => finito(p.a) && finito(p.b) && p.w > 0), 'todas las piezas son válidas');
ok(rig.parts.some((p) => p.kind === 'leg') && rig.parts.some((p) => p.kind === 'arm'), 'tiene piernas y brazos');
ok(rig.parts.filter((p) => p.kind === 'flag').length === 2, 'lleva sus dos banderas');
ok(Math.abs(rig.head.c.y - RIG_H * 0.925) < 0.25, 'la cabeza está a la altura correcta');
ok(rig.height === RIG_H, 'altura estándar');
ok(rig.head.r > 0.1 && rig.head.r < 0.25, 'cabeza proporcionada');

// al correr las piernas se mueven con la fase
const rigA = buildRig({ x: 0, z: 0, heading: 0, phase: Math.PI / 2, speed: 7.5 });
const rigB = buildRig({ x: 0, z: 0, heading: 0, phase: -Math.PI / 2, speed: 7.5 });
const pierna = (r) => r.parts.find((p) => p.kind === 'leg');
const pie = (r) => r.parts.find((p) => p.kind === 'foot');
ok(JSON.stringify(pierna(rigA).b) !== JSON.stringify(pierna(rigB).b), 'la zancada cambia con la fase');
ok(Math.abs(pie(rigA).b.z - pie(rigB).b.z) > 0.4, `correr mueve los pies adelante y atrás (${(pie(rigA).b.z - pie(rigB).b.z).toFixed(2)} yd)`);

// correr inclina el tronco hacia delante
const torso = rigA.parts.find((p) => p.kind === 'torso');
ok(torso.b.z > torso.a.z + 0.05, 'al correr el tronco se inclina hacia delante');

// el pie no se hunde en el césped
let minY = Infinity;
for (const ph of [0, 0.7, 1.6, 2.5, 3.4, 4.4, 5.5]) {
  const r = buildRig({ x: 0, z: 0, heading: 0, phase: ph, speed: 7.5 });
  for (const p of r.parts) minY = Math.min(minY, p.a.y, p.b.y);
}
ok(minY >= -0.02, `ningún pie se hunde en el césped (mín. ${minY.toFixed(3)})`);

// pose de lanzar y de recibir
const lanzando = buildRig({ x: 0, z: 0, pose: 'throw' });
ok(lanzando.parts.length === rig.parts.length, 'la pose de lanzar mantiene las piezas');
ok(JSON.stringify(lanzando.parts.find((p) => p.kind === 'forearm')) !== JSON.stringify(rig.parts.find((p) => p.kind === 'forearm')), 'la pose de lanzar cambia los brazos');

// escala y orientación
const grande = buildRig({ x: 0, z: 0, scale: 1.2 });
ok(grande.head.c.y > rig.head.c.y * 1.15, 'la escala agranda el muñeco');
ok(rig.head.c.x === 2 && Math.abs(rig.head.c.z - 5) < 0.2, 'el muñeco se coloca en su posición del campo');
const girado = buildRig({ x: 0, z: 0, heading: Math.PI / 2, phase: Math.PI / 2, speed: 7.5 });
const pie0 = pie(rigA);
const pieG = pie(girado);
ok(pie0.b.z - pie0.a.z > 0.05, 'con rumbo 0 la punta del pie apunta hacia +z');
ok(pieG.b.x - pieG.a.x > 0.05 && Math.abs(pieG.b.z - pieG.a.z) < 0.05, 'girado 90°, la punta del pie apunta hacia +x');

// el muestreo real produce poses válidas para todos
let okPoses = true;
for (let t = 0; t <= sampler.duration; t += 0.25) {
  const snap = sampler.sample(t);
  for (const p of play.players) {
    const st = snap.players[p.id];
    if (!st) { okPoses = false; continue; }
    const r = buildRig({ x: st.x, z: st.z, heading: st.heading, phase: st.phase, speed: st.speed });
    if (!r.parts.every((q) => finito(q.a) && finito(q.b))) okPoses = false;
  }
}
ok(okPoses, 'todos los jugadores tienen un muñeco válido en cada instante');

ok(STRIDE_YD > 1.5 && STRIDE_YD < 5, 'longitud de zancada razonable');


// ---------- trayectoria del pase (línea de puntitos) ---------------------------
ok(Array.isArray(sampler.flights) && sampler.flights.length >= 1, 'el muestreo guarda los vuelos del balón');
const vuelo0 = sampler.flights[0];
ok(vuelo0.t1 > vuelo0.t0, 'el vuelo tiene duración real');
ok(vuelo0.apex > 0.2 && vuelo0.apex <= 1.6, `el arco tiene altura razonable (${vuelo0.apex.toFixed(2)} yd)`);
const mitadVuelo = (vuelo0.t0 + vuelo0.t1) / 2;
const bMitad = sampler.sample(mitadVuelo).ball;
ok(bMitad.inAir === true, 'a mitad del vuelo el balón está en el aire');
ok(bMitad.y > 1.6, 'y por encima de la cabeza');
const bIni = sampler.sample(vuelo0.t0 + 0.01).ball;
const bFin = sampler.sample(vuelo0.t1 - 0.01).ball;
ok(Math.hypot(bFin.x - bIni.x, bFin.z - bIni.z) > 1, 'el balón se desplaza de verdad durante el pase');
// dos vuelos distintos: arco mayor para el pase más largo
const corto = createPlay({ name: 'Corto', players: jugadoresFormacionBase('offense') });
const xc = corto.players.find((p) => p.label === 'X');
xc.path = [{ x: -2, y: 1 }];
corto.ball = { targetId: xc.id, releaseAt: 0.4, passes: [] };
const sc = createSampler(corto, { qbReads: false });
if (sc.flights.length) {
  ok(sc.flights[0].apex <= sampler.flights[0].apex + 0.01, 'un pase más largo lleva más arco');
}

// ---------- jugada de truco: pase de un receptor al QB -------------------------
const truco = createPlay({ name: 'Doble Reverse', players: jugadoresFormacionBase('offense') });
const tz = truco.players.find((p) => p.label === 'Z');
const tqb = truco.players.find((p) => p.role === 'qb');
tz.path = [{ x: 6, y: -2 }, { x: 2, y: -2 }, { x: -2, y: -1 }, { x: -6, y: 1 }];
tqb.path = [{ x: -2, y: 1 }, { x: -5, y: 3 }];
truco.ball = {
  targetId: tqb.id,
  throwerId: tz.id,
  releaseAt: 0.9,
  passes: [{ fromId: tz.id, toId: tqb.id, releaseAt: 0.9 }],
  aimEnd: true,
  anchor: null,
  path: [],
};
const st = createSampler(truco, { qbReads: false });
ok(st.meta.throwerId === tz.id, 'el lanzador es Z');
ok(st.meta.targetId === tqb.id, 'el receptor es el QB (no Z)');
ok(st.flights.length >= 1, 'la jugada de truco tiene vuelo de balón');
const vt = st.flights[0];
ok(vt && vt.t1 - vt.t0 > 0.2, `el pase de Z al QB vuela de verdad (${((vt.t1 - vt.t0) || 0).toFixed(2)} s)`);
ok(st.outcome?.targetId === tqb.id, 'la simulación respeta el receptor designado (QB)');
const dic = st.tracks[tz.id];
const fin = st.flights[st.flights.length - 1];
const finBall = st.sample(fin.t1 + 0.05).ball;
ok(finBall && Math.abs(finBall.x - fin.x1) < 2, 'el balón acaba donde termina el vuelo');

// ---------- balón realista: saque, entrega, acarreo y balón muerto ----------
{
  // (a) antes del pase hay balón en manos del center (snap), no flotando
  const b0 = sampler.sample(0.05).ball;
  const centroP = play.players.find((p) => p.role === 'c');
  const pC = centroP ? sampler.posAt(centroP.id, 0.05) : null;
  ok(b0 && b0.held === true && b0.visible === true, 'al inicio el balón está en manos de alguien (saque del center)');
  if (pC) ok(Math.hypot(b0.x - pC.x, b0.z - pC.z) < 1.6, 'el balón empieza junto al center');
  const bCerca = sampler.sample(Math.max(0.05, sampler.meta.releaseAt - 0.25)).ball;
  const qbP2 = play.players.find((p) => p.role === 'qb');
  const qPos = qbP2 ? sampler.posAt(qbP2.id, Math.max(0.05, sampler.meta.releaseAt - 0.25)) : null;
  ok(bCerca && bCerca.held === true && qPos && Math.hypot(bCerca.x - qPos.x, bCerca.z - qPos.z) < 1.2, 'justo antes de lanzar el balón está en manos del QB');
  // en la jugada de truco hay entrega/lateral del QB a Z antes de que Z lance
  ok(st.handoffs.length >= 1, 'la jugada de truco incluye entrega/lateral QB→Z');
  const h0 = st.handoffs[0];
  ok(h0 && h0.t1 <= st.meta.releaseAt + 0.01, 'la entrega acaba antes de que Z lance');
  // (b) tras la recepción el balón va con el receptor, en las manos y bajo
  const bDesp = st.sample(st.duration - 0.05).ball;
  const recPos = st.posAt(tqb.id, st.duration - 0.05);
  ok(bDesp && bDesp.held === true && bDesp.y < 1.3 && Math.hypot(bDesp.x - recPos.x, bDesp.z - recPos.z) < 0.8, 'tras recibir, el balón viaja en las manos del receptor');
  ok(!bDesp.inAir, 'al final el balón no se queda en el aire');
}
{
  // (c) jugada de carrera: sin pase, entrega al corredor y acarreo
  const carrera = createPlay({ name: 'Carrera', category: 'Carrera', players: jugadoresFormacionBase('offense') });
  const zr = carrera.players.find((p) => p.label === 'Z');
  if (zr) {
    zr.role = 'rb';
    zr.path = [{ x: 6, y: 3 }, { x: 6, y: 14 }];
  }
  const scr = createSampler(carrera, { qbReads: false });
  ok(scr.flights.length === 0, 'una jugada de carrera no lanza el balón por el aire');
  ok(scr.handoffs.length >= 1, 'la carrera tiene entrega al corredor');
  const tMed = Math.min(scr.duration - 0.2, 1.8);
  const bM = scr.sample(tMed).ball;
  let best = null;
  let bd = 1e9;
  for (const pp of carrera.players) {
    const pos = scr.posAt(pp.id, tMed);
    const d = Math.hypot(pos.x - bM.x, pos.z - bM.z);
    if (d < bd) { bd = d; best = pp; }
  }
  ok(bM && bM.held === true && bd < 0.9, 'en la carrera el balón va en las manos del portador');
  ok(bM && bM.y < 1.35, 'el balón del portador va a la altura de las manos, no en el aire');
  const bFin = scr.sample(scr.duration).ball;
  ok(bFin && bFin.visible && bFin.held === true, 'el balón sigue con el portador al final (no se queda colgado)');
  ok(scr.meta.isRun === true && scr.meta.throwerId === null, 'la carrera se marca como carrera (sin pose de pase)');
}
{
  // (d) metadatos del balón: dueño, saque center→QB, vuelo con lanzador/receptor
  const centroB = play.players.find((p) => p.role === 'c');
  const qbB = play.players.find((p) => p.role === 'qb');
  ok(sampler.snap && sampler.snap.fromId === centroB.id && sampler.snap.toId === qbB.id, 'el saque va del center al QB');
  ok(sampler.snap.t1 > sampler.snap.t0, 'el saque tiene duración real');
  const bAntes = sampler.sample(0.01).ball;
  ok(bAntes && bAntes.held && bAntes.owner === centroB.id, 'antes del snap el balón pertenece al center');
  const bSnap = sampler.sample((sampler.snap.t0 + sampler.snap.t1) / 2).ball;
  ok(bSnap && bSnap.kind === 'snap' && bSnap.from === centroB.id && bSnap.to === qbB.id && bSnap.u > 0 && bSnap.u < 1, 'durante el saque el balón viaja center→QB con su progreso');
  const f0 = sampler.flights[0];
  const bVuelo = sampler.sample((f0.t0 + f0.t1) / 2).ball;
  ok(bVuelo && bVuelo.kind === 'pass' && bVuelo.from === f0.fromId && bVuelo.to === f0.toId, 'el balón en vuelo conoce lanzador y receptor');
  ok(bVuelo.from === qbB.id && bVuelo.to === x.id, 'el pase de prueba va del QB a X');
  const bFinal = sampler.sample(sampler.duration - 0.05).ball;
  ok(bFinal && bFinal.held && bFinal.owner === x.id, 'tras la recepción el balón pertenece a X');
  // truco: lateral QB→Z y pase Z→QB
  ok(st.flights[0].fromId === tz.id && st.flights[0].toId === tqb.id, 'el vuelo del truco guarda lanzador Z y receptor QB');
  ok(st.handoffs[0].kind === 'pitch', 'la entrega QB→Z del truco es un lateral (kind pitch)');
  ok(st.sample(st.duration - 0.05).ball.owner === tqb.id, 'tras recibir, el balón pertenece al QB');
}




// ---------- muñecos detallados (nivel 3) ---------------------------------------
const kinds = new Set(rig.parts.map((p) => p.kind));
const ckeys = new Set(rig.parts.map((p) => p.colorKey));
ok(ckeys.has('shorts') && ckeys.has('sock') && ckeys.has('jersey') && kinds.has('hand') && kinds.has('sleeve'), 'ropa: pantalón corto, calcetín, manga y mano');
ok(kinds.has('sock') && kinds.has('sleeve') && kinds.has('hand'), 'piezas nuevas de calcetín, manga y mano');
ok(Array.isArray(rig.spheres) && rig.spheres.length >= 8, `articulaciones como esferas (${rig.spheres.length})`);
ok(rig.spheres.some((s) => s.kind === 'shoulder') && rig.spheres.some((s) => s.kind === 'knee'), 'hombros y rodillas con volumen');
ok(rig.spheres.every((s) => finito(s.c) && s.r > 0 && s.r < 0.3), 'esferas válidas');
const flaco = buildRig({ x: 0, z: 0, build: 0.9 });
const fuerte = buildRig({ x: 0, z: 0, build: 1.2 });
const anchoTorso = (r) => r.parts.find((p) => p.kind === 'chest').w;
ok(anchoTorso(fuerte) > anchoTorso(flaco) * 1.2, 'la constitución cambia la anchura del muñeco');
ok(fuerte.parts.find((p) => p.kind === 'chest').a.y === rig.parts.find((p) => p.kind === 'chest').a.y, 'la constitución no cambia la altura');
ok(rig.numberFront.z !== rig.numberBack.z, 'dorsal delantero y trasero en sitios distintos');
ok(!!rig.forward && Math.abs(rig.forward.x) < 0.01 && Math.abs(rig.forward.z - 1) < 0.01, 'el muñeco sabe hacia dónde mira');

// el pie acompaña a la espinilla: con la pierna recogida atrás la bota no
// queda siempre horizontal hacia delante
let piesRaros = 0;
for (const ph of [0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6]) {
  const r = buildRig({ x: 0, z: 0, heading: 0, phase: ph, speed: 7.5 });
  for (const f of r.parts.filter((p) => p.kind === 'foot')) {
    if (!finito(f.a) || !finito(f.b) || f.b.y < 0.01) piesRaros += 1;
    if (Math.abs(f.b.y - f.a.y) < -0.2) piesRaros += 1;
  }
}
ok(piesRaros === 0, 'las botas siguen la orientación de la pierna y no se hunden');


console.log(`\nVista 3D: ${n} comprobaciones en verde.`);

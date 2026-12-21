// Consistencia 2D ↔ simulación ↔ 3D:
//  · mismas rutas (curvas suaves y motion) y mismo reloj en el diagrama, al
//    animar, al simular y en 3D;
//  · pases a un punto de la ruta ("al inicio", a mitad, al final);
//  · las jugadas de carrera se simulan como carreras (no como pase al más abierto);
//  · el 3D no sale espejado respecto al dibujo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPlay, createPlayer, passesOf } from '../src/model.js';
import { computePlayDuration, playerAtTime, playToSVGInner, puntoDeRecepcion } from '../src/renderer.js';
import { createSampler } from '../src/view3d-math.js';
import * as sim from '../src/sim.js';
import { routeGeometry, geometryAt, routeLength, playRouteDuration } from '../src/route-geom.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n += 1; console.log('  ok', msg); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const here = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(here, '..', 'src', f), 'utf8');

// ---------- jugada de prueba: ruta con curva suave + motion ----------
const qb = createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -3 } });
const c = createPlayer({ team: 'offense', role: 'c', label: 'C', pos: { x: 0, y: -0.5 } });
const x = createPlayer({ team: 'offense', role: 'wr', label: 'X', pos: { x: 2, y: -0.5 } });
x.path = [
  { x: 4, y: -1, curve: 'line' },
  { x: 6, y: -2, curve: 'line' },
  { x: 8, y: -3, curve: 'smooth' },
  { x: 9, y: 1, curve: 'line' },
  { x: 12, y: 6, curve: 'smooth' },
];
const z = createPlayer({ team: 'offense', role: 'wr', label: 'Z', pos: { x: -8, y: 0 } });
z.motion = [{ x: -6, y: -1 }, { x: -4, y: -1 }];
z.path = [{ x: -4, y: 6 }, { x: -4, y: 12 }];
const y = createPlayer({ team: 'offense', role: 'wr', label: 'Y', pos: { x: 0, y: 0 } });
y.path = [{ x: 0, y: 9 }];
const base = createPlay({ name: 'Prueba consistencia', players: [qb, c, x, y, z], ball: { targetId: x.id, releaseAt: 0.9 } });
base.category = 'Pase corto';

// =====================================================================
// 1) La ruta suave y el motion: una sola geometría para todos
// =====================================================================
{
  const g = routeGeometry(x);
  ok(g && g.total > 0, 'X tiene geometría de ruta');
  // la curva se aparta de la polilínea recta en la esquina suave (8,-3)
  let maxDev = 0;
  const recta = [{ x: 2, y: -0.5 }, ...x.path];
  for (const q of g.pts) {
    let md = 1e9;
    for (let i = 1; i < recta.length; i += 1) {
      const a = recta[i - 1], b = recta[i];
      const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy || 1e-9;
      let t = ((q.x - a.x) * vx + (q.y - a.y) * vy) / L;
      t = Math.max(0, Math.min(1, t));
      md = Math.min(md, Math.hypot(q.x - (a.x + vx * t), q.y - (a.y + vy * t)));
    }
    maxDev = Math.max(maxDev, md);
  }
  ok(maxDev > 0.2, 'la geometría sigue la curva suave (se aparta ' + maxDev.toFixed(2) + ' yd de la recta)');
  const sp = routeGeometry(z);
  ok(near(sp.pts[0].x, -4, 1e-9) && near(sp.pts[0].y, -1, 1e-9), 'la ruta de Z arranca donde acaba su motion (-4,-1)');
  ok(playRouteDuration(base) === computePlayDuration(base) && playRouteDuration(base) === sim.playDuration(base), 'diagrama, simulación y 3D usan la misma duración');
  ok(sim.playDuration(base) === Math.min(5, Math.max(1.5, routeLength(x) / 7.5)), 'duración = ruta más larga / 7.5 yd/s');
}

// =====================================================================
// 2) Animar (2D) vs Simular vs 3D: las mismas posiciones en el mismo t
// =====================================================================
{
  const dur = computePlayDuration(base);
  const direct = sim.simulate(base, { qbReads: false, level: 'rec' });
  const smp = createSampler(base, { qbReads: false, level: 'rec' });
  let max2D = 0, max3D = 0;
  for (let t = 0.1; t <= dur - 0.05; t += 0.1) {
    const fr = direct.frames.reduce((a, f) => (Math.abs(f.t - t) < Math.abs(a.t - t) ? f : a), direct.frames[0]);
    for (const p of base.players) {
      if (!p.path || !p.path.length) continue;
      const a = playerAtTime(p, fr.t, dur);
      const b = smp.posAt(p.id, fr.t);
      max2D = Math.max(max2D, Math.hypot(a.x - b.x, a.y - b.z));
      const c2 = smp.sample(t).players[p.id];
      max3D = Math.max(max3D, Math.hypot(a.x - c2.x, a.y - c2.z));
    }
  }
  ok(max2D < 0.05, 'Animar (2D) y los fotogramas de la simulación coinciden (' + max2D.toFixed(3) + ' yd)');
  ok(max3D < 0.45, 'Animar (2D) y el muestreo del 3D coinciden (' + max3D.toFixed(2) + ' yd)');
  // todos a 7,5 yd/s: el que acaba antes se queda al final de su ruta
  const yFin = playerAtTime(y, dur * 0.6, dur);
  ok(near(yFin.y, 9, 1e-6), 'Y (ruta corta) ya está al final a mitad de jugada (velocidad constante, no fracción)');
  const q = playerAtTime(z, 0.5, dur);
  ok(near(Math.hypot(q.x - (-4), q.y - (-1)), 7.5 * 0.5, 0.05), 'a los 0,5 s Z lleva 3,75 yd de su ruta');
  // el SVG animado no rompe
  for (const t of [0, 0.3, 0.8, dur]) {
    const svg = playToSVGInner(base, { width: 800, height: 600, mode: 'animate', time: t, duration: dur });
    ok(!/NaN/.test(svg), 'SVG animado sin NaN en t=' + t);
  }
}

// =====================================================================
// 3) Pase al inicio / mitad / final de la ruta (ball.passAt)
// =====================================================================
{
  const dur = computePlayDuration(base);
  const leg = passesOf(base)[0];
  const fracAtCatch = (r, tgt) => {
    let t1 = null;
    for (const f of r.frames) if (f.ball && f.ball.inAir) t1 = f.t;
    if (t1 == null) return null;
    const fr = r.frames.find((f) => f.t >= t1 - 1e-6) || r.frames[r.frames.length - 1];
    const cp = fr.positions[tgt.id];
    const g = routeGeometry(tgt);
    let best = 0, bd = 1e9;
    for (let d = 0; d <= g.total; d += 0.05) {
      const q = geometryAt(g, d);
      const dd = Math.hypot(q.x - cp.x, q.y - cp.y);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best / g.total;
  };
  const run = (passAt, reads) => {
    const p = { ...base, ball: { ...base.ball, passAt } };
    return sim.simulate(p, { qbReads: reads, level: 'rec' });
  };
  const rAuto = run(null, false);
  const r0 = run(0, false);
  const r25 = run(0.25, false);
  const r50 = run(0.5, false);
  const r75 = run(0.75, false);
  const r100 = run(1, false);
  const fAuto = fracAtCatch(rAuto, x);
  const f0 = fracAtCatch(r0, x);
  const f25 = fracAtCatch(r25, x);
  const f50 = fracAtCatch(r50, x);
  const f75 = fracAtCatch(r75, x);
  const f100 = fracAtCatch(r100, x);
  ok(f0 != null && f0 <= 0.2, 'passAt=0: recibe al inicio de su ruta (' + (f0 * 100).toFixed(0) + ' %)');
  ok(near(f25, 0.25, 0.07), 'passAt=0.25: recibe al 25 % (' + (f25 * 100).toFixed(0) + ' %)');
  ok(near(f50, 0.5, 0.07), 'passAt=0.5: recibe a mitad (' + (f50 * 100).toFixed(0) + ' %)');
  ok(near(f75, 0.75, 0.09), 'passAt=0.75: recibe al 75 % (' + (f75 * 100).toFixed(0) + ' %)');
  ok(f100 != null && f100 >= 0.9, 'passAt=1: recibe al final (' + (f100 * 100).toFixed(0) + ' %)');
  ok(fAuto != null && fAuto > f0 + 0.15 && fAuto < f100, 'auto: recibe donde llega el balón (' + (fAuto * 100).toFixed(0) + ' %)');
  ok(f0 < f25 && f25 < f50 && f50 < f75 && f75 < f100, 'el punto de recepción avanza con passAt');
  // con passAt manda el diseño aunque el QB "decida" (lecturas)
  const rLect = run(0, true);
  ok(rLect.outcome.targetId === x.id && fracAtCatch(rLect, x) <= 0.22, 'con passAt=0 y QB decide, el pase va igualmente al inicio de X');
  // tiempos de salida
  const air = (r) => { let a = null, b = null; for (const f of r.frames) if (f.ball && f.ball.inAir) { if (a == null) a = f.t; b = f.t; } return [a, b]; };
  const a0 = air(r0), a50 = air(r50), a100 = air(r100);
  ok(a0[0] <= 0.24 && a50[0] > a0[0] + 0.15 && a100[0] > a50[0] + 0.2, 'el lanzamiento se lanza antes/después según el punto elegido');
  ok(r0.outcome.result === 'catch' || r0.outcome.result === 'touchdown', 'el pase rápido se completa');
  // 2D: el trazo termina donde recibe de verdad
  const p0 = { ...base, ball: { ...base.ball, passAt: 0 } };
  const dest = puntoDeRecepcion(p0, leg, qb, x, dur);
  const plan = sim.passAimAtPoint(qb, x, 0, dur);
  ok(Math.hypot(dest.x - plan.aim.x, dest.y - plan.aim.y) < 1e-9, 'el diagrama 2D acaba donde acaba el plan de la simulación');
  ok(Math.abs(dest.y - x.pos.y) < 1.5, 'con passAt=0 el trazo acaba junto al inicio de la ruta de X');
  const svg0 = playToSVGInner(p0, { width: 800, height: 600, mode: 'editor', showThrowLine: true });
  ok(!/NaN/.test(svg0) && /<line data-ball="1"/.test(svg0), 'el SVG dibuja la línea de pase al inicio sin NaN');
  // sampler (3D): saque y pase rápido
  const sp0 = createSampler(p0, { qbReads: false, level: 'rec' });
  ok(sp0.meta.releaseAt != null && sp0.meta.releaseAt <= 0.3 && sp0.meta.catchAt < 0.55, '3D: el pase rápido sale y llega casi al instante (' + sp0.meta.releaseAt?.toFixed(2) + '–' + sp0.meta.catchAt?.toFixed(2) + ' s)');
  ok(sp0.meta.targetId === x.id && sp0.flights.length === 1, '3D: un solo vuelo hacia X');
  // la auto-cámara usa ese releaseAt/catchAt
  ok(sp0.meta.releaseAt < sp0.meta.catchAt, 'releaseAt < catchAt');
}

// =====================================================================
// 4) Carreras: la simulación no se inventa un pase
// =====================================================================
{
  const rb = createPlayer({ team: 'offense', role: 'rb', label: 'R', pos: { x: 0, y: -4 } });
  rb.path = [{ x: 2, y: 0 }, { x: 3, y: 5 }, { x: 3, y: 12 }];
  const qbR = createPlayer({ team: 'offense', role: 'qb', label: 'QB', pos: { x: 0, y: -1.5 } });
  qbR.path = [{ x: -3, y: -2 }, { x: -6, y: -2 }];
  const w1 = createPlayer({ team: 'offense', role: 'wr', label: 'W', pos: { x: -6, y: 0 } });
  w1.path = [{ x: -6, y: 10 }];
  const runPlay = createPlay({ name: 'Carrera de prueba', players: [qbR, rb, w1], ball: { targetId: null, releaseAt: 0.9 } });
  runPlay.category = 'Carrera';
  for (const reads of [true, false]) {
    const r = sim.simulate(runPlay, { qbReads: reads, level: 'rec' });
    ok(r.outcome.result === 'run' || r.outcome.result === 'touchdown', `carrera (QB decide=${reads}): resultado de carrera, no pase (${r.outcome.result})`);
    ok(typeof r.outcome.yards === 'number' && r.outcome.yards > 3, 'la carrera da yardas ganadas: ' + r.outcome.yards);
    ok(!r.frames.some((f) => f.ball && f.ball.inAir), 'durante la carrera el balón nunca vuela');
    ok(r.outcome.reason.includes('avanza') || r.outcome.reason.includes('end zone'), 'texto de carrera: ' + r.outcome.reason);
  }
  const spR = createSampler(runPlay, { qbReads: true, level: 'rec' });
  ok(spR.meta.isRun === true && spR.flights.length === 0, '3D: la jugada es carrera y no tiene vuelos');
  ok(spR.meta.carrierId === rb.id, '3D: el portador es el RB');
  ok(spR.handoffs.length >= 1 && spR.handoffs[0].toId === rb.id, 'el balón se entrega al RB (handoff)');
  const bEnd = spR.sample(spR.duration - 0.05).ball;
  ok(bEnd && bEnd.held && bEnd.owner === rb.id, 'al final el balón lo lleva el RB');
  // con defensa: la carrera no se convierte en pase
  const dl = createPlayer({ team: 'defense', role: 'dl', label: 'D', pos: { x: 0, y: 1 } });
  dl.assignment = { type: 'rush' };
  const runDef = { ...runPlay, players: [...runPlay.players, dl] };
  const rDef = sim.simulate(runDef, { qbReads: true, level: 'rec' });
  ok(['run', 'touchdown', 'sack'].includes(rDef.outcome.result), 'carrera con defensa: sigue siendo carrera o sack (' + rDef.outcome.result + ')');
}

// =====================================================================
// 5) 3D: no espejado, motion en la previa, rutas suaves; lecturas igual que Simular
// =====================================================================
{
  const pro = src('view3d-pro.js');
  const classic = src('view3d.js');
  const main = src('main.js');
  ok(pro.includes('function mirrorPlayX') && pro.includes('const play = mirrorPlayX(opts.play)'), '3D Pro: la jugada se espeja en x para verse igual que el diagrama');
  ok(pro.includes('motionPaths.set(') && pro.includes('const mg = preSnap ? motionPaths.get(pl.player.id)') && pro.includes('const ue = u * u * (3 - 2 * u);'), '3D Pro: el motion se anima en la previa de 0,8 s');
  ok(pro.includes('smoothChain(ini, p.path)') && pro.includes('smoothChain(p.pos, p.motion)'), '3D Pro: pinta las rutas con la misma curva suave que el diagrama');
  ok(classic.includes('smoothChain(ini, p.path)'), 'visor clásico: pinta también la curva suave');
  ok(main.includes('qbReads: store.state.ui.qbReads !== false') && main.includes("level: store.state.ui.simLevel || 'rec'"), 'el 3D recibe el ajuste «QB decide» y el nivel de Simular');
  ok(pro.includes("qbReads: opts.qbReads !== false") && classic.includes("qbReads: opts.qbReads !== false"), 'si no se indica, el 3D usa lecturas igual que la simulación');
  ok(main.includes("run: { label: 'CARRERA'"), 'el banner de Simular anuncia CARRERA');
  // el modelo guarda passAt (0 es un valor válido, no null)
  const p0 = createPlay({ name: 't', players: [qb], ball: { passAt: 0 } });
  const p1 = createPlay({ name: 't', players: [qb], ball: { passAt: 0.5 } });
  const p2 = createPlay({ name: 't', players: [qb] });
  ok(p0.ball.passAt === 0 && p1.ball.passAt === 0.5 && p2.ball.passAt === null, 'passAt se normaliza (0 = inicio, null = auto)');
  const insp = src('inspector.js');
  const ed = src('editor.js');
  ok(insp.includes("'Inicio de la ruta · pase rápido'") && insp.includes('Punto de recepción'), 'inspector: selector de punto de recepción');
  ok(ed.includes('Recepción: inicio') && ed.includes('Recepción: auto'), 'barra del balón: botón de recepción cíclico');
}

console.log(`\nConsistencia 2D/sim/3D: ${n} comprobaciones en verde.`);

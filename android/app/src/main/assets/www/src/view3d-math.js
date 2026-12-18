// ============================================================================
// FlagPlays — vista 3D: matemáticas puras (cámara, proyección, esqueleto,
// muestreo de la jugada). Sin DOM: se puede probar en Node.
//
// Coordenadas del mundo (yardas):
//   x → ancho del campo (0 = centro, +x = derecha de la ofensiva)
//   z → profundidad (0 = línea de scrimmage, +z = campo profundo)
//   y → altura sobre el césped (0 = suelo)
// El modelo de la jugada usa `y` para la profundidad: aquí se mapea y→z.
// ============================================================================
import * as simMod from './sim.js';
import { computePlayDuration } from './renderer.js';
import { throwerOf, passesOf } from './model.js';

const DEG = Math.PI / 180;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------------------
// Vectores
// ---------------------------------------------------------------------------
export function vsub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function vlen(v) {
  return Math.hypot(v.x, v.y, v.z) || 1;
}
function vnorm(v) {
  const l = vlen(v) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function vcross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

// ---------------------------------------------------------------------------
// Cámara y proyección
// ---------------------------------------------------------------------------

/** Cámara orbital: gira alrededor de `target` a `dist` yardas. */
export function makeCamera(opts = {}) {
  const yaw = Number.isFinite(opts.yaw) ? opts.yaw : 66;
  const pitch = Number.isFinite(opts.pitch) ? opts.pitch : 21;
  const dist = Number.isFinite(opts.dist) ? opts.dist : 25;
  const target = opts.target
    ? { x: opts.target.x || 0, y: opts.target.y ?? 1.2, z: opts.target.z || 0 }
    : { x: 0, y: 1.2, z: 7 };
  const fov = Number.isFinite(opts.fov) ? opts.fov : 40;
  const y = yaw * DEG;
  const p = pitch * DEG;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const eye = {
    x: target.x + dist * Math.sin(y) * cp,
    y: target.y + dist * sp,
    z: target.z - dist * Math.cos(y) * cp,
  };
  const f = vnorm(vsub(target, eye));
  const right = vnorm(vcross({ x: 0, y: 1, z: 0 }, f));
  const up = vcross(f, right);
  return { yaw, pitch, dist, target: { ...target }, fov, eye, f, right, up };
}

/** Proyecta un punto del mundo a la pantalla (px CSS). */
export function projectPoint(cam, pt, width, height) {
  const dx = pt.x - cam.eye.x;
  const dy = pt.y - cam.eye.y;
  const dz = pt.z - cam.eye.z;
  const vx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const vy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  const vz = dx * cam.f.x + dy * cam.f.y + dz * cam.f.z;
  const focal = height / 2 / Math.tan((cam.fov * DEG) / 2);
  const depth = Math.max(0.05, vz);
  const s = focal / depth;
  return {
    x: width / 2 + vx * s,
    y: height / 2 - vy * s,
    depth: vz,
    scale: s,
    focal,
    visible: vz > 0.25,
  };
}

/** Recorta un polígono 3D contra el plano cercano de la cámara (en vista). */
function clipNear(cam, pts, near = 0.6) {
  const vista = pts.map((p) => {
    const dx = p.x - cam.eye.x;
    const dy = p.y - cam.eye.y;
    const dz = p.z - cam.eye.z;
    return {
      x: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
      y: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
      z: dx * cam.f.x + dy * cam.f.y + dz * cam.f.z,
    };
  });
  const out = [];
  for (let i = 0; i < vista.length; i += 1) {
    const a = vista[i];
    const b = vista[(i + 1) % vista.length];
    const aIn = a.z >= near;
    const bIn = b.z >= near;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (near - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near });
    }
  }
  return out;
}

/** Proyecta un polígono 3D (recortado al plano cercano). Devuelve puntos 2D o null. */
export function projectPoly(cam, pts, width, height) {
  const v = clipNear(cam, pts);
  if (v.length < 3) return null;
  const focal = height / 2 / Math.tan((cam.fov * DEG) / 2);
  return v.map((p) => ({
    x: width / 2 + (p.x / p.z) * focal,
    y: height / 2 - (p.y / p.z) * focal,
  }));
}

/** Proyecta una polilínea 3D, partiéndola cuando cruza el plano cercano. */
export function projectLine(cam, pts, width, height) {
  if (!pts || pts.length < 2) return [];
  const focal = height / 2 / Math.tan((cam.fov * DEG) / 2);
  const tramos = [];
  let actual = [];
  const vista = pts.map((p) => {
    const dx = p.x - cam.eye.x;
    const dy = p.y - cam.eye.y;
    const dz = p.z - cam.eye.z;
    return {
      x: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
      y: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
      z: dx * cam.f.x + dy * cam.f.y + dz * cam.f.z,
    };
  });
  const near = 0.6;
  for (let i = 0; i < vista.length - 1; i += 1) {
    const a = vista[i];
    const b = vista[i + 1];
    const aIn = a.z >= near;
    const bIn = b.z >= near;
    if (!aIn && !bIn) {
      if (actual.length) {
        tramos.push(actual);
        actual = [];
      }
      continue;
    }
    if (aIn !== bIn) {
      const t = (near - a.z) / (b.z - a.z);
      const cruce = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near };
      const proj = (p) => ({ x: width / 2 + (p.x / p.z) * focal, y: height / 2 - (p.y / p.z) * focal });
      if (aIn) {
        actual.push(proj(a));
        actual.push(proj(cruce));
        tramos.push(actual);
        actual = [];
      } else {
        actual.push(proj(cruce));
        actual.push(proj(b));
      }
    } else {
      const proj = (p) => ({ x: width / 2 + (p.x / p.z) * focal, y: height / 2 - (p.y / p.z) * focal });
      actual.push(proj(a));
      if (i === vista.length - 2) actual.push(proj(b));
    }
  }
  if (actual.length > 1) tramos.push(actual);
  return tramos;
}

// ---------------------------------------------------------------------------
// El campo
// ---------------------------------------------------------------------------

/** Medidas del campo en el espacio 3D (yardas). */
export function fieldExtents(play) {
  const f = play?.field || {};
  const width = Number(f.width) || 30;
  const depth = Number(f.depth) || 24;
  const ez = Math.min(depth - 2, Number(f.ez) || 10);
  const behind = Math.min(5, depth * 0.3);
  return { width, depth, ez, behind, half: width / 2 };
}

// ---------------------------------------------------------------------------
// Muestreo de la jugada: posiciones de los jugadores y del balón en cada t
// ---------------------------------------------------------------------------

export const STRIDE_YD = 2.9; // una zancada completa (dos pasos) en yardas
const DT_SIM = 1 / 30;

function interpolateFrames(frames, t) {
  const n = frames.length;
  if (n === 0) return null;
  if (t <= frames[0].t) return frames[0];
  if (t >= frames[n - 1].t) return frames[n - 1];
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const positions = {};
  for (const id of Object.keys(a.positions || {})) {
    const pa = a.positions[id];
    const pb = (b.positions || {})[id] || pa;
    positions[id] = {
      x: pa.x + (pb.x - pa.x) * f,
      y: pa.y + (pb.y - pa.y) * f,
    };
  }
  let ball = null;
  if (a.ball && b.ball) {
    ball = {
      x: a.ball.x + (b.ball.x - a.ball.x) * f,
      y: a.ball.y + (b.ball.y - a.ball.y) * f,
      inAir: a.ball.inAir || b.ball.inAir,
    };
  } else if (a.ball) ball = { ...a.ball };
  else if (b.ball) ball = { ...b.ball };
  return { t, positions, ball };
}

/**
 * Muestreador de una jugada: corre la simulación (para que la defensa reaccione)
 * o, si falla, interpola las rutas. Devuelve posiciones, orientación, velocidad,
 * fase de zancada y estado del balón para cualquier instante t.
 */
export function createSampler(play, opts = {}) {
  const players = (play?.players || []).filter((p) => p && p.id);
  let frames = null;
  let duration = computePlayDuration(play);
  let outcome = null;

  try {
    const r = simMod.simulate(play, { qbReads: opts.qbReads !== false, level: opts.level || 'rec' });
    if (r && Array.isArray(r.frames) && r.frames.length > 1) {
      frames = r.frames;
      duration = Number(r.duration) || duration;
      outcome = r.outcome || null;
    }
  } catch {
    frames = null;
  }

  if (!frames) {
    // Respaldo: posiciones siguiendo las rutas, sin reacción de la defensa.
    const n = Math.max(2, Math.round(duration / DT_SIM) + 1);
    frames = [];
    for (let i = 0; i < n; i += 1) {
      const t = i === n - 1 ? duration : i * DT_SIM;
      let positions;
      try {
        positions = simMod.interpolate(play, t, { level: opts.level || 'rec' });
      } catch {
        positions = {};
      }
      const qb = throwerOf(play);
      const qbPos = qb && positions[qb.id] ? positions[qb.id] : null;
      frames.push({ t, positions, ball: qbPos ? { x: qbPos.x, y: qbPos.y, inAir: false } : null });
    }
  }

  // Trayectorias por jugador y distancia acumulada (para la zancada).
  const tracks = {};
  for (const p of players) {
    const xs = [];
    const zs = [];
    const ds = [];
    let d = 0;
    let px = 0;
    let pz = 0;
    for (let i = 0; i < frames.length; i += 1) {
      const pos = frames[i].positions?.[p.id] || p.pos || { x: 0, y: 0 };
      const x = Number(pos.x) || 0;
      const z = Number(pos.y) || 0;
      if (i > 0) d += Math.hypot(x - px, z - pz);
      xs.push(x);
      zs.push(z);
      ds.push(d);
      px = x;
      pz = z;
    }
    tracks[p.id] = { xs, zs, ds };
  }

  const framesT = frames.map((f) => f.t);

  function posAt(id, t) {
    const tr = tracks[id];
    if (!tr) return { x: 0, z: 0 };
    const n = framesT.length;
    if (t <= framesT[0]) return { x: tr.xs[0], z: tr.zs[0] };
    if (t >= framesT[n - 1]) return { x: tr.xs[n - 1], z: tr.zs[n - 1] };
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (framesT[mid] <= t) lo = mid;
      else hi = mid;
    }
    const f = (t - framesT[lo]) / Math.max(1e-6, framesT[hi] - framesT[lo]);
    // Catmull-Rom (C1): el movimiento entre fotogramas de la simulación (30 Hz)
    // es una curva suave, sin quiebros de velocidad al pintar a 60 fps.
    const i0 = Math.max(0, lo - 1);
    const i3 = Math.min(n - 1, hi + 1);
    const f2 = f * f;
    const f3 = f2 * f;
    const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f2 + (-a + 3 * b - 3 * c + d) * f3);
    return {
      x: cr(tr.xs[i0], tr.xs[lo], tr.xs[hi], tr.xs[i3]),
      z: cr(tr.zs[i0], tr.zs[lo], tr.zs[hi], tr.zs[i3]),
    };
  }

  function distAt(id, t) {
    const tr = tracks[id];
    if (!tr) return 0;
    const n = framesT.length;
    if (t <= framesT[0]) return 0;
    if (t >= framesT[n - 1]) return tr.ds[n - 1];
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (framesT[mid] <= t) lo = mid;
      else hi = mid;
    }
    const f = (t - framesT[lo]) / Math.max(1e-6, framesT[hi] - framesT[lo]);
    return tr.ds[lo] + (tr.ds[hi] - tr.ds[lo]) * f;
  }

  // --- balón: trayectoria completa -----------------------------------------
  // Fases reales de una jugada:
  //   1. El center tiene el balón y lo saca (snap) al QB (o se lo queda si es
  //      él quien va a lanzar).
  //   2. Si el lanzador no es el QB, entrega el balón al lanzador (reversa,
  //      fake run...). En las jugadas de carrera se lo entrega al portador.
  //   3. Pase(s): el balón sale de la mano, vuela en arco y llega a las manos
  //      del receptor (puede haber pases encadenados: C→Y→X).
  //   4. Recepción: el receptor lo lleva en las manos mientras corre.
  //   5. Si el pase se falla o hay sack, el balón cae y bota en el césped.
  // Antes el balón sólo existía durante el vuelo simulado: aparecía dentro del
  // QB antes del pase y se quedaba flotando al terminar. Ahora tiene dueño en
  // todo momento.
  const offP = players.filter((p) => p.team !== 'defense');
  const byRole = (r) => offP.find((p) => p.role === r) || null;
  const centerP = byRole('c');
  const qbP = byRole('qb');
  const legs = passesOf(play);
  const category = String(play?.category || '');
  const isRun = /carrera|run play/i.test(category);
  const relFallback = clamp(Number(play?.ball?.releaseAt ?? 0.9), 0, Math.max(0, duration - 0.1));
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // Vuelos detectados en los frames de la simulación (primer pase).
  const ballFrames = frames
    .map((f, i) => (f.ball ? { i, t: f.t, x: f.ball.x, z: f.ball.y, inAir: !!f.ball.inAir } : null))
    .filter(Boolean);
  const flights = [];
  {
    let cur = null;
    for (const b of ballFrames) {
      if (b.inAir) {
        if (!cur) cur = { t0: b.t, x0: b.x, z0: b.z, t1: b.t, x1: b.x, z1: b.z };
        else {
          cur.t1 = b.t;
          cur.x1 = b.x;
          cur.z1 = b.z;
        }
      } else if (cur) {
        flights.push(cur);
        cur = null;
      }
    }
    if (cur) flights.push(cur);
    for (const f of flights) {
      const d = Math.hypot(f.x1 - f.x0, f.z1 - f.z0);
      f.apex = clamp(d * 0.13, 0.28, 1.55);
      f.dist = d;
    }
  }

  const headingOf = (id, t) => {
    const a = posAt(id, Math.max(0, t - 0.06));
    const b = posAt(id, Math.min(duration, t + 0.06));
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return Math.hypot(dx, dz) > 0.06 ? Math.atan2(dx, dz) : null;
  };

  /** Balón sujeto por un jugador: delante del pecho, ligeramente a su derecha. */
  function heldBall(id, t) {
    const p = posAt(id, t);
    const h = headingOf(id, t);
    const hh = h === null ? 0 : h;
    const fwd = 0.27;
    const side = 0.1;
    const bob = 0.022 * Math.sin(t * 10 + String(id || '').length);
    return {
      x: p.x + Math.sin(hh) * fwd + Math.cos(hh) * side,
      z: p.z + Math.cos(hh) * fwd - Math.sin(hh) * side,
      y: 1.04 + bob,
    };
  }

  // Tramos: snap, handoff (entrega), pitch (lateral corto), pass y drop.
  const segs = [];
  const handoffs = [];
  let snapSeg = null;
  let finalGround = null;

  function findClosest(fromId, toId, tMin, tMax) {
    let bestT = tMax;
    let bestD = Infinity;
    for (let tt = tMin; tt <= tMax + 1e-9; tt += 0.04) {
      const d = dist2(posAt(fromId, tt), posAt(toId, tt));
      if (d < bestD) {
        bestD = d;
        bestT = tt;
      }
    }
    return { t: bestT, d: bestD };
  }

  /** Entrega (o lateral) de fromId a toId: el balón va de mano a mano.
   *  Si están lejos (> 4 yd) se convierte en un lateral/pase corto en arco. */
  function addHandoff(fromId, toId, tMin, tMax, mustBefore, kind = 'handoff') {
    if (!fromId || !toId || fromId === toId) return false;
    if (tMax < tMin) tMax = tMin + 0.12;
    const c = findClosest(fromId, toId, tMin, tMax);
    const isPitch = kind === 'pitch' || c.d > 4;
    const dur = isPitch ? clamp(c.d / 17 + 0.14, 0.3, 0.62) : clamp(0.24 + c.d * 0.025, 0.2, 0.42);
    const lim = (mustBefore ?? tMax + 1) - 0.02;
    let t0 = c.t - dur * 0.45;
    let t1 = t0 + dur;
    if (t1 > lim) {
      t1 = lim;
      t0 = t1 - dur;
    }
    if (t0 < tMin) {
      t0 = tMin;
      t1 = Math.min(lim, t0 + dur);
    }
    if (t1 <= t0 + 0.06) return false;
    segs.push({ tipo: isPitch ? 'pitch' : 'handoff', t0, t1, from: fromId, to: toId, arc: isPitch ? 0.16 + Math.min(0.45, c.d * 0.022) : 0.08 });
    handoffs.push({ t0, t1, fromId, toId, dist: Math.round(c.d * 10) / 10, kind: isPitch ? 'pitch' : 'handoff' });
    return true;
  }

  let owner = centerP ? centerP.id : qbP?.id || legs[0]?.fromId || offP[0]?.id || null;
  let tSnapEnd = 0;
  {
    const firstThrower = legs[0]?.fromId || null;
    const snapTo = firstThrower && centerP && firstThrower === centerP.id ? centerP.id : qbP?.id || firstThrower || owner;
    if (owner && snapTo && snapTo !== owner) {
      const d0 = dist2(posAt(owner, 0.05), posAt(snapTo, 0.22));
      const dur = clamp(d0 / 14 + 0.1, 0.22, 0.5);
      segs.push({ tipo: 'snap', t0: 0.02, t1: 0.02 + dur, from: owner, to: snapTo });
      snapSeg = { t0: 0.02, t1: 0.02 + dur, fromId: owner, toId: snapTo };
      tSnapEnd = 0.02 + dur;
      owner = snapTo;
    }
  }

  const sack = !!outcome && outcome.result === 'sack';
  const incomplete = !!outcome && (outcome.result === 'incomplete' || outcome.result === 'covered');
  const passSegs = [];
  let carried = owner;

  if (isRun && !sack) {
    // ---------- carrera: entrega al portador y acarreo --------------------
    let carrier = null;
    const tid = play?.ball?.targetId;
    if (tid && offP.some((p) => p.id === tid)) carrier = tid;
    if (!carrier) {
      const rb = byRole('rb');
      if (rb) carrier = rb.id;
    }
    if (!carrier) {
      const mo = offP.find((p) => Array.isArray(p.motion) && p.motion.length);
      if (mo) carrier = mo.id;
    }
    if (!carrier) carrier = owner;
    if (carrier && carrier !== owner) {
      const tMin = tSnapEnd + 0.05;
      const tMax = Math.max(tMin + 0.2, Math.min(1.45, duration - 0.7));
      if (addHandoff(owner, carrier, tMin, tMax, tMax + 1, 'handoff')) owner = carrier;
    }
    carried = owner;
  } else if (sack || !flights.length) {
    // ---------- sin pase: sack o el QB se queda con el balón --------------
    const from = owner || qbP?.id || null;
    if (from) {
      const tDrop = sack
        ? clamp(Number(outcome?.atT ?? releaseAt), 0.25, Math.max(0.25, duration - 0.25))
        : Math.max(tSnapEnd + 0.15, Math.min(relFallback, duration - 0.35));
      const hp = heldBall(from, tDrop);
      const p = posAt(from, tDrop);
      segs.push({
        tipo: 'drop',
        t0: tDrop,
        t1: tDrop + 0.2,
        from,
        to: null,
        x0: hp.x,
        z0: hp.z,
        y0: hp.y,
        x1: p.x + 0.28,
        z1: p.z + 0.22,
      });
      finalGround = { x: p.x + 0.34, z: p.z + 0.28, tLand: tDrop + 0.2, vx: 0.5, vz: 0.4 };
      owner = null;
      carried = null;
    }
  } else {
    // ---------- pase (con posible entrega previa y pases encadenados) ----
    const firstThrower = legs[0]?.fromId || qbP?.id || owner;
    const firstFlight = flights[0];
    const tRel0 = firstFlight.t0;
    if (firstThrower && firstThrower !== owner) {
      const tMin = tSnapEnd + 0.05;
      const tMax = Math.max(tMin + 0.16, tRel0 - 0.16);
      if (addHandoff(owner, firstThrower, tMin, tMax, tRel0 - 0.03, 'handoff')) owner = firstThrower;
    }
    let prevArrival = tRel0;
    let lastCaught = false;
    let lastTarget = null;
    const nLegs = Math.max(1, legs.length);
    for (let i = 0; i < nLegs; i += 1) {
      const leg = legs[i] || { fromId: firstThrower, toId: outcome?.targetId || play?.ball?.targetId || null, releaseAt: relFallback };
      const throwerId = i === 0 ? firstThrower : leg.fromId || owner;
      let target = leg.toId || (i === 0 ? outcome?.targetId || play?.ball?.targetId || null : null);
      if (!target) target = outcome?.targetId || null;
      const isLast = i === nLegs - 1;
      if (i > 0 && owner && throwerId && owner !== throwerId) {
        const tMin = prevArrival + 0.04;
        const tMax = Math.max(tMin + 0.16, Math.min(duration - 0.45, Math.max(tMin + 0.16, Number(leg.releaseAt ?? 0.9) - 0.12)));
        if (addHandoff(owner, throwerId, tMin, tMax, tMax + 1, 'handoff')) owner = throwerId;
      }
      let f;
      if (i === 0) {
        f = { t0: firstFlight.t0, t1: firstFlight.t1, x0: firstFlight.x0, z0: firstFlight.z0, x1: firstFlight.x1, z1: firstFlight.z1, apex: firstFlight.apex, dist: firstFlight.dist };
      } else {
        const tRel = Math.max(Number(leg.releaseAt ?? 0.9), prevArrival + 0.22);
        const a = posAt(throwerId, tRel);
        let eta = 0.4;
        for (let k = 0; k < 4; k += 1) {
          const b = posAt(target, tRel + eta);
          eta = clamp(dist2(a, b) / 22, 0.14, 2.4);
        }
        const t1 = tRel + eta;
        const b = posAt(target, t1);
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        f = { t0: tRel, t1, x0: a.x, z0: a.z, x1: b.x, z1: b.z, apex: clamp(d * 0.13, 0.28, 1.55), dist: d };
      }
      if (!(f.t1 > f.t0)) f.t1 = f.t0 + 0.16;
      const caught = !(isLast && (incomplete || outcome?.result === 'sack'));
      segs.push({ tipo: 'pass', t0: f.t0, t1: f.t1, from: throwerId, to: caught ? target : null, x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1, apex: f.apex });
      passSegs.push({ t0: f.t0, t1: f.t1, x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1, apex: f.apex, dist: f.dist, fromId: throwerId, toId: target });
      prevArrival = f.t1;
      lastTarget = target;
      lastCaught = caught;
      owner = caught ? target : null;
    }
    if (!lastCaught) {
      const lastF = passSegs[passSegs.length - 1];
      const tgt = lastTarget ? posAt(lastTarget, prevArrival) : { x: lastF.x1, z: lastF.z1 };
      // el balón cae donde estaba el receptor y bota hacia delante
      finalGround = { x: lastF.x1, z: lastF.z1, tLand: lastF.t1, vx: (tgt.x - lastF.x0) * 0.08, vz: (tgt.z - lastF.z0) * 0.08 };
      owner = null;
    }
    carried = owner;
  }

  // Si la jugada tiene pases encadenados o el balón sigue vivo, alargar la
  // duración para que se vea la recepción y el acarreo completos.
  {
    let lastT = 0;
    for (const sg of segs) lastT = Math.max(lastT, sg.t1);
    if (finalGround) lastT = Math.max(lastT, (finalGround.tLand || 0) + 1.0);
    if (lastT > duration - 0.25) duration = lastT + 0.75;
  }

  // Vuelos (pases) para la línea de puntitos y el arco del balón.
  const passFlights = passSegs.map((f) => ({ t0: f.t0, t1: f.t1, x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1, apex: f.apex, dist: f.dist, fromId: f.fromId, toId: f.toId }));

  function flightHeight(f, t) {
    if (!f || f.t1 <= f.t0) return 1.4;
    const u = clamp((t - f.t0) / (f.t1 - f.t0), 0, 1);
    return 1.55 + (1.25 - 1.55) * u + (f.apex || 0.8) * 4 * u * (1 - u);
  }

  /** Altura/posición del balón durante un pase (con salida desde la mano). */
  function passBallAt(f, t) {
    const u = clamp((t - f.t0) / Math.max(1e-6, f.t1 - f.t0), 0, 1);
    const x = f.x0 + (f.x1 - f.x0) * u;
    const z = f.z0 + (f.z1 - f.z0) * u;
    let y = flightHeight(f, t);
    if (u < 0.14) y = 1.12 + (y - 1.12) * (u / 0.14); // sale de la mano
    return { x, z, y };
  }

  function groundBallAt(time) {
    const g = finalGround;
    if (!g) return null;
    const tau = Math.max(0, time - (g.tLand || 0));
    const bounce = Math.abs(Math.sin(tau * 9.2)) * Math.exp(-tau * 3.6) * 0.5;
    const slide = Math.min(tau, 1) * 1.1;
    return {
      visible: true,
      inAir: tau < 1.05 && bounce > 0.03,
      held: false,
      kind: 'ground',
      x: g.x + (g.vx || 0) * slide,
      z: g.z + (g.vz || 0) * slide,
      y: 0.115 + bounce,
    };
  }

  function ballAt(t) {
    const time = clamp(t, 0, duration);
    if (!segs.length) {
      if (!carried) return null;
      const h = heldBall(carried, time);
      return { visible: true, inAir: false, held: true, owner: carried, kind: 'held', x: h.x, y: h.y, z: h.z };
    }
    let own = segs[0].from;
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i];
      if (time < s.t0) break;
      if (time <= s.t1) {
        const u = clamp((time - s.t0) / Math.max(1e-6, s.t1 - s.t0), 0, 1);
        if (s.tipo === 'pass') {
          const b = passBallAt(s, time);
          return { visible: true, inAir: true, held: false, kind: 'pass', from: s.from, to: s.to, t0: s.t0, t1: s.t1, u, x: b.x, y: b.y, z: b.z };
        }
        if (s.tipo === 'drop') {
          return {
            visible: true,
            inAir: true,
            held: false,
            kind: 'drop',
            x: s.x0 + (s.x1 - s.x0) * u,
            z: s.z0 + (s.z1 - s.z0) * u,
            y: s.y0 + (0.11 - s.y0) * (u * u),
          };
        }
        // snap / handoff / pitch
        const a = heldBall(s.from, s.t0);
        const b2 = heldBall(s.to, s.t1);
        const arc = s.arc !== undefined ? s.arc : s.tipo === 'snap' ? 0.2 : 0.08;
        return {
          visible: true,
          inAir: s.tipo === 'pitch',
          held: s.tipo !== 'pitch',
          kind: s.tipo,
          from: s.from,
          to: s.to,
          t0: s.t0,
          t1: s.t1,
          u,
          x: a.x + (b2.x - a.x) * u,
          z: a.z + (b2.z - a.z) * u,
          y: a.y + (b2.y - a.y) * u + arc * 4 * u * (1 - u),
        };
      }
      own = s.to;
      if (own === null) return groundBallAt(time);
    }
    if (own) {
      const h = heldBall(own, time);
      return { visible: true, inAir: false, held: true, owner: own, kind: 'held', x: h.x, y: h.y, z: h.z };
    }
    return groundBallAt(time);
  }

  /** Estado completo de la jugada en el instante t. */
  function sample(t) {
    const time = clamp(t, 0, duration);
    const out = { t: time, players: {}, ball: null };
    for (const p of players) {
      const pos = posAt(p.id, time);
      const a = posAt(p.id, Math.max(0, time - 0.05));
      const b = posAt(p.id, Math.min(duration, time + 0.05));
      const dt = Math.max(0.02, Math.min(duration, time + 0.05) - Math.max(0, time - 0.05));
      const vx = (b.x - a.x) / dt;
      const vz = (b.z - a.z) / dt;
      const speed = Math.hypot(vx, vz);
      let heading;
      if (speed > 0.6) heading = Math.atan2(vx, vz);
      else {
        // quieto: ofensiva mira al fondo, defensa mira a la línea
        const base = p.team === 'defense' ? Math.PI : 0;
        heading = p.path?.length ? Math.atan2(p.path[0].x - pos.x, p.path[0].y - pos.z) : base;
        if (p.path?.length && Math.hypot(p.path[0].x - pos.x, p.path[0].y - pos.z) < 0.3) heading = base;
      }
      out.players[p.id] = {
        x: pos.x,
        z: pos.z,
        vx,
        vz,
        speed,
        heading,
        phase: (distAt(p.id, time) / STRIDE_YD) * Math.PI * 2,
        dist: distAt(p.id, time),
      };
    }
    out.ball = ballAt(time);
    return out;
  }

  // Instantes clave para las poses (lanzar / recibir) y cámara.
  const releaseAt = passSegs.length ? passSegs[0].t0 : null;
  const catchAt = passSegs.length ? passSegs[passSegs.length - 1].t1 : null;
  const throwerId = passSegs.length ? passSegs[0].fromId : null;
  const targetId = passSegs.length ? passSegs[passSegs.length - 1].toId : null;
  const qbId = qbP?.id || null;
  const carrierId = isRun ? carried : null;

  return {
    duration,
    frames,
    players,
    outcome,
    tracks,
    flights: passFlights,
    handoffs,
    snap: snapSeg,
    sample,
    posAt,
    ballInfo: ballAt,
    flightHeight,
    meta: {
      releaseAt,
      catchAt,
      throwerId,
      targetId,
      qbId,
      carrierId,
      isRun,
      handoffs: handoffs.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Muñeco articulado (monigote con volumen)
// ---------------------------------------------------------------------------

/** Altura del muñeco en yardas (~1,80 m). */
export const RIG_H = 1.97;

/**
 * Construye el esqueleto 3D de un jugador en el instante dado.
 * Muñeco articulado con volumen y ropa deportiva:
 *   · piernas: pernera de pantalón corto, muslo y pantorrilla, rodilla, calcetín,
 *     bota con suela;
 *   · tronco en dos piezas (abdomen + pecho), cinturón, banderas con pinza;
 *   · brazos: hombrera, manga corta, bíceps, codo, antebrazo y mano;
 *   · cuello, cabeza, orejas, pelo/casco… (la cara y el pelo los pinta el visor).
 *
 * @param {object} o
 *   x, z        posición en el campo (yardas)
 *   heading     hacia dónde mira (rad; 0 = +z)
 *   phase       fase de la zancada (rad)
 *   speed       velocidad (yd/s)
 *   scale       tamaño (1 = normal)
 *   build       1 = constitución normal; >1 más corpulento
 *   height      1 = estatura normal
 *   pose        'auto' | 'throw' | 'catch' | 'idle'
 * @returns {{parts: Array, spheres: Array, head: object, label: object}}
 */
export function buildRig(o = {}) {
  const x = o.x || 0;
  const z = o.z || 0;
  const heading = o.heading || 0;
  const phase = o.phase || 0;
  const speed = Math.max(0, o.speed || 0);
  const scale = clamp(o.scale || 1, 0.6, 1.6);
  const B = clamp(o.build || 1, 0.8, 1.32); // constitución (ancho)
  const altura = clamp(o.height || 1, 0.9, 1.12);
  const pose = o.pose || 'auto';
  const h = RIG_H * scale * altura;

  const s = clamp(speed / 7.5, 0, 1.35); // intensidad de carrera
  const corriendo = speed > 0.55;
  const A = 0.78 * Math.max(0.3, s); // amplitud del muslo

  // --- proporciones (fracciones de h) ---
  const hipY = 0.505;
  const hipX = 0.08;
  const shoulderY = 0.815;
  const shoulderX = 0.166;
  const chestY = 0.69; // final del abdomen / base del pecho
  const thigh = 0.24;
  const shin = 0.235;
  const footLen = 0.135;
  const upperArm = 0.165;
  const forearm = 0.16;
  const headR = 0.086;
  const headY = 0.928;

  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);
  // transforma coordenadas locales (x derecha, y arriba, z al frente) a mundo
  const W = (lx, ly, lz) => ({
    x: x + (lx * cosH + lz * sinH) * h,
    y: ly * h,
    z: z + (-lx * sinH + lz * cosH) * h,
  });

  // Inclinación del tronco hacia delante (solo parte alta).
  const lean = corriendo ? 0.07 + 0.2 * s : 0.02;
  const leanZ = (ly) => (ly > hipY ? (ly - hipY) * lean : 0);

  const parts = [];
  const spheres = [];
  const add = (a, b, w, colorKey, kind) => {
    parts.push({ a: W(...a), b: W(...b), w: w * B * h, colorKey, kind });
  };
  const ball = (c, r, colorKey, kind = 'joint') => {
    spheres.push({ c: W(...c), r: r * B * h, colorKey, kind });
  };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // --- piernas -------------------------------------------------------------
  for (const side of [-1, 1]) {
    const ph = side < 0 ? phase : phase + Math.PI;
    let theta; // ángulo del muslo desde la vertical, + hacia delante
    let bend; // flexión de rodilla (rad)
    let spread = 0;
    if (corriendo) {
      theta = A * Math.sin(ph);
      bend = 0.18 + 1.05 * clamp(0.5 - 0.5 * Math.sin(ph - 0.35), 0, 1) * (0.45 + 0.55 * Math.min(1, s));
      spread = 0.02;
    } else if (pose === 'throw') {
      theta = side > 0 ? 0.18 : -0.12;
      bend = side > 0 ? 0.3 : 0.45;
      spread = 0.09;
    } else if (pose === 'catch') {
      theta = side > 0 ? 0.42 : 0.3;
      bend = 0.5;
      spread = 0.08;
    } else {
      theta = side > 0 ? 0.05 : -0.02;
      bend = 0.1;
      spread = 0.075;
    }
    const hx = side * (hipX + spread);
    const hip = [hx, hipY, 0];
    const knee = [hx, hipY - Math.cos(theta) * thigh, Math.sin(theta) * thigh];
    const shinA = theta - bend;
    const ankle = [hx, knee[1] - Math.cos(shinA) * shin, knee[2] + Math.sin(shinA) * shin];
    if (ankle[1] < 0.05) ankle[1] = 0.05;
    let toe;
    // El pie sigue la dirección de la espinilla + el impulso hacia delante: al
    // levantar el talón (pierna doblada atrás) la bota apunta hacia abajo/atrás
    // en vez de quedarse siempre horizontal como un patín.
    {
      const sy = ankle[1] - knee[1];
      const sz = ankle[2] - knee[2];
      const sl = Math.hypot(sy, sz) || 1;
      let fy = (0.9 * sy) / sl;
      let fz = 0.72 + (0.9 * sz) / sl;
      const fl = Math.hypot(fy, fz) || 1;
      fy /= fl;
      fz /= fl;
      toe = [
        hx * 0.94,
        Math.max(0.022, ankle[1] + fy * footLen),
        ankle[2] + fz * footLen,
      ];
    }

    const hem = lerp3(hip, knee, 0.62); // bajo del pantalón corto
    const calf = lerp3(knee, ankle, 0.4); // inicio del calcetín
    add(hip, hem, 0.168, 'shorts', 'leg'); // pernera
    add(hem, knee, 0.124, 'skin', 'leg'); // muslo
    add(knee, calf, 0.116, 'skin', 'leg'); // pantorrilla
    add(calf, ankle, 0.102, 'sock', 'sock'); // calcetín
    add(ankle, toe, 0.1, 'shoe', 'foot'); // bota
    ball(knee, 0.056, 'skin', 'knee');
    ball(ankle, 0.052, 'shoe', 'ankle');
  }

  // --- pelvis, pantalón y cinturón -------------------------------------------
  add([-hipX - 0.03, hipY - 0.04, 0], [hipX + 0.03, hipY + 0.02, 0], 0.258, 'shorts', 'hips');
  add([-hipX - 0.035, hipY + 0.04, 0], [hipX + 0.035, hipY + 0.04, 0], 0.055, 'belt', 'belt');

  // --- tronco en dos piezas (abdomen + pecho) --------------------------------
  const hipC = [0, hipY + 0.03, 0];
  const chestC = [0, chestY, leanZ(chestY)];
  const shoulderC = [0, shoulderY, leanZ(shoulderY) * 1.02];
  add(hipC, chestC, 0.236, 'jersey', 'torso');
  add(chestC, shoulderC, 0.302, 'jersey', 'chest');
  // cuello
  add([0, shoulderY - 0.005, leanZ(shoulderY)], [0, shoulderY + 0.05, leanZ(shoulderY)], 0.078, 'skin', 'neck');

  // --- brazos ---------------------------------------------------------------
  for (const side of [-1, 1]) {
    let alpha; // ángulo del brazo desde abajo, + hacia delante
    let elbow;
    if (corriendo) {
      const ph = side < 0 ? phase + Math.PI : phase; // opuesto a la pierna del mismo lado
      alpha = 0.62 * Math.sin(ph) * (0.45 + 0.55 * Math.min(1, s));
      elbow = 1.25;
    } else if (pose === 'throw') {
      alpha = side > 0 ? 2.45 : 0.65;
      elbow = side > 0 ? 0.35 : 1.0;
    } else if (pose === 'catch') {
      alpha = 1.95;
      elbow = 0.45;
    } else {
      alpha = side * 0.1;
      elbow = 0.18;
    }
    const sx = side * shoulderX;
    const sy = shoulderY - 0.012;
    const sz = leanZ(sy);
    const shoulder = [sx, sy, sz];
    // hombrera (esfera de la manga)
    ball(shoulder, 0.058, 'jersey', 'shoulder');
    const elbowP = [
      sx + side * 0.026,
      sy - Math.cos(alpha) * upperArm,
      sz + Math.sin(alpha) * upperArm,
    ];
    const foreA = alpha + elbow;
    const hand = [
      elbowP[0] + side * 0.012,
      elbowP[1] - Math.cos(foreA) * forearm,
      elbowP[2] + Math.sin(foreA) * forearm,
    ];
    const sleeveEnd = lerp3(shoulder, elbowP, 0.5);
    add(shoulder, sleeveEnd, 0.112, 'jersey', 'sleeve'); // manga corta
    add(sleeveEnd, elbowP, 0.098, 'skin', 'arm'); // bíceps
    ball(elbowP, 0.046, 'skin', 'elbow');
    add(elbowP, hand, 0.088, 'skin', 'forearm');
    // mano
    add(
      hand,
      [hand[0], hand[1] - Math.cos(foreA) * 0.05, hand[2] + Math.sin(foreA) * 0.05],
      0.08,
      'skin',
      'hand'
    );
  }

  // --- cabeza ---------------------------------------------------------------
  const hk = headY;
  const headC = [0, hk, leanZ(hk) + 0.02];
  const headW = W(...headC);

  // --- banderas (flag football) con pinza ------------------------------------
  const flagSwing = corriendo ? Math.sin(phase * 2) * 0.035 : 0;
  for (const side of [-1, 1]) {
    const top = [side * (hipX + 0.055), hipY + 0.035, -0.03];
    const tip = [side * (hipX + 0.118 + flagSwing), hipY - 0.14, -0.095];
    ball(top, 0.034, 'belt', 'clip');
    add(top, tip, 0.06, 'flag', 'flag');
  }

  return {
    parts,
    spheres,
    head: { c: headW, r: headR * h },
    label: W(0, hk + headR + 0.5, leanZ(hk)),
    numberFront: W(0, 0.755, leanZ(0.755) + 0.09),
    numberBack: W(0, 0.755, leanZ(0.755) - 0.09),
    forward: { x: sinH, z: cosH },
    top: W(0, hk + headR, 0),
    ground: { x, z },
    height: h,
    scale,
    build: B,
  };
}

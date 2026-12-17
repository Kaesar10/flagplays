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
import { throwerOf } from './model.js';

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
    return {
      x: tr.xs[lo] + (tr.xs[hi] - tr.xs[lo]) * f,
      z: tr.zs[lo] + (tr.zs[hi] - tr.zs[lo]) * f,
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

  // --- balón: tramos en el aire y en mano ---------------------------------
  const ballFrames = frames
    .map((f, i) => (f.ball ? { i, t: f.t, x: f.ball.x, z: f.ball.y, inAir: !!f.ball.inAir } : null))
    .filter(Boolean);
  const airFrames = ballFrames.filter((b) => b.inAir);
  const flightStart = airFrames.length ? airFrames[0] : null;
  const flightEnd = airFrames.length ? airFrames[airFrames.length - 1] : null;
  const qb = throwerOf(play);
  const targetId = outcome?.targetId || play?.ball?.targetId || null;

  function ballInfo(t) {
    if (!ballFrames.length) return null;
    const first = ballFrames[0];
    const last = ballFrames[ballFrames.length - 1];
    const held = { visible: true, inAir: false, held: true };
    if (t <= first.t) {
      const qbPos = qb ? posAt(qb.id, t) : { x: first.x, z: first.z };
      return { ...held, x: qbPos.x, z: qbPos.z, y: 1.12 };
    }
    if (t >= last.t) {
      const res = outcome?.result || '';
      const onGround = res === 'incomplete' || res === 'sack' || res === 'covered';
      const recPos = targetId ? posAt(targetId, t) : null;
      return {
        visible: true,
        inAir: false,
        held: !onGround,
        x: recPos ? recPos.x : last.x,
        z: recPos ? recPos.z : last.z,
        y: onGround ? 0.12 : 1.18,
      };
    }
    // dentro del tramo con balón: interpolar x/z entre frames con balón
    let lo = 0;
    let hi = ballFrames.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ballFrames[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = ballFrames[lo];
    const b = ballFrames[hi];
    const f = clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1);
    const x = a.x + (b.x - a.x) * f;
    const z = a.z + (b.z - a.z) * f;
    const enVuelo = !!(flightStart && flightEnd && t >= flightStart.t && t <= flightEnd.t && flightEnd.t > flightStart.t);
    let y;
    if (enVuelo) {
      const u = clamp((t - flightStart.t) / Math.max(1e-4, flightEnd.t - flightStart.t), 0, 1);
      // parábola: sale a la altura del hombro y llega a las manos
      y = 1.55 + (1.25 - 1.55) * u + 1.35 * 4 * u * (1 - u);
    } else {
      y = t < (flightStart?.t ?? Infinity) ? 1.12 : 1.15;
    }
    return { visible: true, inAir: enVuelo, held: !enVuelo, x, z, y };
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
    out.ball = ballInfo(time);
    return out;
  }

  // Instantes clave para las poses (lanzar / recibir).
  const releaseAt = flightStart ? flightStart.t : Number(play?.ball?.releaseAt ?? 0.9);
  const catchAt = flightEnd && flightEnd.t > releaseAt ? flightEnd.t : null;

  return {
    duration,
    frames,
    players,
    outcome,
    tracks,
    sample,
    posAt,
    ballInfo,
    meta: { releaseAt, catchAt, throwerId: qb?.id || null, targetId },
  };
}

// ---------------------------------------------------------------------------
// Muñeco articulado (monigote con volumen)
// ---------------------------------------------------------------------------

/** Altura del muñeco en yardas (~1,80 m). */
export const RIG_H = 1.97;

/**
 * Construye el esqueleto 3D de un jugador en el instante dado.
 *
 * @param {object} o
 *   x, z        posición en el campo (yardas)
 *   heading     hacia dónde mira (rad; 0 = +z)
 *   phase       fase de la zancada (rad)
 *   speed       velocidad (yd/s)
 *   scale       tamaño (1 = normal)
 *   pose        'auto' | 'throw' | 'catch' | 'idle'
 * @returns {{parts: Array, head: object, label: object}}
 */
export function buildRig(o = {}) {
  const x = o.x || 0;
  const z = o.z || 0;
  const heading = o.heading || 0;
  const phase = o.phase || 0;
  const speed = Math.max(0, o.speed || 0);
  const scale = clamp(o.scale || 1, 0.6, 1.6);
  const pose = o.pose || 'auto';
  const h = RIG_H * scale;

  const s = clamp(speed / 7.5, 0, 1.35); // intensidad de carrera
  const corriendo = speed > 0.55;
  const A = 0.78 * Math.max(0.3, s); // amplitud del muslo

  // --- proporciones (fracciones de h) ---
  const hipY = 0.5;
  const hipX = 0.082;
  const shoulderY = 0.815;
  const shoulderX = 0.166;
  const thigh = 0.235;
  const shin = 0.23;
  const footLen = 0.125;
  const upperArm = 0.165;
  const forearm = 0.16;
  const headR = 0.082;
  const headY = 0.925;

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
  const add = (a, b, w, colorKey, kind) => {
    parts.push({ a: W(...a), b: W(...b), w: w * h, colorKey, kind });
  };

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
      // de pie: piernas algo separadas y rodillas suaves
      theta = side > 0 ? 0.05 : -0.02;
      bend = 0.1;
      spread = 0.075;
    }
    const hx = side * (hipX + spread);
    const hip = [hx, hipY, 0];
    const knee = [
      hx,
      hipY - Math.cos(theta) * thigh,
      Math.sin(theta) * thigh,
    ];
    const shinA = theta - bend;
    const ankle = [
      hx,
      knee[1] - Math.cos(shinA) * shin,
      knee[2] + Math.sin(shinA) * shin,
    ];
    // el pie no debe hundirse: se levanta el tobillo si hace falta
    if (ankle[1] < 0.035) ankle[1] = 0.035;
    const toe = [hx * 0.9, Math.max(0.01, ankle[1] - 0.02), ankle[2] + footLen];
    add(hip, knee, 0.135, 'pants', 'leg');
    add(knee, ankle, 0.1, 'pants', 'leg');
    add(ankle, toe, 0.078, 'shoe', 'foot');
  }

  // --- pelvis / pantalón -----------------------------------------------------
  add([-hipX - 0.02, hipY - 0.035, 0], [hipX + 0.02, hipY + 0.01, 0], 0.235, 'pants', 'hips');

  // --- tronco ---------------------------------------------------------------
  const hipC = [0, hipY + 0.02, 0];
  const shoulderC = [0, shoulderY, leanZ(shoulderY) * 1.02];
  add(hipC, shoulderC, 0.252, 'jersey', 'torso');
  // cuello
  add([0, shoulderY - 0.01, leanZ(shoulderY)], [0, shoulderY + 0.035, leanZ(shoulderY)], 0.075, 'skin', 'neck');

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
    const sy = shoulderY - 0.015;
    const sz = leanZ(sy);
    const shoulder = [sx, sy, sz];
    const elbowP = [
      sx + side * 0.03,
      sy - Math.cos(alpha) * upperArm,
      sz + Math.sin(alpha) * upperArm,
    ];
    const foreA = alpha + elbow;
    const hand = [
      elbowP[0] + side * 0.012,
      elbowP[1] - Math.cos(foreA) * forearm,
      elbowP[2] + Math.sin(foreA) * forearm,
    ];
    add(shoulder, elbowP, 0.095, 'jersey', 'arm');
    add(elbowP, hand, 0.078, 'skin', 'forearm');
  }

  // --- cabeza ---------------------------------------------------------------
  const hk = headY;
  const headC = [0, hk, leanZ(hk) + 0.015];
  const headW = W(...headC);

  // --- banderas (flag football) --------------------------------------------
  const flagSwing = corriendo ? Math.sin(phase * 2) * 0.03 : 0;
  add(
    [hipX + 0.05, hipY - 0.005, -0.03],
    [hipX + 0.095 + flagSwing, hipY - 0.13, -0.075],
    0.05,
    'flag',
    'flag'
  );
  add(
    [-hipX - 0.05, hipY - 0.005, -0.03],
    [-hipX - 0.095 - flagSwing, hipY - 0.13, -0.075],
    0.05,
    'flag',
    'flag'
  );

  return {
    parts,
    head: { c: headW, r: headR * h, colorKey: 'skin' },
    label: W(0, hk + headR + 0.42, leanZ(hk)),
    top: W(0, hk + headR, 0),
    ground: { x, z },
    height: h,
    scale,
  };
}

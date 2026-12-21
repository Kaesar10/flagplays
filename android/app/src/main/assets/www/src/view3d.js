// ============================================================================
// FlagPlays — visor 3D de la jugada.
//
// Dibuja el campo en perspectiva real sobre un <canvas> 2D (sin dependencias,
// funciona sin GPU/WebGL en WebView2 y Android) con:
//   · monigotes articulados (tronco, cabeza, brazos y piernas) con ciclo de
//     carrera según la velocidad real, orientación, banderas y poses de
//     lanzar / recibir;
//   · el balón volando en parábola hasta las manos del receptor;
//   · rutas dibujadas sobre el césped, sombras, líneas, números y end zone;
//   · cámara orbital (arrastrar / rueda) con presets TV · Aérea · QB · Lateral;
//   · reproducción con línea de tiempo, velocidad, bucle y pantalla completa.
//
// La parte de matemáticas vive en view3d-math.js (pura, testeable en Node).
// ============================================================================
import { h, toast } from './ui.js';
import { icon } from './icons.js';
import { getActiveAppearance } from './renderer.js';
import {
  normalizeAppearance,
  resolveTheme,
  resolvePlayerVisual,
  resolveRouteStyle,
  mixHex,
} from './appearance.js';
import { startPos } from './model.js';
import { smoothChain } from './route-geom.js';
import {
  createSampler,
  makeCamera,
  projectPoint,
  projectPoly,
  projectLine,
  fieldExtents,
  buildRig,
} from './view3d-math.js';

// ---------------------------------------------------------------------------
// Paleta del estadio
// ---------------------------------------------------------------------------
const PAL = {
  bgTop: '#040d09',
  bgMid: '#07150e',
  bgBottom: '#020705',
  apron: '#0c3b25',
  apronEdge: '#0a2e1d',
  turfA: '#1e7f49',
  turfB: '#196e3f',
  endA: '#0f5a37',
  endB: '#0c4a2d',
  line: 'rgba(236,255,243,0.78)',
  lineSoft: 'rgba(236,255,243,0.28)',
  los: '#d6ff74',
  white: 'rgba(255,255,255,0.82)',
  shoe: '#0b1218',
  flag: '#ffd84d',
  ball: '#9a5320',
  ballLight: '#cf8a48',
  ballDark: '#4a250c',
  skins: ['#e9bd93', '#c98d61', '#8f5f42', '#f2cba8', '#a9704c', '#d7a276'],
  caps: ['#1c2d3a', '#b23a2e', '#2f5d3f', '#3b2f63', '#7a5a1f', '#0f4c5c', '#3a3f45'],
  bands: ['#c8f169', '#ffd84d', '#ffffff', '#ff8a6a', '#7ad7ff'],
  hair: ['#2a1c12', '#1a1410', '#3b2818', '#14110f', '#4a3320'],
};

// Caché de colores derivados (aclarado / oscurecido)
const toneCache = new Map();
function tone(hex, amt) {
  const key = `${hex}|${amt}`;
  let v = toneCache.get(key);
  if (v) return v;
  try {
    v = mixHex(hex, amt >= 0 ? '#ffffff' : '#000000', Math.abs(amt));
  } catch {
    v = hex;
  }
  if (!/^#[0-9a-f]{6}$/i.test(v)) v = hex;
  toneCache.set(key, v);
  return v;
}

function hashStr(s) {
  let hsh = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    hsh ^= s.charCodeAt(i);
    hsh = Math.imul(hsh, 16777619);
  }
  return Math.abs(hsh);
}

// ---------------------------------------------------------------------------
// Paleta de cada jugador (colores resueltos una vez)
// ---------------------------------------------------------------------------
function complexionDe(role) {
  return { c: 1.13, te: 1.08, dl: 1.1, qb: 0.99, rb: 0.98, lb: 1.0, wr: 0.94, db: 0.93 }[role] || 1;
}

function buildPalette(play, appearance, theme) {
  const map = new Map();
  for (const p of play.players || []) {
    if (!p || !p.id) continue;
    let vis;
    try {
      vis = resolvePlayerVisual(p, appearance, theme);
    } catch {
      vis = { fill: p.team === 'defense' ? '#ff7a5c' : '#f0fbf4', ink: '#08120c', size: 1 };
    }
    const fill = /^#[0-9a-f]{6}$/i.test(vis.fill || '') ? vis.fill : p.team === 'defense' ? '#ff7a5c' : '#f0fbf4';
    const hj = hashStr(p.id + p.label);
    const esDef = p.team === 'defense';
    // Constitución según la posición (el center es más corpulento que un WR).
    const base = complexionDe(p.role);
    const build = base * (0.96 + ((hj >> 5) % 9) * 0.01);
    const height = 0.975 + ((hj >> 11) % 7) * 0.008;
    const hairStyle = hj % 6;
    map.set(p.id, {
      jersey: fill,
      fill,
      ink: vis.ink || '#08120c',
      shorts: tone(fill, esDef ? -0.76 : -0.82),
      pants: tone(fill, esDef ? -0.76 : -0.82),
      sock: esDef ? '#eef3f1' : '#f4faf7',
      belt: '#0e161d',
      shoe: '#121a20',
      sole: '#e8eef0',
      cap: PAL.caps[(hj >> 2) % PAL.caps.length],
      band: PAL.bands[(hj >> 4) % PAL.bands.length],
      skin: PAL.skins[hj % PAL.skins.length],
      hair: PAL.hair[(hj >> 3) % PAL.hair.length],
      flag: PAL.flag,
      scale: 0.9 + Math.max(-0.3, Math.min(0.4, ((Number(vis.size) || 1) - 1) * 0.45)),
      isDefense: esDef,
      dot: fill,
      build,
      height,
      hairStyle,
      beard: ((hj >> 7) % 4) === 0,
    });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Rutas sobre el césped
// ---------------------------------------------------------------------------
function buildRouteLines(play, appearance, theme) {
  const out = [];
  for (const p of play.players || []) {
    if (!p || !p.id) continue;
    let rc = null;
    try {
      rc = resolveRouteStyle(p, appearance, p.team === 'defense').color;
    } catch {
      rc = null;
    }
    const color = rc || (p.team === 'defense' ? theme.defRoute : theme.route) || '#ffffff';
    if (Array.isArray(p.motion) && p.motion.length) {
      // mismo trazo que el diagrama (curvas suaves incluidas)
      out.push({ color, dashed: true, pts: smoothChain(p.pos, p.motion).map((q) => ({ x: q.x, y: 0.035, z: q.y })) });
    }
    if (Array.isArray(p.path) && p.path.length) {
      const ini = startPos(p);
      out.push({
        color,
        dashed: false,
        pts: smoothChain(ini, p.path).map((q) => ({ x: q.x, y: 0.04, z: q.y })),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Primitivas de dibujo
// ---------------------------------------------------------------------------
function fillPoly(ctx, pts, color) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function strokePath(ctx, pts, color, width, dash = null) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

/** Texto tumbado sobre el césped, transformado al plano del campo. */
function groundText(ctx, cam, W, H, text, o) {
  const { x, z, size = 1.4, color = PAL.white, weight = 700, align = 'center' } = o;
  const y0 = 0.02;
  // Orientación «billboard» tumbada: la derecha del texto sigue la derecha de
  // la cámara y su parte de arriba apunta al fondo de la pantalla. Así se lee
  // bien desde cualquier ángulo de cámara y no sale espejado.
  let rx = cam.right.x;
  let rz = cam.right.z;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  let fx = cam.f.x;
  let fz = cam.f.z;
  const fl = Math.hypot(fx, fz) || 1;
  fx /= fl;
  fz /= fl;
  const p0 = projectPoint(cam, { x, y: y0, z }, W, H);
  const pX = projectPoint(cam, { x: x + rx, y: y0, z: z + rz }, W, H);
  const pF = projectPoint(cam, { x: x + fx, y: y0, z: z + fz }, W, H);
  if (!p0.visible || !pX.visible || !pF.visible) return;
  ctx.save();
  ctx.translate(p0.x, p0.y);
  // +x del texto → derecha de la cámara; +y (abajo) → hacia la cámara
  ctx.transform(pX.x - p0.x, pX.y - p0.y, p0.x - pF.x, p0.y - pF.y, 0, 0);
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, -apple-system, Roboto, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawField(ctx, cam, W, H, fld, metrics) {
  const { width: fw, depth, ez, behind, half } = fld;

  // Cielo / fuera del campo (degradado oscuro de estadio)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, PAL.bgTop);
  bg.addColorStop(0.45, PAL.bgMid);
  bg.addColorStop(1, PAL.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Césped exterior
  fillPoly(
    ctx,
    projectPoly(
      cam,
      [
        { x: -half - 12, y: 0, z: -behind - 12 },
        { x: half + 12, y: 0, z: -behind - 12 },
        { x: half + 12, y: 0, z: depth + 9 },
        { x: -half - 12, y: 0, z: depth + 9 },
      ],
      W,
      H
    ),
    PAL.apron
  );

  // Franjas de césped cada 5 yardas (desde la línea de fondo hasta la goal line)
  const finCampo = depth - ez;
  let z = -behind;
  let i = 0;
  while (z < finCampo - 0.01) {
    const z1 = Math.min(finCampo, z + 5);
    const quad = projectPoly(
      cam,
      [
        { x: -half, y: 0, z },
        { x: half, y: 0, z },
        { x: half, y: 0, z: z1 },
        { x: -half, y: 0, z: z1 },
      ],
      W,
      H
    );
    if (quad) fillPoly(ctx, quad, i % 2 === 0 ? PAL.turfA : PAL.turfB);
    z = z1;
    i += 1;
  }

  // End zone
  const ezQuad = projectPoly(
    cam,
    [
      { x: -half, y: 0, z: finCampo },
      { x: half, y: 0, z: finCampo },
      { x: half, y: 0, z: depth },
      { x: -half, y: 0, z: depth },
    ],
    W,
    H
  );
  if (ezQuad) fillPoly(ctx, ezQuad, PAL.endA);

  // Líneas largas (bandas): se dibujan como rayas
  const anchoLinea = Math.max(1, 0.11 * metrics.pxPerYd);
  const larga = (x, color = PAL.line, w = anchoLinea) => {
    const tramos = projectLine(
      cam,
      [
        { x, y: 0.012, z: -behind },
        { x, y: 0.012, z: depth },
      ],
      W,
      H
    );
    for (const t of tramos) strokePath(ctx, t, color, w);
  };
  const ancha = (zz, color = PAL.line, w = anchoLinea) => {
    const tramos = projectLine(
      cam,
      [
        { x: -half, y: 0.012, z: zz },
        { x: half, y: 0.012, z: zz },
      ],
      W,
      H
    );
    for (const t of tramos) strokePath(ctx, t, color, w);
  };

  larga(-half);
  larga(half);
  ancha(depth);
  ancha(finCampo);

  // Líneas de yarda cada 5
  for (let zz = 0; zz <= finCampo + 0.01; zz += 5) {
    ancha(zz, zz === finCampo ? PAL.line : 'rgba(236,255,243,0.55)', anchoLinea * 0.9);
  }

  // Marca de la línea de scrimmage (LOS)
  ancha(0, PAL.los, Math.max(1.6, anchoLinea * 1.7));

  // Hash marks cada yarda
  for (let zz = 1; zz < finCampo; zz += 1) {
    if (zz % 5 === 0) continue;
    for (const hx of [-half + 3.2, half - 3.2]) {
      const tramos = projectLine(
        cam,
        [
          { x: hx - 0.42, y: 0.012, z: zz },
          { x: hx + 0.42, y: 0.012, z: zz },
        ],
        W,
        H
      );
      for (const t of tramos) strokePath(ctx, t, PAL.lineSoft, Math.max(1, anchoLinea * 0.8));
    }
  }

  // Números de yarda
  for (let zz = 5; zz <= finCampo - 2.5; zz += 5) {
    for (const lado of [-1, 1]) {
      groundText(ctx, cam, W, H, String(zz), {
        x: lado * (half - 2.1),
        z: zz,
        size: 1.45,
        color: 'rgba(236,255,243,0.72)',
        weight: 800,
      });
    }
  }

  // Rótulo de la end zone
  groundText(ctx, cam, W, H, 'TOUCHDOWN', {
    x: 0,
    z: finCampo + ez / 2,
    size: 1.9,
    color: 'rgba(236,255,243,0.3)',
    weight: 800,
  });
  groundText(ctx, cam, W, H, 'END ZONE', {
    x: 0,
    z: finCampo + ez / 2 + 3.2,
    size: 1.15,
    color: 'rgba(236,255,243,0.22)',
    weight: 700,
  });
}

function drawRoutes(ctx, cam, W, H, routes, metrics) {
  const baseW = Math.max(1.2, 0.13 * metrics.pxPerYd);
  for (const r of routes) {
    const tramos = projectLine(cam, r.pts, W, H);
    for (const t of tramos) {
      strokePath(ctx, t, r.color, r.dashed ? baseW * 0.8 : baseW, r.dashed ? [baseW * 2.2, baseW * 2.4] : null);
    }
    // punta de flecha al final de la ruta
    if (!r.dashed && tramos.length) {
      const ult = tramos[tramos.length - 1];
      if (ult.length >= 2) {
        const a = ult[ult.length - 2];
        const b = ult[ult.length - 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const L = baseW * 3.4;
        ctx.save();
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - Math.cos(ang - 0.42) * L, b.y - Math.sin(ang - 0.42) * L);
        ctx.lineTo(b.x - Math.cos(ang + 0.42) * L, b.y - Math.sin(ang + 0.42) * L);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/** Línea de puntitos del pase: arco 3D desde la salida hasta la recepción. */
function drawPassTrails(ctx, cam, W, H, sampler, metrics) {
  const vuelos = sampler.flights || [];
  if (!vuelos.length) return;
  const N = 28;
  const ancho = Math.max(2, 0.11 * metrics.pxPerYd);
  for (const f of vuelos) {
    const pts = [];
    for (let i = 0; i <= N; i += 1) {
      const u = i / N;
      pts.push({
        x: f.x0 + (f.x1 - f.x0) * u,
        y: 1.55 + (1.25 - 1.55) * u + (f.apex || 0.8) * 4 * u * (1 - u),
        z: f.z0 + (f.z1 - f.z0) * u,
      });
    }
    const tramos = projectLine(cam, pts, W, H);
    for (const t of tramos) {
      // puntos redondos: trazo discontinuo con guiones mínimos y extremos redondos
      strokePath(ctx, t, 'rgba(255,240,196,0.92)', ancho, [0.01, ancho * 3.2]);
    }
    // punta de flecha al final del pase
    if (tramos.length) {
      const ult = tramos[tramos.length - 1];
      if (ult.length >= 2) {
        const a = ult[ult.length - 2];
        const b = ult[ult.length - 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const L = ancho * 4.6;
        ctx.save();
        ctx.fillStyle = 'rgba(255,240,196,0.95)';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - Math.cos(ang - 0.4) * L, b.y - Math.sin(ang - 0.4) * L);
        ctx.lineTo(b.x - Math.cos(ang + 0.4) * L, b.y - Math.sin(ang + 0.4) * L);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

function drawShadow(ctx, cam, W, H, x, z, radioYd, alpha = 0.5) {
  const c = projectPoint(cam, { x, y: 0.012, z }, W, H);
  const cx = projectPoint(cam, { x: x + radioYd, y: 0.012, z }, W, H);
  const cz = projectPoint(cam, { x, y: 0.012, z: z + radioYd }, W, H);
  if (!c.visible || !cx.visible || !cz.visible) return;
  const rx = Math.max(1, Math.hypot(cx.x - c.x, cx.y - c.y));
  const rz = Math.max(1, Math.hypot(cz.x - c.x, cz.y - c.y));
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(1, rz / rx);
  const g = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${alpha})`);
  g.addColorStop(0.65, `rgba(0,0,0,${alpha * 0.55})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Color de una pieza del muñeco a partir de la paleta del jugador. */
function colorDe(pal, key) {
  if (key === 'skin') return pal.skin;
  if (key === 'flag') return pal.flag;
  if (key === 'hair') return pal.hair;
  return pal[key] || pal.jersey;
}

/** Cápsula con sombreado cilíndrico: luz desde arriba-izquierda. */
function drawCapsule(ctx, cam, W, H, a, b, wYd, color) {
  const pa = projectPoint(cam, a, W, H);
  const pb = projectPoint(cam, b, W, H);
  if (!pa.visible || !pb.visible) return;
  const depth = Math.max(0.5, (pa.depth + pb.depth) / 2);
  const wpx = Math.max(1.1, (wYd * pa.focal) / depth);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const len = Math.hypot(dx, dy) || 1;
  let px = -dy / len;
  let py = dx / len;
  // +perp siempre hacia la luz (arriba-izquierda de la pantalla)
  if (px * -0.62 + py * -0.78 < 0) {
    px = -px;
    py = -py;
  }
  const mx = (pa.x + pb.x) / 2;
  const my = (pa.y + pb.y) / 2;
  const g = ctx.createLinearGradient(
    mx - px * wpx * 0.5,
    my - py * wpx * 0.5,
    mx + px * wpx * 0.5,
    my + py * wpx * 0.5
  );
  g.addColorStop(0, tone(color, -0.55));
  g.addColorStop(0.16, tone(color, -0.28));
  g.addColorStop(0.42, color);
  g.addColorStop(0.68, tone(color, 0.26));
  g.addColorStop(0.86, tone(color, 0.44));
  g.addColorStop(1, tone(color, 0.06));
  ctx.lineCap = 'round';
  // contorno oscuro fino (silueta)
  ctx.strokeStyle = tone(color, -0.78);
  ctx.lineWidth = wpx + Math.max(1, wpx * 0.07);
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  ctx.lineTo(pb.x, pb.y);
  ctx.stroke();
  // cuerpo sombreado
  ctx.strokeStyle = g;
  ctx.lineWidth = wpx;
  ctx.beginPath();
  ctx.moveTo(pa.x, pa.y);
  ctx.lineTo(pb.x, pb.y);
  ctx.stroke();
}

/** Esfera sombreada (hombros, codos, rodillas…). */
function drawSphere(ctx, cam, W, H, c, rYd, color) {
  const p = projectPoint(cam, c, W, H);
  if (!p.visible) return;
  const r = Math.max(1.2, (rYd * p.focal) / Math.max(0.5, p.depth));
  const g = ctx.createRadialGradient(p.x - r * 0.36, p.y - r * 0.4, r * 0.08, p.x, p.y, r * 1.05);
  g.addColorStop(0, tone(color, 0.42));
  g.addColorStop(0.45, color);
  g.addColorStop(0.85, tone(color, -0.36));
  g.addColorStop(1, tone(color, -0.58));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.05, 0, Math.PI * 2);
  ctx.fill();
}

/** Cabeza con orejas, pelo/casco, cinta y cara (si mira a la cámara). */
function drawHead(ctx, cam, W, H, rig, pal) {
  const pc = projectPoint(cam, rig.head.c, W, H);
  if (!pc.visible) return;
  const r = Math.max(2.4, (rig.head.r * pc.focal) / Math.max(0.5, pc.depth));
  const gx = rig.ground?.x ?? 0;
  const gz = rig.ground?.z ?? 0;
  const ex = cam.eye.x - gx;
  const ez = cam.eye.z - gz;
  const el = Math.hypot(ex, ez) || 1;
  const mira = rig.forward ? (rig.forward.x * ex + rig.forward.z * ez) / el : 0;
  const style = pal.hairStyle || 0;
  const hair = pal.hair;

  // pelo largo / afro: volumen detrás de la cabeza
  if (style === 4) {
    ctx.fillStyle = tone(hair, -0.15);
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y - r * 0.12, r * 1.18, r * 1.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // orejas
  ctx.fillStyle = tone(pal.skin, -0.22);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(pc.x + side * r * 0.86, pc.y + r * 0.1, r * 0.22, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // cabeza (óvalo con luz)
  const g = ctx.createRadialGradient(pc.x - r * 0.34, pc.y - r * 0.42, r * 0.12, pc.x, pc.y, r * 1.15);
  g.addColorStop(0, tone(pal.skin, 0.32));
  g.addColorStop(0.5, pal.skin);
  g.addColorStop(0.88, tone(pal.skin, -0.26));
  g.addColorStop(1, tone(pal.skin, -0.46));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(pc.x, pc.y, r * 0.88, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();

  // pelo / casco / cinta
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pc.x, pc.y, r * 0.88, r * 1.05, 0, 0, Math.PI * 2);
  ctx.clip();
  if (style === 0 || style === 5) {
    // corto
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y - r * 0.62, r * 1.02, r * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 1) {
    // rapado
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y - r * 0.7, r * 0.98, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 2) {
    // rizos
    ctx.fillStyle = hair;
    for (const [ox, oy, rr] of [
      [-0.62, -0.5, 0.42],
      [-0.2, -0.82, 0.46],
      [0.3, -0.84, 0.44],
      [0.66, -0.46, 0.4],
      [0.0, -0.4, 0.52],
    ]) {
      ctx.beginPath();
      ctx.arc(pc.x + ox * r, pc.y + oy * r, rr * r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 3) {
    // gorra
    ctx.fillStyle = pal.cap;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y - r * 0.42, r * 1.02, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tone(pal.cap, -0.22);
    ctx.beginPath();
    ctx.ellipse(pc.x + (mira >= 0 ? r * 0.1 : -r * 0.1), pc.y - r * 0.3, r * 1.12, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // melena: también tapa la nuca
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y + r * 0.05, r * 0.95, r * 1.0, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // de espaldas el pelo cubre la nuca
  if (mira < -0.25 && style !== 3) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(pc.x, pc.y + r * 0.12, r * 0.92, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // cinta del pelo
  if (style === 5) {
    ctx.fillStyle = pal.band;
    ctx.fillRect(pc.x - r, pc.y - r * 0.5, r * 2, r * 0.26);
  }
  ctx.restore();

  if (r < 4.5) return;

  if (mira > 0.3) {
    // cejas
    ctx.strokeStyle = tone(hair, 0.1);
    ctx.lineWidth = Math.max(0.8, r * 0.085);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(pc.x + side * r * 0.52, pc.y - r * 0.02);
      ctx.lineTo(pc.x + side * r * 0.16, pc.y - r * 0.08);
      ctx.stroke();
    }
    // ojos: blanco + pupila
    for (const side of [-1, 1]) {
      ctx.fillStyle = 'rgba(250,250,246,0.92)';
      ctx.beginPath();
      ctx.ellipse(pc.x + side * r * 0.3, pc.y + r * 0.14, r * 0.15, r * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b1512';
      ctx.beginPath();
      ctx.arc(pc.x + side * r * 0.3, pc.y + r * 0.14, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
    // nariz
    ctx.strokeStyle = tone(pal.skin, -0.36);
    ctx.lineWidth = Math.max(0.7, r * 0.07);
    ctx.beginPath();
    ctx.moveTo(pc.x + r * 0.02, pc.y + r * 0.2);
    ctx.lineTo(pc.x + r * 0.09, pc.y + r * 0.38);
    ctx.stroke();
    // boca
    ctx.strokeStyle = tone(pal.skin, -0.52);
    ctx.lineWidth = Math.max(0.8, r * 0.085);
    ctx.beginPath();
    ctx.moveTo(pc.x - r * 0.22, pc.y + r * 0.56);
    ctx.quadraticCurveTo(pc.x, pc.y + r * 0.68, pc.x + r * 0.22, pc.y + r * 0.56);
    ctx.stroke();
    // barba
    if (pal.beard) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(pc.x, pc.y, r * 0.88, r * 1.05, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = hair;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(pc.x, pc.y + r * 0.95, r * 0.92, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

/** Jugador completo: piezas sombreadas, cabeza y dorsal. */
function drawPlayer(ctx, cam, W, H, rig, pal, numberText = '') {
  const gx = rig.ground?.x ?? 0;
  const gz = rig.ground?.z ?? 0;
  const ex = cam.eye.x - gx;
  const ez = cam.eye.z - gz;
  const el = Math.hypot(ex, ez) || 1;
  const mira = rig.forward ? (rig.forward.x * ex + rig.forward.z * ez) / el : 0;

  // todas las piezas (cápsulas + esferas) ordenadas de lejos a cerca
  const items = [];
  for (const p of rig.parts) {
    const pa = projectPoint(cam, p.a, W, H);
    const pb = projectPoint(cam, p.b, W, H);
    if (!pa.visible || !pb.visible) continue;
    items.push({ tipo: 'cap', p, depth: (pa.depth + pb.depth) / 2 });
  }
  for (const sp of rig.spheres || []) {
    const pc = projectPoint(cam, sp.c, W, H);
    if (!pc.visible) continue;
    items.push({ tipo: 'sph', p: sp, depth: pc.depth });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) {
    if (it.tipo === 'sph') drawSphere(ctx, cam, W, H, it.p.c, it.p.r, colorDe(pal, it.p.colorKey));
    else drawCapsule(ctx, cam, W, H, it.p.a, it.p.b, it.p.w, colorDe(pal, it.p.colorKey));
  }

  drawHead(ctx, cam, W, H, rig, pal);

  // dorsal: pecho si mira a la cámara; espalda si está de espaldas
  if (numberText) {
    const anchor = mira >= -0.1 ? rig.numberFront : rig.numberBack;
    const np = projectPoint(cam, anchor, W, H);
    if (np.visible) {
      const fs = Math.max(5, Math.min(34, 0.3 * np.scale));
      if (fs >= 6) {
        ctx.save();
        ctx.font = `800 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.ink || '#08120c';
        ctx.globalAlpha = 0.94;
        ctx.fillText(numberText, np.x, np.y);
        ctx.restore();
      }
    }
  }
}

function drawLabel(ctx, cam, W, H, rig, text, color) {
  const p = projectPoint(cam, rig.label, W, H);
  if (!p.visible) return;
  const x = p.x;
  const y = p.y;
  if (x < -40 || x > W + 40 || y < -20 || y > H + 20) return;
  const fs = 12;
  ctx.save();
  ctx.font = `700 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`;
  const w = Math.max(22, ctx.measureText(text).width + 14);
  const hh = 19;
  const r = 9.5;
  const rx = x - w / 2;
  const ry = y - hh / 2;
  // fondo
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(rx, ry, w, hh, r) : ctx.rect(rx, ry, w, hh);
  ctx.fillStyle = 'rgba(4,14,10,0.82)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // texto
  ctx.fillStyle = '#f4fff9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}

function drawBall(ctx, cam, W, H, ball, time) {
  const p = projectPoint(cam, { x: ball.x, y: ball.y, z: ball.z }, W, H);
  if (!p.visible) return;
  const focal = p.focal;
  const depth = Math.max(0.6, p.depth);
  const rx = Math.max(3.6, (0.19 * focal) / depth);
  const ry = Math.max(2.4, (0.115 * focal) / depth);

  // sombra en el suelo (más pequeña y tenue cuanto más alto)
  const altura = Math.max(0, ball.y - 0.1);
  const sombra = clamp(1 - altura / 4, 0.3, 1);
  ctx.save();
  ctx.translate(p.x, p.y + (0.9 * focal * Math.max(0.3, altura)) / (depth * depth) * 2.2);
  ctx.globalAlpha = 0.42 * sombra;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * (0.7 + 0.5 * sombra), ry * (0.55 + 0.4 * sombra), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const giro = ball.inAir ? time * 12 : Math.sin(time * 2.2) * 0.12;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-0.45 + giro);
  // cuerpo
  const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
  g.addColorStop(0, PAL.ballLight);
  g.addColorStop(0.5, PAL.ball);
  g.addColorStop(1, PAL.ballDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // franja blanca de las puntas
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1, rx * 0.12);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.62, ry * 0.98, 0, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.62, ry * 0.98, 0, Math.PI - Math.PI * 0.42, Math.PI + Math.PI * 0.42);
  ctx.stroke();
  // cordones
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(0.8, rx * 0.08);
  ctx.beginPath();
  ctx.moveTo(-rx * 0.3, 0);
  ctx.lineTo(rx * 0.3, 0);
  ctx.stroke();
  for (const u of [-0.16, 0, 0.16]) {
    ctx.beginPath();
    ctx.moveTo(rx * u, -ry * 0.3);
    ctx.lineTo(rx * u, ry * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Cámaras
// ---------------------------------------------------------------------------
export const CAMERAS = [
  { id: 'tv', label: 'TV', yaw: 64, pitch: 22, dist: 21, ty: 1.0, tz: 1.5, fz: 0.45, focus: 'all' },
  { id: 'sky', label: 'Aérea', yaw: 0, pitch: 58, dist: 26, ty: 0, tz: 0, fz: 0.55, focus: 'all' },
  { id: 'qb', label: 'QB', yaw: 0, pitch: 15, dist: 13, ty: 1.15, tz: 5, fz: 4.8, focus: 'qb' },
  { id: 'side', label: 'Lateral', yaw: 88, pitch: 10, dist: 26, ty: 1.3, tz: 1.5, fz: 0.5, focus: 'all' },
];

const OUTCOMES = {
  touchdown: { label: 'TOUCHDOWN', cls: 'good' },
  catch: { label: 'COMPLETADO', cls: 'good' },
  covered: { label: 'CUBIERTO', cls: 'warn' },
  incomplete: { label: 'INCOMPLETO', cls: 'warn' },
  sack: { label: 'SACO', cls: 'bad' },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

// ---------------------------------------------------------------------------
// Estado de la escena + bucle de dibujo
// ---------------------------------------------------------------------------

/**
 * Crea el «motor» de un visor: muestrea la jugada, mantiene cámara y opciones
 * y sabe pintar un fotograma en un contexto 2D.
 */
export function createScene(play, opts = {}) {
  // Por defecto se representa la jugada tal como está diseñada (pase y receptor
  // elegidos); la lectura del QB queda para el modo Simular/análisis.
  const sampler = createSampler(play, { qbReads: opts.qbReads !== false, level: opts.level || 'rec' });
  const appearance = normalizeAppearance(opts.appearance || getActiveAppearance() || {});
  const theme = resolveTheme(appearance, 'editor');
  const fld = fieldExtents(play);
  const palette = buildPalette(play, appearance, theme);
  const routes = buildRouteLines(play, appearance, theme);
  const toneMaps = new Map();
  const toneMapFor = (hex) => {
    let m = toneMaps.get(hex);
    if (!m) {
      m = { shade: tone(hex, -0.42), light: tone(hex, 0.42) };
      toneMaps.set(hex, m);
    }
    return m;
  };

  const state = {
    sampler,
    multi: false,
    duration: sampler.duration,
    meta: sampler.meta,
    outcome: sampler.outcome,
    field: fld,
    appearance,
    theme,
    palette,
    routes,
    toneMapFor,
    options: {
      routes: opts.routes !== false,
      labels: opts.labels !== false,
    },
    camera: makeCamera({ yaw: CAMERAS[0].yaw, pitch: CAMERAS[0].pitch, dist: CAMERAS[0].dist, target: { x: 0, y: 1, z: 1.5 } }),
    goal: { yaw: CAMERAS[0].yaw, pitch: CAMERAS[0].pitch, dist: CAMERAS[0].dist },
    follow: { ty: CAMERAS[0].ty, tz: CAMERAS[0].tz, fz: CAMERAS[0].fz, focus: CAMERAS[0].focus || 'all' },
    target: { x: 0, y: 1, z: 1.5 },
    presetId: CAMERAS[0].id,
  };

  /** Aplica un preset de cámara. */
  state.setPreset = (id) => {
    const c = CAMERAS.find((x) => x.id === id) || CAMERAS[0];
    state.presetId = c.id;
    state.goal = { yaw: c.yaw, pitch: c.pitch, dist: c.dist };
    state.follow = { ty: c.ty, tz: c.tz, fz: c.fz, focus: c.focus || 'all' };
    state.target.y = c.ty;
  };

  /** Orbita manual (arrastrar). */
  state.orbit = (dYaw, dPitch) => {
    state.goal.yaw += dYaw;
    state.goal.pitch = clamp(state.goal.pitch + dPitch, 4, 82);
    state.presetId = null;
  };
  state.zoom = (factor) => {
    state.goal.dist = clamp(state.goal.dist * factor, 6.5, 55);
  };
  state.rotateTo = (yaw, pitch) => {
    state.goal.yaw = yaw;
    state.goal.pitch = clamp(pitch, 4, 82);
  };

  /** Objetivo (target) que sigue la cámara según su preset. */
  function followTarget(c, snap) {
    const qbId = state.meta.throwerId;
    if (c.focus === 'qb' && qbId && snap.players[qbId]) {
      // Detrás del lanzador, encuadrando también a su receptor para ver el pase.
      const q = snap.players[qbId];
      let cx = q.x;
      let cz = q.z;
      const tgtId = state.meta.targetId;
      if (tgtId && tgtId !== qbId && snap.players[tgtId]) {
        const tg = snap.players[tgtId];
        cx = q.x * 0.5 + tg.x * 0.5;
        cz = q.z * 0.5 + tg.z * 0.5;
      }
      return {
        x: clamp(cx, -fld.half * 0.66, fld.half * 0.66),
        y: c.ty,
        z: clamp(cz + (c.fz || 5), -2, fld.depth - 2),
      };
    }
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (const id of Object.keys(snap.players)) {
      const p = snap.players[id];
      sx += p.x;
      sz += p.z;
      n += 1;
    }
    if (n) {
      sx /= n;
      sz /= n;
    } else {
      sx = 0;
      sz = 4;
    }
    if (snap.ball && snap.ball.visible) {
      sx = sx * 0.8 + snap.ball.x * 0.2;
      sz = sz * 0.8 + snap.ball.z * 0.2;
    }
    return {
      x: clamp(sx, -fld.half * 0.55, fld.half * 0.55),
      y: c.ty,
      z: clamp(sz + (c.fz || 0.5), -2, fld.depth - 2),
    };
  }

  /** Corte directo a un preset (para el recorrido de cámaras del vídeo). */
  state.cutTo = (id, snap) => {
    const c = CAMERAS.find((x) => x.id === id) || CAMERAS[0];
    state.setPreset(id);
    if (snap) state.target = followTarget(c, snap);
    state.camera = makeCamera({ yaw: c.yaw, pitch: c.pitch, dist: c.dist, fov: state.camera.fov, target: state.target });
  };

  /** Cámara directa (sin suavizado) para una vista múltiple. */
  function cameraDirect(c, snap) {
    return makeCamera({ yaw: c.yaw, pitch: c.pitch, dist: c.dist, fov: 40, target: followTarget(c, snap) });
  }

  /** Suaviza cámara y objetivo; se llama en cada fotograma. */
  state.updateCamera = (snap) => {
    const cam = state.camera;
    const goal = state.goal;
    // giro más corto
    let dyaw = ((goal.yaw - cam.yaw + 540) % 360) - 180;
    cam.yaw += dyaw * 0.14;
    cam.pitch += (goal.pitch - cam.pitch) * 0.14;
    cam.dist += (goal.dist - cam.dist) * 0.14;
    // el objetivo sigue al QB (cámara «QB») o al centro de la jugada
    let tx;
    let tz;
    let k = 0.07;
    const qbId = state.meta.throwerId;
    if (state.follow.focus === 'qb' && qbId && snap.players[qbId]) {
      const objetivo = followTarget(
        { focus: 'qb', ty: state.follow.ty, fz: state.follow.fz || 5 },
        snap
      );
      tx = objetivo.x;
      tz = objetivo.z;
      k = 0.1;
    } else {
      let sx = 0;
      let sz = 0;
      let n = 0;
      for (const id of Object.keys(snap.players)) {
        const p = snap.players[id];
        sx += p.x;
        sz += p.z;
        n += 1;
      }
      const ball = snap.ball;
      if (n) {
        sx /= n;
        sz /= n;
      } else {
        sx = 0;
        sz = 4;
      }
      if (ball && ball.visible) {
        sx = sx * 0.8 + ball.x * 0.2;
        sz = sz * 0.8 + ball.z * 0.2;
      }
      tx = clamp(sx, -state.field.half * 0.55, state.field.half * 0.55);
      tz = clamp(sz + (state.follow.fz || 0.5), -2, state.field.depth - 2);
    }
    state.target.x += (tx - state.target.x) * k;
    state.target.z += (tz - state.target.z) * k;
    state.target.y += (state.follow.ty - state.target.y) * 0.1;
    state.camera = makeCamera({
      yaw: cam.yaw,
      pitch: cam.pitch,
      dist: cam.dist,
      fov: cam.fov,
      target: state.target,
    });
    return state.camera;
  };

  /** Pinta la escena desde una cámara concreta (sin viñeta ni HUD). */
  function paintView(ctx, W, H, time, snap, cam) {
    const pfd = projectPoint(cam, { x: 0, y: 0, z: 6 }, W, H);
    const pfd2 = projectPoint(cam, { x: 8, y: 0, z: 6 }, W, H);
    const pxPerYd = Math.max(2, Math.hypot(pfd2.x - pfd.x, pfd2.y - pfd.y) / 8 || 10);
    const metrics = { pxPerYd };

    drawField(ctx, cam, W, H, fld, metrics);
    if (state.options.routes) drawRoutes(ctx, cam, W, H, routes, metrics);
    // Línea de puntitos del pase (siempre visible: marca el movimiento del balón)
    drawPassTrails(ctx, cam, W, H, sampler, metrics);

    // sombras de jugadores y del balón
    for (const p of state.players) {
      const s = snap.players[p.id];
      if (!s) continue;
      drawShadow(ctx, cam, W, H, s.x, s.z, 0.62 * (palette.get(p.id)?.scale || 1), 0.5);
    }
    if (snap.ball && snap.ball.visible) {
      const alto = Math.max(0, snap.ball.y - 0.1);
      drawShadow(ctx, cam, W, H, snap.ball.x, snap.ball.z, 0.26, clamp(0.5 - alto * 0.1, 0.12, 0.5));
    }

    // jugadores + balón ordenados por profundidad
    const items = [];
    for (const p of state.players) {
      const s = snap.players[p.id];
      if (!s) continue;
      const pal = palette.get(p.id);
      if (!pal) continue;
      const pr = projectPoint(cam, { x: s.x, y: 1.0, z: s.z }, W, H);
      if (!pr.visible) continue;
      let pose = 'auto';
      const m = state.meta;
      if (p.id === m.throwerId && Math.abs(time - m.releaseAt) < 0.16) pose = 'throw';
      else if (p.id === m.targetId && m.catchAt != null && time >= m.catchAt - 0.18 && time <= m.catchAt + 0.26) pose = 'catch';
      const rig = buildRig({
        x: s.x,
        z: s.z,
        heading: s.heading,
        phase: s.phase,
        speed: s.speed,
        scale: pal.scale,
        build: pal.build || 1,
        height: pal.height || 1,
        pose,
      });
      items.push({
        tipo: 'jugador',
        depth: pr.depth,
        rig,
        pal,
        label: String(p.label || '').slice(0, 3),
        number: String(p.number ?? '').trim().slice(0, 3),
      });
    }
    if (snap.ball && snap.ball.visible) {
      const pb = projectPoint(cam, { x: snap.ball.x, y: snap.ball.y, z: snap.ball.z }, W, H);
      if (pb.visible) items.push({ tipo: 'balon', depth: pb.depth - 0.3 });
    }
    items.sort((a, b) => b.depth - a.depth);

    for (const it of items) {
      if (it.tipo === 'balon') drawBall(ctx, cam, W, H, snap.ball, time);
      else drawPlayer(ctx, cam, W, H, it.rig, it.pal, it.number);
    }
    if (state.options.labels) {
      for (const it of items) {
        if (it.tipo !== 'jugador' || !it.label) continue;
        drawLabel(ctx, cam, W, H, it.rig, it.label, it.pal.dot);
      }
    }
  }

  function vignette(ctx, W, H) {
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.52, Math.min(W, H) * 0.38, W * 0.5, H * 0.52, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /** Etiqueta de cámara dibujada sobre el vídeo (para la vista múltiple). */
  function drawCamTag(ctx, x, y, text) {
    ctx.save();
    ctx.font = '700 11px Inter, "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(3,12,8,0.72)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, 20, 6) : ctx.rect(x, y, w, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,241,105,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e9ffb0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 8, y + 10.5);
    ctx.restore();
  }

  // Orden de las cuatro vistas en el modo multicámara
  const MULTI_CAMS = ['tv', 'sky', 'qb', 'side'];

  /** Pinta un fotograma completo. */
  state.draw = (ctx, W, H, t) => {
    const time = clamp(t, 0, state.duration);
    const snap = sampler.sample(time);
    if (state.multi) {
      const halfW = Math.round(W / 2);
      const halfH = Math.round(H / 2);
      const celdas = [
        { x: 0, y: 0, w: halfW, h: halfH },
        { x: halfW, y: 0, w: W - halfW, h: halfH },
        { x: 0, y: halfH, w: halfW, h: H - halfH },
        { x: halfW, y: halfH, w: W - halfW, h: H - halfH },
      ];
      for (let i = 0; i < celdas.length; i += 1) {
        const c = CAMERAS.find((x) => x.id === MULTI_CAMS[i]) || CAMERAS[0];
        const cam = cameraDirect(c, snap);
        const cel = celdas[i];
        ctx.save();
        ctx.beginPath();
        ctx.rect(cel.x, cel.y, cel.w, cel.h);
        ctx.clip();
        ctx.translate(cel.x, cel.y);
        paintView(ctx, cel.w, cel.h, time, snap, cam);
        ctx.restore();
        drawCamTag(ctx, cel.x + 10, cel.y + 10, c.label);
      }
      // separadores
      ctx.save();
      ctx.strokeStyle = 'rgba(200,241,105,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(halfW, 0);
      ctx.lineTo(halfW, H);
      ctx.moveTo(0, halfH);
      ctx.lineTo(W, halfH);
      ctx.stroke();
      ctx.restore();
      vignette(ctx, W, H);
      return snap;
    }
    const cam = state.updateCamera(snap);
    paintView(ctx, W, H, time, snap, cam);
    vignette(ctx, W, H);
    return snap;
  };

  state.players = (play.players || []).filter((p) => p && p.id);
  return state;
}

// ---------------------------------------------------------------------------
// Interfaz: modal con canvas, línea de tiempo y controles
// ---------------------------------------------------------------------------

let currentViewer = null;

/** ¿Hay un visor 3D abierto? */
export function isView3DOpen() {
  return !!currentViewer;
}

/** Cierra el visor 3D si está abierto. */
export function closeView3D() {
  if (currentViewer) currentViewer.close();
}

/**
 * Abre la vista 3D de una jugada.
 * @param {{play:object, appearance?:object, onClose?:Function, pauseMain?:Function}} opts
 */
export function openView3D(opts = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  const play = opts.play;
  if (!play) return null;
  if (currentViewer) {
    try {
      currentViewer.close();
    } catch {
      /* noop */
    }
  }
  if (typeof opts.pauseMain === 'function') {
    try {
      opts.pauseMain();
    } catch {
      /* noop */
    }
  }

  const scene = createScene(play, { appearance: opts.appearance, qbReads: opts.qbReads, level: opts.level });
  const duration = scene.duration;

  // --- estado de reproducción ------------------------------------------------
  let t = 0;
  let playing = true;
  let speed = 1;
  let loop = true;
  let raf = 0;
  let last = 0;
  let closed = false;
  let W = 960;
  let H = 600;
  let dpr = 1;

  const SPEEDS = [0.5, 1, 1.5, 2];

  // --- DOM -------------------------------------------------------------------
  const canvas = h('canvas', { class: 'v3-canvas', 'aria-label': 'Visualización 3D de la jugada' });
  const stage = h('div', { class: 'v3-stage' }, canvas);
  const hint = h('div', { class: 'v3-hint', text: 'Arrastra para girar · rueda para acercar' });
  stage.append(hint);
  const outcomeEl = h('div', { class: 'v3-outcome', hidden: true });
  stage.append(outcomeEl);

  const camChips = h('div', { class: 'v3-cams', role: 'group', 'aria-label': 'Cámara' });
  const camBtns = new Map();
  for (const c of CAMERAS) {
    const b = h(
      'button',
      {
        type: 'button',
        class: 'v3-chip',
        text: c.label,
        title: `Cámara ${c.label}`,
        dataset: { cam: c.id },
        onclick: () => {
          scene.multi = false;
          if (typeof multiSet === 'function') multiSet(false);
          scene.setPreset(c.id);
          syncChips();
        },
      },
      null
    );
    camBtns.set(c.id, b);
    camChips.append(b);
  }
  function syncChips() {
    for (const [id, b] of camBtns) b.classList.toggle('is-on', !scene.multi && scene.presetId === id);
  }
  syncChips();

  const playBtn = h('button', {
    type: 'button',
    class: 'v3-play',
    title: 'Reproducir (espacio)',
    'aria-label': 'Reproducir',
    html: icon('play', { size: 15 }),
  });
  const range = h('input', {
    type: 'range',
    class: 'v3-range',
    min: '0',
    max: '1000',
    step: '1',
    value: '0',
    'aria-label': 'Progreso de la jugada',
  });
  const timeEl = h('span', { class: 'v3-time', text: '0,00 s' });

  const speedBtn = h('button', { type: 'button', class: 'v3-chip', title: 'Velocidad de reproducción', text: '1×' });
  const routesBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Mostrar las rutas sobre el césped', text: 'Rutas' });
  const labelsBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Mostrar las etiquetas de los jugadores', text: 'Etiquetas' });
  const loopBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Repetir en bucle', text: 'Bucle' });
  const fullBtn = h('button', {
    type: 'button',
    class: 'v3-chip v3-chip--icon',
    title: 'Pantalla completa',
    'aria-label': 'Pantalla completa',
    html: icon('expand', { size: 13 }),
  });
  const recBtn = h('button', {
    type: 'button',
    class: 'v3-chip v3-chip--rec',
    title: 'Grabar vídeo: recorrido por 4 cámaras (WebM)',
    text: 'Grabar',
  });
  const multiBtn = h('button', {
    type: 'button',
    class: 'v3-chip',
    title: 'Ver la jugada en 4 ángulos a la vez',
    text: '4 vistas',
  });

  const bar = h(
    'footer',
    { class: 'v3-bar' },
    h('div', { class: 'v3-transport' }, playBtn, range, timeEl),
    h(
      'div',
      { class: 'v3-opts' },
      camChips,
      multiBtn,
      h('span', { class: 'v3-sep' }),
      speedBtn,
      loopBtn,
      routesBtn,
      labelsBtn,
      h('span', { class: 'v3-sep' }),
      recBtn,
      fullBtn
    )
  );

  const closeBtn = h('button', {
    type: 'button',
    class: 'v3-x',
    title: 'Cerrar (Esc)',
    'aria-label': 'Cerrar vista 3D',
    html: icon('x', { size: 15 }),
  });

  const title = h(
    'div',
    { class: 'v3-title' },
    h('span', { class: 'v3-badge', text: '3D' }),
    h('b', { class: 'v3-title-main', text: 'Vista 3D' }),
    h('span', { class: 'v3-playname', text: play.name || '' })
  );

  const panel = h(
    'div',
    { class: 'v3-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Vista 3D de la jugada', tabindex: '-1' },
    h('header', { class: 'v3-head' }, title, h('div', { class: 'v3-head-actions' }, fullBtn, closeBtn)),
    stage,
    bar
  );
  const overlay = h('div', { class: 'v3-overlay' }, panel);
  document.body.append(overlay);

  const ctx = canvas.getContext('2d');

  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(220, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
  }

  // --- transporte -------------------------------------------------------------
  function setPlayState() {
    playBtn.innerHTML = icon(playing ? 'pause' : 'play', { size: 15 });
    playBtn.setAttribute('aria-label', playing ? 'Pausa' : 'Reproducir');
    playBtn.title = playing ? 'Pausa (espacio)' : 'Reproducir (espacio)';
  }
  function seek(v) {
    t = clamp(v, 0, duration);
    syncTime();
  }
  function syncTime() {
    const f = duration > 0 ? t / duration : 0;
    range.value = String(Math.round(f * 1000));
    timeEl.textContent = `${t.toFixed(2).replace('.', ',')} s`;
  }
  function togglePlay() {
    if (t >= duration - 0.01) t = 0;
    playing = !playing;
    setPlayState();
  }
  playBtn.addEventListener('click', togglePlay);
  range.addEventListener('input', () => {
    seek((Number(range.value) / 1000) * duration);
  });
  speedBtn.addEventListener('click', () => {
    const i = SPEEDS.indexOf(speed);
    speed = SPEEDS[(i + 1) % SPEEDS.length];
    speedBtn.textContent = `${String(speed).replace('.', ',')}×`;
  });
  loopBtn.addEventListener('click', () => {
    loop = !loop;
    loopBtn.classList.toggle('is-on', loop);
  });
  routesBtn.addEventListener('click', () => {
    scene.options.routes = !scene.options.routes;
    routesBtn.classList.toggle('is-on', scene.options.routes);
  });
  labelsBtn.addEventListener('click', () => {
    scene.options.labels = !scene.options.labels;
    labelsBtn.classList.toggle('is-on', scene.options.labels);
  });
  function multiSet(on) {
    scene.multi = !!on;
    multiBtn.classList.toggle('is-on', scene.multi);
    if (!recActive) recBtn.title = recTitle();
    syncChips();
  }
  multiBtn.addEventListener('click', () => {
    multiSet(!scene.multi);
  });
  fullBtn.addEventListener('click', () => {
    const on = overlay.classList.toggle('is-full');
    fullBtn.classList.toggle('is-on', on);
    fullBtn.title = on ? 'Salir de pantalla completa' : 'Pantalla completa';
    resize();
  });

  // --- cámara: arrastrar, rueda, pinza -----------------------------------------
  const pointers = new Map();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pinch0 = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (scene.multi) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
    }
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    hint.classList.add('is-off');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) scene.zoom(pinch0 / Math.max(1, d));
      pinch0 = d;
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    scene.orbit(-dx * 0.32, dy * 0.26);
  });
  const soltar = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (pointers.size === 0) dragging = false;
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (scene.multi) return;
      e.preventDefault();
      scene.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
      hint.classList.add('is-off');
    },
    { passive: false }
  );

  // --- grabar un vídeo (WebM) con la propia animación ---------------------------
  let recorder = null;
  let recChunks = [];
  let recActive = false;
  // Recorrido de cámaras para el vídeo: TV → QB → Aérea → Lateral.
  const TOUR = ['tv', 'qb', 'sky', 'side'];
  let tour = null;

  function recTitle() {
    if (scene.multi) return 'Grabar las 4 vistas en un vídeo (WebM)';
    return 'Grabar vídeo: recorrido por 4 cámaras (TV → QB → Aérea → Lateral)';
  }

  function setRecUi(on) {
    recBtn.classList.toggle('is-on', on);
    recBtn.textContent = on ? 'Grabando…' : 'Grabar';
    recBtn.title = on ? 'Grabando el vídeo…' : recTitle();
  }

  async function terminarGrabacion() {
    if (!recorder) return;
    const r = recorder;
    recorder = null;
    const mime = r.mimeType || 'video/webm';
    const blob = new Blob(recChunks, { type: mime });
    recChunks = [];
    setRecUi(false);
    if (!blob.size) {
      toast('No se pudo grabar el vídeo', 'error');
      return;
    }
    try {
      const native = await import('./native.js');
      const safeName = String(play.name || 'jugada')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .trim()
        .slice(0, 60);
      await native.saveBlob(blob, `FlagPlays-${safeName || 'jugada'}.webm`);
      toast('Vídeo guardado', 'ok', 2400);
    } catch {
      toast('No se pudo guardar el vídeo', 'error');
    }
  }

  function detenerGrabacion() {
    recActive = false;
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* noop */
    }
  }

  recBtn.addEventListener('click', () => {
    if (recActive) {
      detenerGrabacion();
      return;
    }
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      toast('Este dispositivo no permite grabar vídeo', 'error', 2600);
      return;
    }
    const tipos = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = tipos.find((m) => {
      try {
        return MediaRecorder.isTypeSupported(m);
      } catch {
        return false;
      }
    });
    if (!mime) {
      toast('Este dispositivo no permite grabar vídeo', 'error', 2600);
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
      recChunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) recChunks.push(ev.data);
      };
      recorder.onstop = () => {
        terminarGrabacion();
      };
      recorder.start(250);
    } catch {
      recorder = null;
      toast('No se pudo grabar el vídeo', 'error', 2600);
      return;
    }
    recActive = true;
    tour = null;
    seek(0);
    if (!scene.multi) {
      // Recorrido: una vuelta completa a la jugada desde cada cámara.
      tour = { idx: 0 };
      scene.cutTo(TOUR[0], scene.sampler.sample(0));
    }
    setRecUi(true);
    playing = true;
    setPlayState();
  });

  // --- teclado -----------------------------------------------------------------
  function onKey(e) {
    if (closed) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      togglePlay();
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      seek(t + 0.1);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      seek(t - 0.1);
      return;
    }
  }
  document.addEventListener('keydown', onKey, true);

  /** Sello de grabación dibujado en el canvas (así sale en el vídeo). */
  function drawRecBadge(ctx, w, h) {
    const etiqueta = scene.multi
      ? 'Multicámara'
      : CAMERAS.find((c) => c.id === scene.presetId)?.label || 'TV';
    const paso = tour ? ` ${tour.idx + 1}/${TOUR.length}` : '';
    const txt = `REC · ${etiqueta}${paso}`;
    ctx.save();
    ctx.font = '800 12px Inter, "Segoe UI", system-ui, sans-serif';
    const wb = ctx.measureText(txt).width + 38;
    ctx.fillStyle = 'rgba(3,10,7,0.74)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(14, 14, wb, 26, 8) : ctx.rect(14, 14, wb, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath();
    ctx.arc(14 + 14, 27, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2fff7';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 14 + 26, 27.5);
    const nombre = String(play.name || '');
    if (nombre) {
      ctx.font = '600 11.5px Inter, "Segoe UI", system-ui, sans-serif';
      const wn = Math.min(360, ctx.measureText(nombre).width + 22);
      ctx.fillStyle = 'rgba(3,10,7,0.62)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(14 + wb + 8, 14, wn, 26, 8) : ctx.rect(14 + wb + 8, 14, wn, 26);
      ctx.fill();
      ctx.fillStyle = '#cfe4d8';
      ctx.fillText(nombre, 14 + wb + 8 + 11, 27.5, wn - 20);
    }
    ctx.restore();
  }

  // --- bucle -------------------------------------------------------------------
  let hintTimer = 0;
  function frame(ts) {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
    last = ts;
    if (playing && dt > 0) {
      t += dt * speed;
      if (recActive && t >= duration - 0.01) {
        if (tour && tour.idx < TOUR.length - 1) {
          tour.idx += 1;
          scene.cutTo(TOUR[tour.idx], scene.sampler.sample(0));
          t = 0;
          syncTime();
        } else {
          t = duration;
          syncTime();
          detenerGrabacion();
        }
      } else if (t >= duration) {
        if (loop) t = 0;
        else {
          t = duration;
          playing = false;
          setPlayState();
        }
        syncTime();
      } else {
        syncTime();
      }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    let snap = null;
    try {
      snap = scene.draw(ctx, W, H, t);
    } catch (err) {
      console.warn('[3D] error al dibujar', err);
    }
    // sello REC sobre el vídeo (no se ve en la app salvo que estés grabando)
    if (recActive) drawRecBadge(ctx, W, H);
    // resultado al terminar
    const res = scene.outcome?.result;
    if (res && t >= duration - 0.3) {
      const o = OUTCOMES[res];
      if (o) {
        outcomeEl.hidden = false;
        outcomeEl.className = `v3-outcome is-${o.cls}`;
        outcomeEl.textContent = o.label;
        outcomeEl.title = scene.outcome.reason || '';
      }
    } else {
      outcomeEl.hidden = true;
    }
    void snap;
  }

  function close() {
    if (closed) return;
    closed = true;
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* noop */
    }
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', onKey, true);
    try {
      ro?.disconnect();
    } catch {
      /* noop */
    }
    overlay.remove();
    if (currentViewer && currentViewer.overlay === overlay) currentViewer = null;
    try {
      if (typeof opts.onClose === 'function') opts.onClose();
    } catch {
      /* noop */
    }
  }
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) close();
  });

  let ro = null;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => {
      resize();
    });
    ro.observe(stage);
  }
  window.addEventListener('resize', resize);

  // --- arranque -----------------------------------------------------------------
  resize();
  setPlayState();
  syncTime();
  syncChips();
  requestAnimationFrame(() => {
    resize();
    raf = requestAnimationFrame(frame);
  });
  // la pista desaparece a los pocos segundos o al primer uso
  hintTimer = setTimeout(() => hint.classList.add('is-off'), 6000);
  try {
    panel.focus({ preventScroll: true });
  } catch {
    /* noop */
  }

  currentViewer = {
    close,
    overlay,
    scene,
    seek: (v) => seek(v),
    pause: () => {
      playing = false;
      setPlayState();
    },
    play: () => {
      playing = true;
      setPlayState();
    },
    get time() {
      return t;
    },
    get playing() {
      return playing;
    },
  };
  void hintTimer;
  return currentViewer;
}

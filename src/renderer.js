// Renderer SVG de FlagPlays. Genera cadenas SVG puras (sin DOM) para poder
// usarse en el editor, en la exportación a PNG y en la impresión.
import { fieldToPx, makeView, pathLength } from './field.js';
import { PATH_TYPES, ROLES, passesOf, throwerOf, startPos } from './model.js';
import { routeGeometry, geometryAt, routePointAtFraction, ROUTE_SPEED, playRouteDuration } from './route-geom.js';
import {
  DEFAULT_APPEARANCE,
  FIELD_THEMES,
  normalizeAppearance,
  resolvePlayerVisual,
  resolveRouteStyle,
  resolveTheme,
} from './appearance.js';
import { passAimAtPoint } from './sim.js';

// Apariencia activa: la fija main.js cuando el usuario cambia de estilo. Así los
// módulos que no reciben opciones (impresión, exportación PNG) también respetan
// la personalización sin tener que cambiar sus firmas.
let activeAppearance = DEFAULT_APPEARANCE;
export function setActiveAppearance(appearance) {
  activeAppearance = normalizeAppearance(appearance);
  return activeAppearance;
}
export function getActiveAppearance() {
  return activeAppearance;
}

let idc = 0;
const nextId = () => `fp${++idc}`;

const n = (v) => Math.round(v * 10) / 10;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Velocidad de referencia de un jugador en yardas/segundo (compartida). */
export { ROUTE_SPEED };

export const COLORS = FIELD_THEMES;

/** Paleta resuelta para un modo de dibujo concreto. */
function themeFor(mode, appearance) {
  return resolveTheme(appearance || activeAppearance, mode);
}

/** Duración de la jugada en segundos. Misma fórmula que la simulación y el 3D:
 * la ruta más larga a ROUTE_SPEED (7,5 yd/s), acotada a [1,5, 5] s. */
export function computePlayDuration(play) {
  return playRouteDuration(play);
}

/** Posición de un jugador en el instante t (yardas).
 * La ofensiva corre a velocidad constante por SU ruta (la misma curva que se
 * dibuja); la defensa sale 0,25 s más tarde al 95 %. Antes cada jugador iba a
 * "fracción de la duración" y por eso el 3D parecía cambiar las rutas. */
export function playerAtTime(player, t, duration) {
  if (!player || !player.path || !player.path.length) {
    // Sin ruta, al menos sigue el motion si lo tiene.
    return Array.isArray(player?.motion) && player.motion.length ? { ...player.motion.at(-1) } : { ...(player?.pos || { x: 0, y: 0 }) };
  }
  const geom = routeGeometry(player);
  if (!geom) return { ...player.pos };
  const isDef = player.team === 'defense';
  const delay = isDef ? 0.25 : 0;
  const speed = ROUTE_SPEED * (isDef ? 0.95 : 1);
  return geometryAt(geom, speed * Math.max(0, t - delay));
}

/** Punto sobre la ruta del jugador a una fracción 0..1 de su longitud
 * (misma curva suave que el dibujo). */
export function pointAt(player, f) {
  const geom = routeGeometry(player);
  if (!geom) {
    const sp = startPos(player);
    return { x: sp.x, y: sp.y };
  }
  return geometryAt(geom, Math.max(0, Math.min(1, Number(f) || 0)) * geom.total);
}

/** Puntos de la ruta en píxeles, incluyendo la posición inicial. */
export function pathPointsPx(player, view) {
  const raw = [{ ...startPos(player) }, ...(player.path || [])];
  return raw.map((p) => fieldToPx(p, view));
}

function polylineD(px) {
  if (!px.length) return '';
  return 'M ' + px.map((p) => `${n(p.x)} ${n(p.y)}`).join(' L ');
}

/** Path con esquinas redondeadas para los tramos marcados como 'smooth'. */
function routeD(px, smoothFlags) {
  if (px.length < 2) return '';
  let d = `M ${n(px[0].x)} ${n(px[0].y)}`;
  for (let i = 1; i < px.length; i++) {
    const p1 = px[i - 1];
    const p2 = px[i];
    if (smoothFlags[i]) {
      const p0 = px[i - 2] || p1;
      const p3 = px[i + 1] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ` C ${n(c1.x)} ${n(c1.y)} ${n(c2.x)} ${n(c2.y)} ${n(p2.x)} ${n(p2.y)}`;
    } else {
      d += ` L ${n(p2.x)} ${n(p2.y)}`;
    }
  }
  return d;
}

function arrowHead(tip, angle, size, color) {
  const a1 = angle + Math.PI * 0.82;
  const a2 = angle - Math.PI * 0.82;
  const p1 = { x: tip.x + Math.cos(a1) * size, y: tip.y + Math.sin(a1) * size };
  const p2 = { x: tip.x + Math.cos(a2) * size, y: tip.y + Math.sin(a2) * size };
  return `<path d="M ${n(tip.x)} ${n(tip.y)} L ${n(p1.x)} ${n(p1.y)} L ${n(p2.x)} ${n(p2.y)} Z" fill="${color}"/>`;
}

const r1 = (v) => Math.round(v);

/** Dibuja el campo (rectángulos, líneas, números). */
/** Rectángulo del campo (césped jugable) en píxeles, para calcar fotos. */
export function fieldRectPx(view) {
  const { field } = view;
  const halfW = field.width / 2;
  const topY = view.ahead ?? field.depth;
  const ezBottom = view.showEZ ? topY + field.ez : topY;
  const tl = fieldToPx({ x: -halfW, y: ezBottom }, view);
  const br = fieldToPx({ x: halfW, y: -view.behind }, view);
  return {
    x: Math.min(tl.x, br.x),
    y: Math.min(tl.y, br.y),
    w: Math.abs(br.x - tl.x),
    h: Math.abs(br.y - tl.y),
  };
}

function fieldLayer(view, th, opts) {
  const ap = normalizeAppearance(opts.appearance);
  const { field } = view;
  const parts = [];
  const ppy = view.ppy;
  const halfW = field.width / 2;
  const topY = view.ahead ?? field.depth;
  const hasEZ = !!view.showEZ;
  const ezBottom = hasEZ ? topY + field.ez : topY;

  const tl = fieldToPx({ x: -halfW, y: ezBottom }, view);
  const br = fieldToPx({ x: halfW, y: -view.behind }, view);
  const fx = Math.min(tl.x, br.x);
  const fy = Math.min(tl.y, br.y);
  const fw = Math.abs(br.x - tl.x);
  const fh = Math.abs(br.y - tl.y);

  // Apron
  parts.push(`<rect x="0" y="0" width="${view.width}" height="${view.height}" fill="${th.apron}"/>`);

  // Césped con bandas cada 5 yardas. Ocupa todo el ancho del lienzo para que la
  // vista llene el espacio; después se oscurece lo que queda fuera de las bandas.
  const bands = [];
  let y = -Math.ceil(view.behind);
  const end = ezBottom;
  while (y < end) {
    const y2 = Math.min(end, y + 5);
    const a = fieldToPx({ x: -halfW, y: y2 }, view);
    const b = fieldToPx({ x: halfW, y }, view);
    const isEZ = y2 > topY + 0.001;
    const fill = isEZ
      ? (y % 10 === 0 ? th.ezA : th.ezB)
      : (Math.round((y + view.behind) / 5) % 2 === 0 ? th.fieldA : th.fieldB);
    bands.push(
      `<rect x="0" y="${n(Math.min(a.y, b.y))}" width="${view.width}" height="${n(Math.abs(b.y - a.y))}" fill="${fill}"/>`
    );
    y = y2;
  }
  parts.push(`<g clip-path="url(#clip-${opts.uid})">${bands.join('')}</g>`);

  // Fuera de banda: el mismo césped, más oscuro
  const leftPx = fieldToPx({ x: -halfW, y: 0 }, view);
  const rightPx = fieldToPx({ x: halfW, y: 0 }, view);
  const fxL = Math.min(leftPx.x, rightPx.x);
  const fxR = Math.max(leftPx.x, rightPx.x);
  parts.push(
    `<rect x="0" y="0" width="${n(fxL)}" height="${view.height}" fill="${th.oob}"/>` +
      `<rect x="${n(fxR)}" y="0" width="${n(Math.max(0, view.width - fxR))}" height="${view.height}" fill="${th.oob}"/>`
  );

  // Líneas transversales cada 5 yardas, cada 10 más marcada
  const lines = [];
  for (let yd = -Math.floor(view.behind); yd <= ezBottom; yd += 5) {
    if (yd === 0) continue;
    const a = fieldToPx({ x: -halfW, y: yd }, view);
    const b = fieldToPx({ x: halfW, y: yd }, view);
    const op = yd % 10 === 0 ? th.lineStrongOp : th.lineOp;
    lines.push(
      `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${th.line}" stroke-opacity="${op}" stroke-width="1"/>`
    );
  }
  // Línea de gol
  for (const gy of [0, topY]) {
    const a = fieldToPx({ x: -halfW, y: gy }, view);
    const b = fieldToPx({ x: halfW, y: gy }, view);
    lines.push(
      `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${th.line}" stroke-opacity="${th.lineStrongOp + 0.15}" stroke-width="1.6"/>`
    );
  }
  // Laterales
  for (const sx of [-halfW, halfW]) {
    const a = fieldToPx({ x: sx, y: -view.behind }, view);
    const b = fieldToPx({ x: sx, y: ezBottom }, view);
    lines.push(
      `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${th.line}" stroke-opacity="${th.lineStrongOp + 0.1}" stroke-width="1.6"/>`
    );
  }
  // Hachas
  if (opts.mode !== 'card' && ap.showHashes !== false) {
    const tick = Math.max(3, ppy * 0.45);
    for (let yd = -Math.floor(view.behind); yd <= topY; yd += 1) {
      if (yd % 5 === 0) continue;
      for (const sx of [-halfW, halfW]) {
        const p = fieldToPx({ x: sx, y: yd }, view);
        const dir = sx < 0 ? 1 : -1;
        lines.push(
          `<line x1="${n(p.x)}" y1="${n(p.y)}" x2="${n(p.x + dir * tick)}" y2="${n(p.y)}" stroke="${th.line}" stroke-opacity="${th.lineOp}" stroke-width="1"/>`
        );
      }
    }
  }
  parts.push(`<g>${lines.join('')}</g>`);

  // Números de yardas (distancia al LOS) en la banda exterior
  if (opts.mode !== 'card' && opts.yardNumbers !== false && ap.showYardNumbers !== false) {
    const nums = [];
    const fs = Math.max(7, Math.min(13, ppy * 0.85));
    for (let yd = 10; yd <= Math.min(topY, 40); yd += 10) {
      for (const sx of [-1, 1]) {
        const p = fieldToPx({ x: sx * (halfW + 1.6), y: yd }, view);
        nums.push(
          `<text x="${n(p.x)}" y="${n(p.y + fs * 0.35)}" font-size="${n(fs)}" font-family="ui-monospace,monospace" fill="${th.yardText}" text-anchor="middle" font-weight="600">${yd}</text>`
        );
      }
    }
    parts.push(`<g>${nums.join('')}</g>`);
  }

  // Línea de scrimmage
  if (ap.showLOS !== false) {
    const lo = fieldToPx({ x: -halfW, y: 0 }, view);
    const ro = fieldToPx({ x: halfW, y: 0 }, view);
    parts.push(
      `<line x1="${n(lo.x)}" y1="${n(lo.y)}" x2="${n(ro.x)}" y2="${n(ro.y)}" stroke="${th.los}" stroke-opacity="${th.losOp}" stroke-width="${Math.max(1.4, ppy * 0.09)}" stroke-dasharray="none"/>`
    );
  }
  if (opts.mode === 'editor' && opts.showLOSLabel !== false && ap.showLOS !== false) {
    const lbl = fieldToPx({ x: halfW, y: 0 }, view);
    const fs = Math.max(7, Math.min(10, ppy * 0.7));
    parts.push(
      `<text x="${n(lbl.x + 4)}" y="${n(lbl.y - 4)}" font-size="${n(fs)}" font-family="ui-monospace,monospace" fill="${th.yardText}" text-anchor="start" letter-spacing="0.5">LOS</text>`
    );
  }

  // Etiqueta de end zone
  if (hasEZ && opts.mode !== 'card') {
    const ezMid = (topY + ezBottom) / 2;
    const c = fieldToPx({ x: 0, y: ezMid }, view);
    const fs = Math.max(8, Math.min(16, ppy * 1.1));
    parts.push(
      `<text x="${n(c.x)}" y="${n(c.y)}" font-size="${n(fs)}" font-family="ui-monospace,monospace" letter-spacing="${n(fs * 0.4)}" fill="${th.yardText}" text-anchor="middle" font-weight="700" opacity="0.75">END ZONE</text>`
    );
  }

  return { markup: parts.join(''), rect: { x: fx, y: fy, w: fw, h: fh } };
}

function zonesLayer(play, view, th, opts) {
  const items = [];
  for (const d of play.players || []) {
    if (d.team !== 'defense' || !d.assignment || d.assignment.type !== 'zone') continue;
    const lm = d.assignment.landmark || { x: d.pos.x, y: d.pos.y + 6 };
    const depth = Number(d.assignment.depth) || 6;
    const p = fieldToPx(lm, view);
    const rx = Math.min(4.5, Math.max(3, depth * 0.3)) * view.ppy;
    const ry = Math.min(6.5, Math.max(3, depth * 0.45)) * view.ppy;
    items.push(
      `<ellipse cx="${n(p.x)}" cy="${n(p.y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${th.zone}" stroke="${th.zoneStroke}" stroke-width="1" stroke-dasharray="3 4"/>`
    );
  }
  return items.join('');
}

function routeLayer(play, view, th, opts) {
  const out = [];
  const ap = normalizeAppearance(opts.appearance);
  // Grosor base del trazo. En impresión arranca algo más grueso y se puede
  // engrosar con el control del panel (routeScale).
  const esPrintRuta = opts.mode === 'print';
  const escalaGrosor = Math.max(0.6, Math.min(3, Number(opts.routeScale) || 1));
  const baseW =
    (esPrintRuta
      ? Math.max(2.1, Math.min(4.4, view.ppy * 0.16))
      : Math.max(1.6, Math.min(3.4, view.ppy * 0.14))) * escalaGrosor;
  const dim = opts.dimRoutes === true;
  // Primero los movimientos previos al snap: dashed y en color apagado.
  for (const p of play.players || []) {
    if (!p.motion || !p.motion.length) continue;
    const raw = [{ ...p.pos }, ...p.motion];
    const px = raw.map((pt) => fieldToPx(pt, view));
    const flags = [false, ...p.motion.map((pt) => pt.curve === 'smooth')];
    const d = routeD(px, flags);
    const w = n(baseW * 0.85);
    out.push(
      `<path d="${d}" fill="none" stroke="${th.routeDim}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="7 5" opacity="${dim ? 0.4 : 0.85}"/>`
    );
    const last = px[px.length - 1];
    const prev = px[px.length - 2] || px[0];
    const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
    out.push(arrowHead(last, angle, Math.max(5, Number(w) * 2.8), th.routeDim));
    out.push(`<circle cx="${n(px[0].x)}" cy="${n(px[0].y)}" r="${n(Math.max(1.4, Number(w) * 0.8))}" fill="${th.routeDim}"/>`);
  }

  for (const p of play.players || []) {
    if (!p.path || !p.path.length) continue;
    const px = pathPointsPx(p, view);
    const flags = [false, ...p.path.map((pt) => pt.curve === 'smooth')];
    const d = routeD(px, flags);
    const isDef = p.team === 'defense';
    const isMotion = false;
    const rs = resolveRouteStyle(p, ap, isDef);
    const sw = n(baseW * (rs.width || 1));

    let color = rs.color || (isDef ? th.defRoute : th.route);
    let dash = '';
    if (isMotion) {
      color = th.routeDim;
      dash = rs.dash ? ` stroke-dasharray="${rs.dash}"` : ' stroke-dasharray="7 5"';
    } else if (rs.dash) {
      dash = ` stroke-dasharray="${rs.dash}"`;
    } else if (isDef) {
      dash = ' stroke-dasharray="6 4"';
    }
    const op = dim ? 0.45 : 1;
    const pulsa = opts.mode === 'editor' ? ` data-route-player="${p.id}" style="cursor:pointer"` : '';
    out.push(
      `<path${pulsa} d="${d}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`
    );
    if (rs.arrows !== false) {
      const last = px[px.length - 1];
      const prev = px[px.length - 2] || px[0];
      const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
      out.push(arrowHead(last, angle, Math.max(6, Number(sw) * 3.1), color).replace('/>', ` opacity="${op}"/>`));
    }
    out.push(
      `<circle cx="${n(px[0].x)}" cy="${n(px[0].y)}" r="${n(Math.max(1.6, Number(sw) * 0.9))}" fill="${color}" fill-opacity="${op}"/>`
    );
  }
  return out.join('');
}

/** Puntos de una estrella. */
function starPoints(cx, cy, rOuter, rInner, tips = 5) {
  const pts = [];
  for (let i = 0; i < tips * 2; i++) {
    const rad = i % 2 === 0 ? rOuter : rInner;
    const a = (Math.PI / tips) * i - Math.PI / 2;
    pts.push(`${n(cx + Math.cos(a) * rad)},${n(cy + Math.sin(a) * rad)}`);
  }
  return pts.join(' ');
}

/** Marcador de jugador según su forma. */
function shapeMarkup(cx, cy, r, shape, fill, stroke, strokeWidth) {
  const sw = n(Math.max(0.6, strokeWidth));
  const common = `fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`;
  switch (shape) {
    case 'square':
      return `<rect x="${n(cx - r * 0.9)}" y="${n(cy - r * 0.9)}" width="${n(r * 1.8)}" height="${n(r * 1.8)}" rx="${n(r * 0.24)}" ${common}/>`;
    case 'diamond':
      return `<polygon points="${n(cx)},${n(cy - r * 1.16)} ${n(cx + r * 1.16)},${n(cy)} ${n(cx)},${n(cy + r * 1.16)} ${n(cx - r * 1.16)},${n(cy)}" ${common}/>`;
    case 'triangle':
      return `<polygon points="${n(cx)},${n(cy - r * 1.22)} ${n(cx + r * 1.16)},${n(cy + r * 0.86)} ${n(cx - r * 1.16)},${n(cy + r * 0.86)}" ${common}/>`;
    case 'star':
      return `<polygon points="${starPoints(cx, cy, r * 1.24, r * 0.52, 5)}" ${common}/>`;
    case 'x':
      return `<path d="M ${n(cx - r * 0.74)} ${n(cy - r * 0.74)} L ${n(cx + r * 0.74)} ${n(cy + r * 0.74)} M ${n(cx + r * 0.74)} ${n(cy - r * 0.74)} L ${n(cx - r * 0.74)} ${n(cy + r * 0.74)}" fill="none" stroke="${fill}" stroke-width="${n(Math.max(2, r * 0.5))}" stroke-linecap="round"/>`;
    default:
      return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" ${common}/>`;
  }
}

function playerLayer(play, view, th, opts) {
  const out = [];
  const ap = normalizeAppearance(opts.appearance);
  const t = opts.time || 0;
  const dur = opts.duration || computePlayDuration(play);
  // En impresión los círculos van más finos: si no, en una celda pequeña se
  // comen las rutas. La letra mantiene un mínimo legible.
  const esPrint = opts.mode === 'print';
  // Tamaño de los jugadores elegido en el panel de impresión (1 = normal).
  const escalaJugador = esPrint
    ? Math.max(0.5, Math.min(1.8, Number(opts.playerScale) || 1))
    : 1;
  const rBase = (opts.mode === 'card' ? 0.62 : esPrint ? 0.78 : 0.92) * escalaJugador;
  const minR = (opts.mode === 'card' ? 5 : 7) * escalaJugador;
  const r = Math.max(minR, Math.min(19 * escalaJugador, rBase * view.ppy));
  const selected = new Set(opts.selected || []);
  const highlight = new Set(opts.highlight || []);
  const labelsOn = opts.showLabels !== false && ap.showLabels !== false;
  const numbersOn = ap.showNumbers === true;

  for (const p of play.players || []) {
    const at = opts.positions?.[p.id] || (opts.staticPositions ? p.pos : playerAtTime(p, t, dur));
    const c = fieldToPx(at, view);
    const vis = resolvePlayerVisual(p, ap, th);
    const pr = r * vis.size;
    const isQB = p.role === 'qb';
    const isSel = selected.has(p.id);
    const isHi = highlight.has(p.id);
    const hasLabel = labelsOn && pr >= (esPrint ? 5 : 6.5) && vis.shape !== 'x';
    const fs = Math.max(pr * 1.08, esPrint ? 13 : 0);

    let g = '';
    if (isSel || isHi) {
      g += `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(pr + (isSel ? 5 : 3))}" fill="${th.select}" fill-opacity="${isSel ? 0.22 : 0.14}" ${
        isQB ? '' : `stroke="${th.select}" stroke-width="1.5" stroke-opacity="0.9"`
      }/>`;
    }
    if (isQB) {
      g += `<circle cx="${n(c.x)}" cy="${n(c.y)}" r="${n(pr * 0.5)}" fill="none" stroke="${th.qbRing}" stroke-width="${n(Math.max(1.5, pr * 0.22))}"/>`;
    }
    g += shapeMarkup(
      c.x,
      c.y,
      pr,
      vis.shape,
      vis.fill,
      vis.ring === 'none' ? vis.fill : vis.ring,
      Math.max(0.8, pr * 0.16) * (vis.ringWidth || 1)
    );
    if (hasLabel) {
      const txt = String(p.label || ROLES[p.role]?.short || '').slice(0, 3);
      const dy = vis.shape === 'triangle' ? fs * 0.62 : fs * 0.36;
      g += `<text x="${n(c.x)}" y="${n(c.y + dy)}" font-size="${n(fs)}" font-family="Inter,system-ui,sans-serif" font-weight="700" fill="${vis.ink}" text-anchor="middle">${esc(txt)}</text>`;
    }
    if (numbersOn && p.number && pr >= 6) {
      g += `<text x="${n(c.x)}" y="${n(c.y + pr + fs * 0.82)}" font-size="${n(fs * 0.78)}" font-family="ui-monospace,monospace" font-weight="700" fill="${vis.fill}" stroke="${th.apron}" stroke-width="${n(fs * 0.16)}" paint-order="stroke" text-anchor="middle">${esc(p.number)}</text>`;
    }
    out.push(`<g data-player-id="${esc(p.id)}" class="pl">${g}</g>`);
  }
  return out.join('');
}

function routeHandles(play, view, th, opts) {
  const playerId = opts.editingRoute;
  if (!playerId) return '';
  const p = (play.players || []).find((x) => x.id === playerId);
  if (!p || !p.path) return '';
  const px = pathPointsPx(p, view);
  const s = 4.2;
  const parts = [];
  for (let i = 1; i < px.length; i++) {
    parts.push(
      `<rect data-handle="${i - 1}" data-player-id="${esc(p.id)}" x="${n(px[i].x - s)}" y="${n(px[i].y - s)}" width="${n(s * 2)}" height="${n(s * 2)}" rx="2.5" fill="${th.handle}" stroke="${th.select}" stroke-width="1.8"/>`
    );
  }
  return parts.join('');
}

/**
 * Balón colocado a mano y su recorrido. Devuelve '' si la jugada no tiene
 * ninguno de los dos, para seguir con el balón del pase.
 */
function ballSuelto(play, view, th, opts) {
  const ball = play.ball || {};
  const anchor = ball.anchor || null;
  const puntos = Array.isArray(ball.path) ? ball.path : [];
  if (!anchor && !puntos.length) return '';
  const partida = anchor || puntos[0] || { x: 0, y: 0 };
  const bs = Math.max(3.2, Math.min(6, view.ppy * 0.3));
  // En papel el recorrido del balón también va más grueso y en color sólido.
  const enPapel = opts.mode === 'print';
  const escalaBalon = Math.max(0.6, Math.min(3, Number(opts.routeScale) || 1));
  const anchoBalon = enPapel ? Math.max(2.2, Math.min(4.6, view.ppy * 0.18)) * escalaBalon : 1.5;
  const colorBalon = enPapel ? th.ball : th.throwLine;
  const guionBalon = enPapel ? `${n(anchoBalon * 2.2)} ${n(anchoBalon * 2.4)}` : '2 4';
  const out = [];
  if (puntos.length) {
    const px = puntos.map((pt) => fieldToPx(pt, view));
    let d = `M ${n(px[0].x)} ${n(px[0].y)}`;
    for (let i = 1; i < px.length; i += 1) {
      const a = px[i - 1];
      const b = px[i];
      if (puntos[i].curve === 'smooth') {
        const cx = (a.x + b.x) / 2 + (b.y - a.y) * 0.18;
        const cy = (a.y + b.y) / 2 - (b.x - a.x) * 0.18;
        d += ` Q ${n(cx)} ${n(cy)} ${n(b.x)} ${n(b.y)}`;
      } else {
        d += ` L ${n(b.x)} ${n(b.y)}`;
      }
    }
    // punta de flecha
    const ult = px[px.length - 1];
    const ant = px[px.length - 2] || ult;
    const ang = Math.atan2(ult.y - ant.y, ult.x - ant.x);
    const largo = Math.max(6, bs * 2.1);
    const p1 = { x: ult.x - Math.cos(ang - 0.42) * largo, y: ult.y - Math.sin(ang - 0.42) * largo };
    const p2 = { x: ult.x - Math.cos(ang + 0.42) * largo, y: ult.y - Math.sin(ang + 0.42) * largo };
    out.push(
      `<g data-ball-path="1" style="pointer-events:stroke;cursor:pointer">` +
        `<path d="${d}" fill="none" stroke="${colorBalon}" stroke-width="${n(anchoBalon)}" stroke-dasharray="${guionBalon}" stroke-linecap="round"/>` +
        `<path d="M ${n(p1.x)} ${n(p1.y)} L ${n(ult.x)} ${n(ult.y)} L ${n(p2.x)} ${n(p2.y)}" fill="none" stroke="${colorBalon}" stroke-width="${n(anchoBalon)}" stroke-linecap="round"/>` +
        `</g>`
    );
  }
  if (anchor) {
    const a = fieldToPx(partida, view);
    out.push(
      `<g data-ball="1" style="cursor:pointer"><ellipse cx="${n(a.x)}" cy="${n(a.y)}" rx="${n(bs)}" ry="${n(bs * 0.62)}" fill="${th.ball}" stroke="${th.ballStripe}" stroke-width="0.8" transform="rotate(-20 ${n(a.x)} ${n(a.y)})"/></g>`
    );
  }
  return out.join('');
}


/**
 * Dónde recibe el pase: al final de su ruta si la jugada está marcada así
 * (por defecto), o su posición cuando el balón llega (release + vuelo).
 */
export function puntoDeRecepcion(play, leg, desde, hasta, dur) {
  const release = Number(leg.releaseAt ?? play.ball?.releaseAt ?? 0.9);
  const ruta = Array.isArray(hasta.path) ? hasta.path : [];
  // Punto de recepción elegido a mano (0 = inicio de su ruta, 1 = final).
  const frac = play.ball?.passAt;
  if (frac != null && Number.isFinite(Number(frac))) {
    // Punto real donde recibe: el mismo plan que usa la simulación (inicio,
    // medio o final de su ruta; si no llega a tiempo, lo antes posible).
    const plan = passAimAtPoint(desde, hasta, Number(frac), dur ?? computePlayDuration(play));
    return plan.aim;
  }
  // Auto: donde estará el receptor cuando llegue el balón (adelanto real, el
  // mismo que usa la simulación). Antes por defecto se dibujaba hasta el final
  // de la ruta, que no era donde se producía la recepción.
  let objetivo = playerAtTime(hasta, release + 0.5, dur);
  for (let i = 0; i < 3; i += 1) {
    const salida = playerAtTime(desde, release, dur);
    const dist = Math.hypot(objetivo.x - salida.x, objetivo.y - salida.y);
    const vuelo = Math.max(0.12, Math.min(2.5, dist / 22));
    objetivo = playerAtTime(hasta, release + vuelo, dur);
  }
  return objetivo;
}


/**
 * Desde dónde sale el pase: el punto de la ruta que se haya elegido o, si no
 * se eligió ninguno, la posición del lanzador en el momento del lanzamiento.
 */
export function puntoDeSalida(play, leg, desde, dur) {
  if (leg?.fromPoint && Number.isFinite(Number(leg.fromPoint.x))) {
    return { x: Number(leg.fromPoint.x), y: Number(leg.fromPoint.y) };
  }
  if (Number.isInteger(leg?.fromIndex)) {
    const ruta = Array.isArray(desde.path) ? desde.path : [];
    const objetivo = leg.fromIndex < 0 ? desde.pos : ruta[leg.fromIndex];
    if (objetivo) return { x: objetivo.x, y: objetivo.y };
  }
  const frac = play?.ball?.passAt;
  if (frac != null && Number.isFinite(Number(frac))) {
    const hasta = (play?.players || []).find((p) => p.id === leg?.toId);
    if (hasta) {
      const d = dur ?? computePlayDuration(play);
      const plan = passAimAtPoint(desde, hasta, Number(frac), d);
      return playerAtTime(desde, plan.tRel, d);
    }
  }
  const release = Number(leg?.releaseAt ?? play?.ball?.releaseAt ?? 0.9);
  return playerAtTime(desde, release, dur);
}

function ballLayer(play, view, th, opts) {
  const t = opts.time || 0;
  const dur = opts.duration || computePlayDuration(play);
  // El balón colocado a mano y su recorrido se suman al dibujo de los pases,
  // no lo sustituyen: antes, con un balón suelto, no salía ninguna línea.
  const suelto = ballSuelto(play, view, th, opts);
  const hayBalonSuelto = !!(play.ball?.anchor || (play.ball?.path || []).length);
  const legs = passesOf(play);
  const qb = throwerOf(play);
  const targetId = play.ball?.targetId;
  const target = (play.players || []).find((p) => p.id === targetId);
  const release = Number(play.ball?.releaseAt ?? 0.9);
  if (!qb) return '';
  const qbPos = opts.positions?.[qb.id] || playerAtTime(qb, Math.min(t, release), dur);
  const qbPx = fieldToPx(qbPos, view);
  const bs = Math.max(3.2, Math.min(6, view.ppy * 0.3));
  if (!target || opts.showBall === false) {
    if (hayBalonSuelto) return suelto;
    return `${suelto}<ellipse cx="${n(qbPx.x)}" cy="${n(qbPx.y)}" rx="${n(bs)}" ry="${n(bs * 0.62)}" fill="${th.ball}" transform="rotate(-20 ${n(qbPx.x)} ${n(qbPx.y)})"/>`;
  }
  const targetPos = opts.positions?.[target.id] || playerAtTime(target, t, dur);
  const targetPx = fieldToPx(targetPos, view);
  if (opts.ballPos) {
    const bp = fieldToPx(opts.ballPos, view);
    return suelto + `<g transform="rotate(${n(opts.ballAngle || 0)} ${n(bp.x)} ${n(bp.y)})"><ellipse cx="${n(bp.x)}" cy="${n(bp.y)}" rx="${n(bs * 1.1)}" ry="${n(bs * 0.6)}" fill="${th.ball}" stroke="${th.ballStripe}" stroke-width="0.8"/></g>`;
  }
  if (t < release) {
    const out = [];
    // La línea del pase también se imprime: en papel va algo más gruesa y en
    // el color del balón para que se lea en la muñequera y en el PDF.
    if ((opts.mode === 'editor' || opts.mode === 'print') && opts.showThrowLine) {
      const esImpresion = opts.mode === 'print';
      const escalaPase = Math.max(0.6, Math.min(3, Number(opts.routeScale) || 1));
      const anchoPase = esImpresion
        ? Math.max(2.2, Math.min(4.6, view.ppy * 0.18)) * escalaPase
        : 1.4;
      const guionesPase = esImpresion
        ? `${n(anchoPase * 2.2)} ${n(anchoPase * 2.4)}`
        : '3 4';
      const colorPase = esImpresion ? th.ball : th.throwLine;
      // Un trazo por cada tramo: doble pase, doble QB…
      for (const leg of legs.length ? legs : [{ fromId: qb.id, toId: target.id }]) {
        const desde = play.players.find((p) => p.id === leg.fromId) || qb;
        const hasta = play.players.find((p) => p.id === leg.toId) || target;
        const a = opts.positions?.[desde.id] || puntoDeSalida(play, leg, desde, dur);
        // El trazo del pase termina donde estará el receptor, no donde empezó.
        const b = opts.positions?.[hasta.id] || puntoDeRecepcion(play, leg, desde, hasta, dur);
        const pa = fieldToPx(a, view);
        const pb = fieldToPx(b, view);
        out.push(
          `<line data-ball="1" x1="${n(pa.x)}" y1="${n(pa.y)}" x2="${n(pb.x)}" y2="${n(pb.y)}" stroke="${colorPase}" stroke-width="${n(anchoPase)}" stroke-dasharray="${guionesPase}" stroke-linecap="round" style="pointer-events:stroke;cursor:pointer"/>`
        );
      }
    }
    if (!hayBalonSuelto) {
      const hit =
        opts.mode === 'editor'
          ? `<circle cx="${n(qbPx.x)}" cy="${n(qbPx.y)}" r="15" fill="transparent" style="pointer-events:all;cursor:pointer"/>`
          : '';
      out.push(
        `<g data-ball="1" style="cursor:pointer">${hit}<ellipse cx="${n(qbPx.x)}" cy="${n(qbPx.y)}" rx="${n(bs)}" ry="${n(bs * 0.62)}" fill="${th.ball}" transform="rotate(-20 ${n(qbPx.x)} ${n(qbPx.y)})"/></g>`
      );
    }
    return suelto + out.join('');
  }
  // ¿Dónde y cuándo lo recibe? Mismo criterio que la simulación:
  // - con passAt: plan de pase al punto elegido de la ruta del receptor;
  // - sin passAt: adelanto al receptor en marcha desde el lanzamiento.
  let catchPos = null;
  let catchT = null;
  const frac = play.ball?.passAt;
  if (frac != null && Number.isFinite(Number(frac)) && Array.isArray(target.path) && target.path.length) {
    const aim = passAimAtPoint(qb, target, Number(frac), dur);
    catchPos = aim.aim;
    catchT = aim.tRel + aim.eta;
  } else {
    let eta = 0.5;
    for (let i = 0; i < 4; i += 1) {
      const qbr = playerAtTime(qb, release, dur);
      catchPos = playerAtTime(target, Math.min(dur, release + eta), dur);
      eta = Math.max(0.12, Math.hypot(catchPos.x - qbr.x, catchPos.y - qbr.y) / 22);
    }
    catchT = Math.min(dur, release + eta);
  }
  const catchPx = fieldToPx(catchPos, view);
  const flight = Math.max(0.12, catchT - release);
  if (t < catchT) {
    const f = Math.max(0, Math.min(1, (t - release) / flight));
    const bx = qbPx.x + (catchPx.x - qbPx.x) * f;
    const by = qbPx.y + (catchPx.y - qbPx.y) * f;
    const arc = Math.sin(f * Math.PI) * view.ppy * 1.6;
    const angle = (Math.atan2(catchPx.y - qbPx.y, catchPx.x - qbPx.x) * 180) / Math.PI;
    const parts = [];
    if (f < 1) {
      parts.push(
        `<line x1="${n(qbPx.x)}" y1="${n(qbPx.y)}" x2="${n(bx)}" y2="${n(by)}" stroke="${th.throwLine}" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round" opacity="0.55"/>`
      );
    }
    parts.push(
      `<g transform="rotate(${n(angle)} ${n(bx)} ${n(by)})"><ellipse cx="${n(bx)}" cy="${n(by - arc)}" rx="${n(bs * 1.1)}" ry="${n(bs * 0.6)}" fill="${th.ball}" stroke="${th.ballStripe}" stroke-width="0.8"/></g>`
    );
    return suelto + parts.join('');
  }
  // Ya la tiene en las manos: el balón viaja con el receptor.
  const angle2 = (Math.atan2(targetPx.y - catchPx.y, targetPx.x - catchPx.x) * 180) / Math.PI;
  return (
    suelto +
    `<g transform="rotate(${n(angle2)} ${n(targetPx.x)} ${n(targetPx.y)})"><ellipse cx="${n(targetPx.x)}" cy="${n(targetPx.y)}" rx="${n(bs * 1.05)}" ry="${n(bs * 0.58)}" fill="${th.ball}" stroke="${th.ballStripe}" stroke-width="0.8"/></g>`
  );
}

function captionLayer(play, view, th, opts) {
  if (!opts.showCaption) return '';
  const pad = 10;
  const fs = Math.max(9, Math.min(14, view.width * 0.018));
  return [
    `<rect x="${pad}" y="${pad}" width="${n(fs * play.name.length * 0.58 + 16)}" height="${n(fs * 1.9)}" rx="4" fill="${th.apron}" fill-opacity="0.75"/>`,
    `<text x="${pad + 8}" y="${pad + fs * 1.32}" font-size="${n(fs)}" font-family="Inter,system-ui,sans-serif" font-weight="650" fill="${th.line}" fill-opacity="0.9">${esc(play.name)}</text>`,
  ].join('');
}

/** Contenido SVG (sin etiqueta <svg>), para incrustar en otras hojas. */
/**
 * Vista (campo→píxeles) que usa un dibujo concreto. La comparte el editor para
 * que los clics caigan exactamente donde se pinta: si cada uno calcula su
 * propia vista, cualquier diferencia (zona de anotación, padding) desplaza
 * las rutas.
 */
export function viewForPlay(play, opts = {}) {
  const mode = opts.mode || 'editor';
  const width = opts.width || 800;
  const height = opts.height || 600;
  const padding = opts.padding ?? 14;
  const field0 = play?.field || { width: 40, depth: 26, ez: 10 };
  const field = mode === 'card' ? { ...field0, depth: opts.cardDepth ?? Math.min(field0.depth, 17) } : field0;
  const showEZ =
    opts.showEZ !== undefined
      ? !!opts.showEZ
      : normalizeAppearance(opts.appearance || activeAppearance).showEZ;
  return makeView({
    field,
    width,
    height,
    padding,
    flipped: !!opts.flipped,
    showEZ: mode === 'card' ? false : !!showEZ,
  });
}

export function playToSVGInner(play, opts = {}) {
  const o = {
    width: opts.width || 800,
    height: opts.height || 600,
    mode: opts.mode || 'static',
    time: opts.time || 0,
    showDefense: opts.showDefense !== false,
    showRoutes: opts.showRoutes !== false,
    showLabels: opts.showLabels !== false,
    flipped: !!opts.flipped,
    highlight: opts.highlight || [],
    selected: opts.selected || [],
    editingRoute: opts.editingRoute || null,
    showZones: opts.showZones !== false,
    showThrowLine: opts.showThrowLine !== false,
    showCaption: !!opts.showCaption,
    staticPositions: !!opts.staticPositions,
    dimRoutes: !!opts.dimRoutes,
    positions: opts.positions || null,
    ballPos: opts.ballPos || null,
    ballAngle: opts.ballAngle || 0,
    padding: opts.padding ?? 14,
    uid: nextId(),
    appearance: opts.appearance || activeAppearance,
    showEZ: opts.showEZ !== undefined ? !!opts.showEZ : normalizeAppearance(opts.appearance || activeAppearance).showEndzone,
    showNumbers: opts.showNumbers !== undefined ? !!opts.showNumbers : null,
    // Escalas de impresión: grosor de ruta y tamaño de los jugadores.
    routeScale: Number(opts.routeScale) || 1,
    playerScale: Number(opts.playerScale) || 1,
  };
  const view = viewForPlay(play, {
    mode: o.mode,
    width: o.width,
    height: o.height,
    padding: o.padding,
    flipped: o.flipped,
    showEZ: o.showEZ,
    cardDepth: o.cardDepth,
    appearance: o.appearance,
  });
  o.duration = opts.duration || computePlayDuration(play);
  const th = themeFor(o.mode, o.appearance);

  // Subconjunto de jugadores visible según showDefense
  const visible = {
    ...play,
    players: (play.players || []).filter((p) => o.showDefense || p.team !== 'defense'),
  };

  const { markup: fieldMk } = fieldLayer(view, th, o);
  const parts = [];
  parts.push(
    `<defs><clipPath id="clip-${o.uid}"><rect x="0" y="0" width="${o.width}" height="${o.height}" rx="3"/></clipPath></defs>`
  );
  parts.push(fieldMk);
  // Foto de calco: va sobre el césped y debajo de jugadores y rutas.
  if (o.showTrace !== false && play.trace?.dataUrl && play.trace.visible !== false && o.mode !== 'card') {
    const r = fieldRectPx(view);
    const op = Number(play.trace.opacity ?? 0.45);
    parts.push(
      `<image href="${play.trace.dataUrl}" x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" opacity="${n(op)}" preserveAspectRatio="none" clip-path="url(#clip-${o.uid})"/>`
    );
  }
  if (o.showDefense && o.showZones) parts.push(`<g>${zonesLayer(visible, view, th, o)}</g>`);
  if (o.showRoutes) parts.push(`<g>${routeLayer(visible, view, th, o)}</g>`);
  parts.push(`<g>${ballLayer(visible, view, th, o)}</g>`);
  parts.push(`<g>${playerLayer(visible, view, th, o)}</g>`);
  parts.push(`<g>${routeHandles(visible, view, th, o)}</g>`);
  parts.push(captionLayer(visible, view, th, o));
  return parts.join('');
}

/** SVG completo como cadena. */
export function playToSVG(play, opts = {}) {
  const width = opts.width || 800;
  const height = opts.height || 600;
  const mode = opts.mode || 'static';
  const th = themeFor(mode);
  const inner = playToSVGInner(play, { ...opts, width, height, mode });
  const bg = opts.background === false ? '' : `<rect width="${width}" height="${height}" fill="${th.apron}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(
    play.name || 'Jugada'
  )}">${bg}${inner}</svg>`;
}

/** Miniatura para listas (string corto). */
export function playThumbSVG(play, width = 96, height = 72) {
  return playToSVG(play, {
    width,
    height,
    mode: 'card',
    showLabels: false,
    padding: 6,
    showCaption: false,
  });
}

/** Vista del campo para el editor (la usa editor.js/main.js). */
export function editorView(width, height, field, flipped = false) {
  return makeView({ field, width, height, padding: 16, flipped });
}

export { fieldToPx };

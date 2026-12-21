// ============================================================================
// FlagPlays — geometría de rutas compartida por el dibujo 2D, la simulación y
// los visores 3D.
//
// El diagrama dibuja los tramos marcados con `curve: 'smooth'` como curvas de
// Catmull-Rom (cúbicas de Bézier con controles (p2-p0)/6 y (p3-p1)/6, ver
// renderer.routeD). Antes la simulación y el 3D los trataban como rectas, así
// que en 3D las rutas cambiaban de forma. Ahora todos usan ESTA geometría.
//
// También centraliza la duración de la jugada: todos los ofensivos corren su
// ruta a ROUTE_SPEED yardas/s (igual que la simulación), no a fracción de la
// duración. Así "Animar", "Simular" y el 3D cuentan exactamente lo mismo.
// ============================================================================
import { startPos } from './model.js';

export const ROUTE_SPEED = 7.5; // yd/s: velocidad de ruta de la ofensiva
export const MIN_PLAY_DURATION = 1.5;
export const MAX_PLAY_DURATION = 5;
export const ROUTE_CURVE_SUB = 14; // muestras por tramo suave

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Polilínea densa que reproduce exactamente el trazo del diagrama:
 * `start` + `points`, con los tramos `curve: 'smooth'` convertidos en la misma
 * cúbica de Bézier que pinta `routeD` en renderer.js.
 */
export function smoothChain(start, points) {
  const list = Array.isArray(points) ? points : [];
  const raw = [{ x: num(start?.x), y: num(start?.y) }, ...list.map((q) => ({ x: num(q?.x), y: num(q?.y) }))];
  const flags = [false, ...list.map((q) => !!q && q.curve === 'smooth')];
  const out = [raw[0]];
  for (let i = 1; i < raw.length; i += 1) {
    const p1 = raw[i - 1];
    const p2 = raw[i];
    if (flags[i]) {
      const p0 = raw[i - 2] || p1;
      const p3 = raw[i + 1] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      const seg = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const nSub = seg < 0.5 ? 4 : seg < 1.5 ? 8 : ROUTE_CURVE_SUB;
      for (let k = 1; k <= nSub; k += 1) {
        const t = k / nSub;
        const u = 1 - t;
        out.push({
          x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
          y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y,
        });
      }
    } else {
      out.push({ x: p2.x, y: p2.y });
    }
  }
  return out;
}

/** Geometría de la ruta de un jugador (arranca donde acaba su motion). */
export function routeGeometry(player) {
  const rawPath = Array.isArray(player?.path) ? player.path : [];
  if (!rawPath.length) return null;
  const pts = smoothChain(startPos(player), rawPath);
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(total);
  }
  return { pts, cum, total };
}

/** Geometría del motion previo al snap (desde su posición de formación). */
export function motionGeometry(player) {
  const motion = Array.isArray(player?.motion) ? player.motion : [];
  if (!motion.length) return null;
  const start = { x: num(player?.pos?.x), y: num(player?.pos?.y) };
  const pts = smoothChain(start, motion);
  const cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cum.push(total);
  }
  return { pts, cum, total };
}

/** Punto a una distancia recorrida (yd) sobre una geometría {pts, cum, total}. */
export function geometryAt(geom, dist) {
  if (!geom || !geom.pts || !geom.pts.length) return { x: 0, y: 0 };
  const first = geom.pts[0];
  if (!(dist > 0) || !(geom.total > 1e-9)) return { x: first.x, y: first.y };
  if (dist >= geom.total) {
    const last = geom.pts[geom.pts.length - 1];
    return { x: last.x, y: last.y };
  }
  let lo = 0;
  let hi = geom.pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (geom.cum[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const segLen = geom.cum[hi] - geom.cum[lo];
  const f = segLen > 1e-9 ? (dist - geom.cum[lo]) / segLen : 0;
  const a = geom.pts[lo];
  const b = geom.pts[hi];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/** Longitud (yd) de la ruta del jugador. */
export function routeLength(player) {
  const g = routeGeometry(player);
  return g ? g.total : 0;
}

/** Punto de la ruta del jugador a una fracción 0..1 de su longitud. */
export function routePointAtFraction(player, f) {
  const g = routeGeometry(player);
  if (!g) return { ...(player?.pos || { x: 0, y: 0 }) };
  return geometryAt(g, clamp(num(f), 0, 1) * g.total);
}

/** Punto de la ruta a una distancia en yardas desde su inicio. */
export function routePointAtDistance(player, dist) {
  const g = routeGeometry(player);
  if (!g) return { ...(player?.pos || { x: 0, y: 0 }) };
  return geometryAt(g, dist);
}

/**
 * Duración de la jugada (s): la ruta más larga a ROUTE_SPEED, acotada.
 * El motion previo al snap no cuenta: se mueve antes de que empiece el reloj.
 */
export function playRouteDuration(play) {
  let maxYds = 0;
  for (const p of play?.players || []) {
    if (!p || !Array.isArray(p.path) || !p.path.length) continue;
    const g = routeGeometry(p);
    if (g && g.total > maxYds) maxYds = g.total;
  }
  if (!(maxYds > 0)) return MIN_PLAY_DURATION;
  return clamp(maxYds / ROUTE_SPEED, MIN_PLAY_DURATION, MAX_PLAY_DURATION);
}

// ============================================================================
// FlagPlays — Vista 3D Pro (WebGL / Three.js).
//
// Visor 3D real: campo con textura PBR de césped, luces y sombras, muñecos
// humanos articulados (Xbot, esqueleto Mixamo de 67 huesos) con animaciones
// reales de correr / andar / estar de pie, recoloreados con la equipación de
// cada jugador (camiseta, pantalón, calcetines, botas, piel, pelo), balón en
// vuelo con giro, línea de puntitos del pase, rutas pintadas en el césped,
// cámara orbital con presets, 4 vistas, grabación WebM multiángulo.
//
// Si WebGL no está disponible o el modelo no carga, devuelve null y la app
// abre el visor Canvas 2D clásico (view3d.js) como respaldo.
// ============================================================================
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as skeletonClone } from '../vendor/SkeletonUtils.js';
import { h, toast } from './ui.js';
import { icon } from './icons.js';
import { getActiveAppearance } from './renderer.js';
import { normalizeAppearance, resolveTheme, resolvePlayerVisual, resolveRouteStyle, mixHex } from './appearance.js';
import { startPos } from './model.js';
import { createSampler, fieldExtents } from './view3d-math.js';
import { smoothChain, motionGeometry, geometryAt } from './route-geom.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Paleta auxiliar
const SKINS = ['#e9bd93', '#c98d61', '#8f5f42', '#f2cba8', '#a9704c', '#d7a276'];
const HAIRS = ['#2a1c12', '#1a1410', '#3b2818', '#14110f', '#4a3320', '#161210'];
const COL = {
  bg: '#06120d',
  fog: '#08150f',
  grassA: '#1f7e48',
  grassB: '#1a7040',
  apron: '#0c3322',
  endA: '#0e4f31',
  endB: '#0b4228',
  line: 'rgba(238,255,244,0.85)',
  lineSoft: 'rgba(238,255,244,0.32)',
  los: '#d2ff66',
  sock: '#f2f6f3',
  shoe: '#0f151b',
  belt: '#0d141a',
  flag: '#ffd84d',
};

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

const hexToRgb = (hex) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
  if (!m) return [0.8, 0.8, 0.8];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
};

// ---------------------------------------------------------------------------
// Soporte WebGL
// ---------------------------------------------------------------------------
export function webglSupported() {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
    return !!gl;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Carga de los personajes (una sola vez; se cachea entre aperturas)
// Modelos: Quaternius «Animated Men/Women» (Smooth) — CC0.
// ---------------------------------------------------------------------------
const CAST = [
  { key: 'hombre', url: './vendor/models/ql-male-casual.glb', h: 1.98 },
  { key: 'mujer-tank', url: './vendor/models/ql-female-tanktop.glb', h: 1.86 },
  { key: 'mujer-casual', url: './vendor/models/ql-female-casual.glb', h: 1.86 },
];
const CAST_BY_HASH = [0, 0, 0, 0, 0, 1, 1, 2]; // 5/8 hombres, 2/8 mujer tank, 1/8 mujer casual
let castPromise = null;
function loadCast() {
  if (!castPromise) {
    castPromise = Promise.all(
      CAST.map(
        (v) =>
          new Promise((resolve, reject) => {
            let done = false;
            let timer = 0;
            const fail = (e) => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              castPromise = null;
              reject(e || new Error('modelo 3D no disponible'));
            };
            try {
              new GLTFLoader().load(
                v.url,
                (gltf) => {
                  if (done) return;
                  done = true;
                  clearTimeout(timer);
                  // altura real del modelo en postura de reposo (para escalarlo)
                  let minY = Infinity;
                  let maxY = -Infinity;
                  gltf.scene.traverse((o) => {
                    if (o.isMesh && o.geometry) {
                      o.geometry.computeBoundingBox();
                      const bb = o.geometry.boundingBox;
                      if (bb) {
                        minY = Math.min(minY, bb.min.y);
                        maxY = Math.max(maxY, bb.max.y);
                      }
                    }
                  });
                  const hModel = Number.isFinite(maxY - minY) && maxY - minY > 1 ? maxY - minY : 4.7;
                  resolve({ ...v, gltf, hModel, restMinY: Number.isFinite(minY) ? minY : 0 });
                },
                undefined,
                fail
              );
            } catch (e) {
              fail(e);
            }
            timer = setTimeout(() => fail(new Error('tiempo de espera del modelo 3D')), 30000);
          })
      )
    );
  }
  return castPromise;
}

// ---------------------------------------------------------------------------
// Texturas
// ---------------------------------------------------------------------------

/** Textura del campo (vista cenital): césped, líneas, números, end zone, rutas. */
function buildFieldTexture(play, fld, routeLines, showRoutes) {
  const { width, depth, ez, behind, half } = fld;
  const D = behind + depth;
  const W = 2048;
  const H = Math.round((W * D) / width);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  const X = (x) => ((x + half) / width) * W;
  // El lienzo se dibuja con el fondo del campo ARRIBA (y=0 = z=depth):
  // así el texto se lee bien desde detrás de la línea de scrimmage.
  const Z = (z) => ((depth - z) / D) * H;
  const YD = W / width; // px por yarda en horizontal
  const YDz = H / D;

  // césped base
  ctx.fillStyle = COL.grassA;
  ctx.fillRect(0, 0, W, H);

  // franjas cada 5 yardas (desde detrás de la LOS hasta la goal line)
  const finCampo = depth - ez;
  let z = -behind;
  let i = 0;
  while (z < finCampo - 0.01) {
    const z1 = Math.min(finCampo, z + 5);
    ctx.fillStyle = i % 2 === 0 ? COL.grassA : COL.grassB;
    ctx.fillRect(0, Z(z), W, Z(z1) - Z(z));
    z = z1;
    i += 1;
  }
  // end zone
  const ezGrad = ctx.createLinearGradient(0, Z(finCampo), 0, Z(depth));
  ezGrad.addColorStop(0, COL.endA);
  ezGrad.addColorStop(1, COL.endB);
  ctx.fillStyle = ezGrad;
  ctx.fillRect(0, Z(finCampo), W, Z(depth) - Z(finCampo));

  // textura de hierba: pequeñas briznas con alpha
  ctx.save();
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let k = 0; k < 9000; k += 1) {
    const gx = rnd() * W;
    const gy = rnd() * H;
    const gl = 3 + rnd() * 9;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(gx, gy, 1.2 + rnd() * 1.4, gl);
  }
  ctx.restore();

  const anchoLinea = Math.max(3, 0.11 * YD);
  const linea = (x1, z1, x2, z2, color = COL.line, w = anchoLinea) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(X(x1), Z(z1));
    ctx.lineTo(X(x2), Z(z2));
    ctx.stroke();
  };

  // sidelines y fondos
  linea(-half, -behind, -half, depth);
  linea(half, -behind, half, depth);
  linea(-half, depth, half, depth);
  linea(-half, finCampo, half, finCampo);
  // líneas de yarda cada 5
  for (let zz = 0; zz <= finCampo + 0.01; zz += 5) {
    linea(-half, zz, half, zz, zz === 0 ? COL.los : COL.line, zz === 0 ? anchoLinea * 1.8 : anchoLinea);
  }
  // hash marks cada yarda
  ctx.strokeStyle = COL.lineSoft;
  ctx.lineWidth = Math.max(2, anchoLinea * 0.8);
  for (let zz = 1; zz < finCampo; zz += 1) {
    if (zz % 5 === 0) continue;
    for (const hx of [-half + 3.2, half - 3.2]) {
      ctx.beginPath();
      ctx.moveTo(X(hx - 0.42), Z(zz));
      ctx.lineTo(X(hx + 0.42), Z(zz));
      ctx.stroke();
    }
  }
  // rutas pintadas sobre el césped
  if (showRoutes && routeLines && routeLines.length) {
    const rw = Math.max(4, 0.15 * YD);
    for (const r of routeLines) {
      const pts = r.pts.map((p) => ({ x: X(p.x), y: Z(p.z) }));
      if (pts.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = 0.88;
      ctx.lineWidth = rw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (r.dashed) ctx.setLineDash([rw * 2.2, rw * 2.4]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.stroke();
      ctx.setLineDash([]);
      // punta de flecha
      if (!r.dashed) {
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const L = rw * 3.4;
        ctx.fillStyle = r.color;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - Math.cos(ang - 0.42) * L, b.y - Math.sin(ang - 0.42) * L);
        ctx.lineTo(b.x - Math.cos(ang + 0.42) * L, b.y - Math.sin(ang + 0.42) * L);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false; // la imagen ya está dibujada con el fondo arriba
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Textura de grada vacía: filas de asientos oscuras, sin público. */
function standTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#07120f');
  g.addColorStop(1, '#0b1c17');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // filas de asientos: franjas muy tenues
  for (let r = 0; r < 9; r += 1) {
    const y = 14 + r * 26;
    ctx.fillStyle = 'rgba(150,190,175,0.05)';
    ctx.fillRect(0, y, 512, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(0, y + 8, 512, 8);
  }
  // pasillos
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (let x = 70; x < 512; x += 128) ctx.fillRect(x, 0, 9, 246);
  // barandilla delantera
  ctx.fillStyle = '#050d0b';
  ctx.fillRect(0, 246, 512, 10);
  ctx.fillStyle = 'rgba(200,241,105,0.5)';
  ctx.fillRect(0, 246, 512, 2.5);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Punto redondo suave para la línea de puntitos del pase. */
function dotTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,244,210,1)');
  g.addColorStop(0.55, 'rgba(255,238,190,0.95)');
  g.addColorStop(1, 'rgba(255,235,180,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Textura equirectangular del balón: cuero marrón, franjas blancas y cordones. */
function footballTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#7a3f16');
  g.addColorStop(0.5, '#9a5320');
  g.addColorStop(1, '#5c2f10');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  // franjas blancas cerca de las puntas (polos en v=0 y v=1)
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(0, 10, 256, 14);
  ctx.fillRect(0, 104, 256, 14);
  // cordones: en el ecuador, en una franja central
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, 64);
  ctx.lineTo(120, 64);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let k = 0; k < 7; k += 1) {
    const x = 46 + k * 11;
    ctx.beginPath();
    ctx.moveTo(x, 54);
    ctx.lineTo(x, 74);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Palabra / número pintado en el campo como sprite (siempre legible). */
function makeFieldSprite(text, opts = {}) {
  const { fontSize = 96, color = 'rgba(238,255,244,0.8)', w = 256, h = 128, weight = 800 } = opts;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.font = `${weight} ${fontSize}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + fontSize * 0.04);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
  return new THREE.Sprite(mat);
}

/** Etiqueta flotante (sprite) con el nombre del jugador. */
function makeLabelSprite(text, color) {
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 80;
  const ctx = cv.getContext('2d');
  const w = 192;
  const hh = 80;
  ctx.font = '700 40px "Segoe UI", system-ui, sans-serif';
  const tw = Math.min(170, ctx.measureText(text).width + 40);
  const rx = (w - tw) / 2;
  const ry = 14;
  const r = 22;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(rx, ry, tw, 52, r) : ctx.rect(rx, ry, tw, 52);
  ctx.fillStyle = 'rgba(4,14,10,0.86)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = '#f4fff9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 41);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.78, 0.325, 1);
  sp.renderOrder = 30;
  return sp;
}

// ---------------------------------------------------------------------------
// Colorear el muñeco Xbot con la equipación del jugador
// ---------------------------------------------------------------------------
const BONE_NAMES = null; // se rellena al vuelo

function regionDeHueso(nombre, y) {
  const n = String(nombre || '').replace(/^mixamorig:?/, '');
  if (/^(Head|HeadTop_End|Neck)$/.test(n)) return y > 1.655 ? 'hair' : 'skin';
  if (/^(Left|Right)(ForeArm|Hand)/.test(n)) return 'skin';
  if (/^(Left|Right)(Arm|Shoulder)$/.test(n)) return 'jersey';
  if (/^(Spine|Spine1|Spine2)$/.test(n)) return 'jersey';
  if (n === 'Hips') return 'shorts';
  if (/^(Left|Right)UpLeg$/.test(n)) return y > 0.72 ? 'shorts' : 'skin';
  if (/^(Left|Right)Leg$/.test(n)) return y < 0.33 ? 'sock' : 'skin';
  if (/^(Left|Right)(Foot|ToeBase|Toe_End)$/.test(n)) return 'shoe';
  return 'jersey';
}

/** Añade un atributo de color por vértice a la geometría (bind pose). */
function colorizeGeometry(geometry, skeleton, pal) {
  const pos = geometry.attributes.position;
  const si = geometry.attributes.skinIndex;
  const sw = geometry.attributes.skinWeight;
  const colors = new Float32Array(pos.count * 3);
  const bones = skeleton.bones;
  // mapa índice -> rgb
  const cache = new Array(bones.length);
  const rgbOf = (idx, y) => {
    const bone = bones[idx];
    const name = bone ? bone.name : '';
    const reg = regionDeHueso(name, y);
    const key = reg === 'skin' || reg === 'sock' || reg === 'shoe' || reg === 'hair' ? `${reg}` : `${reg}`;
    void key;
    let c = cache[idx];
    if (!c || c.reg !== reg) {
      const hex = pal[reg] || pal.jersey;
      c = { reg, rgb: hexToRgb(hex) };
      cache[idx] = c;
    }
    return c.rgb;
  };
  for (let i = 0; i < pos.count; i += 1) {
    let idx = 0;
    let best = -1;
    if (si) {
      for (let k = 0; k < 4; k += 1) {
        const w = sw ? sw.getComponent(i, k) : k === 0 ? 1 : 0;
        if (w > best) {
          best = w;
          idx = si.getComponent(i, k);
        }
      }
    }
    const y = pos.getY(i);
    const rgb = rgbOf(idx, y);
    colors[i * 3] = rgb[0];
    colors[i * 3 + 1] = rgb[1];
    colors[i * 3 + 2] = rgb[2];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// ---------------------------------------------------------------------------
// Cámaras (misma convención que el visor clásico: yardas, +z al fondo)
// ---------------------------------------------------------------------------
const CAMERAS = [
  { id: 'tv', label: 'TV', yaw: 58, pitch: 19, dist: 19.5, ty: 1.05, tz: 0, fz: 0.5, focus: 'all' },
  { id: 'sky', label: 'Aérea', yaw: 0, pitch: 58, dist: 26, ty: 0, tz: 0, fz: 0.55, focus: 'all' },
  { id: 'qb', label: 'QB', yaw: 0, pitch: 14, dist: 13.5, ty: 1.2, tz: 0, fz: 4.8, focus: 'qb' },
  { id: 'side', label: 'Lateral', yaw: 88, pitch: 10, dist: 26, ty: 1.25, tz: 0, fz: 0.5, focus: 'all' },
  { id: 'ball', label: 'Balón', yaw: 42, pitch: 16, dist: 13, ty: 1.2, tz: 0, fz: 0, focus: 'ball' },
  { id: 'auto', label: 'Auto', yaw: 54, pitch: 19, dist: 19, ty: 1.1, tz: 0, fz: 0.6, focus: 'qb' },
];
const MULTI_CAMS = ['tv', 'sky', 'qb', 'side'];
const TOUR = ['tv', 'qb', 'sky', 'side'];

function makeLookCamera(cam, target) {
  const y = (cam.yaw * Math.PI) / 180;
  const p = (cam.pitch * Math.PI) / 180;
  const cp = Math.cos(p);
  const pos = new THREE.Vector3(
    target.x + cam.dist * Math.sin(y) * cp,
    target.y + cam.dist * Math.sin(p),
    target.z - cam.dist * Math.cos(y) * cp
  );
  return { pos, look: new THREE.Vector3(target.x, target.y, target.z) };
}

// ---------------------------------------------------------------------------
// Visor
// ---------------------------------------------------------------------------
let currentPro = null;

export function isView3DProOpen() {
  return !!currentPro;
}

export function closeView3DPro() {
  if (currentPro) {
    try {
      currentPro.close();
    } catch {
      /* noop */
    }
  }
}

/** Copia la jugada con la x espejada. La cámara de three.js mira desde detrás
 * con +y arriba: en ese sistema +x queda a la IZQUIERDA, al revés que el
 * diagrama 2D (que tiene +x a la derecha). Espejar el modelo hace que el 3D se
 * vea igual que el dibujo: las rutas dejan de "cambiar" al abrir el 3D. */
function mirrorPlayX(raw) {
  if (!raw) return raw;
  const neg = (pt) => (pt && typeof pt === 'object' ? { ...pt, x: -(Number(pt.x) || 0) } : pt);
  const players = (raw.players || []).map((p) => ({
    ...p,
    pos: p.pos ? { x: -(Number(p.pos.x) || 0), y: Number(p.pos.y) || 0 } : p.pos,
    path: Array.isArray(p.path) ? p.path.map(neg) : p.path || null,
    motion: Array.isArray(p.motion) ? p.motion.map(neg) : p.motion || null,
  }));
  const ball = raw.ball
    ? {
        ...raw.ball,
        anchor: raw.ball.anchor ? { x: -(Number(raw.ball.anchor.x) || 0), y: Number(raw.ball.anchor.y) || 0 } : raw.ball.anchor || null,
        path: Array.isArray(raw.ball.path) ? raw.ball.path.map(neg) : raw.ball.path || [],
        passes: Array.isArray(raw.ball.passes)
          ? raw.ball.passes.map((pp) => ({
              ...pp,
              ...(pp.fromPoint ? { fromPoint: { x: -(Number(pp.fromPoint.x) || 0), y: Number(pp.fromPoint.y) || 0 } } : {}),
            }))
          : raw.ball.passes || [],
      }
    : raw.ball;
  return { ...raw, players, ball };
}

/**
 * Abre la vista 3D Pro. Devuelve null si WebGL o el modelo no están disponibles
 * (la app abrirá entonces el visor clásico Canvas 2D).
 */
export async function openView3DPro(opts = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  const play = mirrorPlayX(opts.play);
  if (!play) return null;
  if (!webglSupported()) return null;
  if (currentPro) {
    try {
      currentPro.close();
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

  const sampler = createSampler(play, { qbReads: opts.qbReads !== false, level: opts.level || 'rec' });
  // Trayectorias de motion (previas al snap): se animan en la previa de 0,8 s.
  const motionPaths = new Map();
  for (const p of play.players || []) {
    if (!p || !p.id) continue;
    const g = motionGeometry(p);
    if (g && g.total > 0.08) motionPaths.set(p.id, g);
  }
  const duration = sampler.duration;
  const PRE_SNAP = 0.8; // pausa previa al snap (postura de espera, clip Standing)
  const totalDur = PRE_SNAP + duration;
  const appearance = normalizeAppearance(opts.appearance || getActiveAppearance() || {});
  const theme = resolveTheme(appearance, 'editor');
  const fld = fieldExtents(play);

  // ------------------------------------------------------------------ UI base
  const stage = h('div', { class: 'v3-stage v3-pro-stage' });
  const loading = h('div', { class: 'v3-loading' }, h('span', { class: 'v3-spinner' }), 'Cargando jugadores 3D…');
  stage.append(loading);
  const canvas = h('canvas', { class: 'v3-canvas v3-canvas-pro', 'aria-label': 'Visualización 3D de la jugada' });
  canvas.style.display = 'none';
  stage.append(canvas);
  const hint = h('div', { class: 'v3-hint', text: 'Arrastra para girar · rueda para acercar' });
  stage.append(hint);

  // etiquetas de las 4 vistas (DOM sobre el canvas)
  const quadTags = h('div', { class: 'v3-quads', hidden: true });
  const quadEls = new Map();
  for (const id of MULTI_CAMS) {
    const c = CAMERAS.find((x) => x.id === id);
    const el = h('span', { class: 'v3-quadtag', text: c.label });
    quadEls.set(id, el);
    quadTags.append(el);
  }
  stage.append(quadTags);

  const camChips = h('div', { class: 'v3-cams', role: 'group', 'aria-label': 'Cámara' });
  const camBtns = new Map();
  for (const c of CAMERAS) {
    const b = h('button', {
      type: 'button',
      class: 'v3-chip',
      text: c.label,
      title: `Cámara ${c.label}`,
      onclick: () => {
        sceneState.multi = false;
        multiSet(false);
        sceneState.setPreset(c.id);
        syncChips();
      },
    });
    camBtns.set(c.id, b);
    camChips.append(b);
  }
  const multiBtn = h('button', { type: 'button', class: 'v3-chip', title: 'Ver la jugada en 4 ángulos a la vez', text: '4 vistas' });
  const playBtn = h('button', { type: 'button', class: 'v3-play', title: 'Reproducir (espacio)', 'aria-label': 'Reproducir', html: icon('play', { size: 15 }) });
  const range = h('input', { type: 'range', class: 'v3-range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': 'Progreso de la jugada' });
  const timeEl = h('span', { class: 'v3-time', text: '0,00 s' });
  const speedBtn = h('button', { type: 'button', class: 'v3-chip', title: 'Velocidad de reproducción', text: '1×' });
  const loopBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Repetir en bucle', text: 'Bucle' });
  const routesBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Mostrar las rutas sobre el césped', text: 'Rutas' });
  const labelsBtn = h('button', { type: 'button', class: 'v3-chip is-on', title: 'Mostrar las etiquetas de los jugadores', text: 'Etiquetas' });
  const recBtn = h('button', { type: 'button', class: 'v3-chip v3-chip--rec', title: 'Grabar vídeo: recorrido por 4 cámaras (TV → QB → Aérea → Lateral)', text: 'Grabar' });
  const fullBtn = h('button', { type: 'button', class: 'v3-chip v3-chip--icon', title: 'Pantalla completa', 'aria-label': 'Pantalla completa', html: icon('expand', { size: 13 }) });
  const closeBtn = h('button', { type: 'button', class: 'v3-x', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar vista 3D', html: icon('x', { size: 15 }) });
  const title = h(
    'div',
    { class: 'v3-title' },
    h('span', { class: 'v3-badge', text: '3D' }),
    h('b', { class: 'v3-title-main', text: 'Vista 3D' }),
    h('span', { class: 'v3-playname', text: play.name || '' })
  );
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
  const panel = h(
    'div',
    { class: 'v3-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Vista 3D de la jugada', tabindex: '-1' },
    h('header', { class: 'v3-head' }, title, h('div', { class: 'v3-head-actions' }, closeBtn)),
    stage,
    bar
  );
  const overlay = h('div', { class: 'v3-overlay v3-pro' }, panel);
  document.body.append(overlay);

  // ------------------------------------------------------------- estado UI
  let closed = false;
  let t = 0;
  let playing = true;
  let speed = 1;
  let loop = true;
  let raf = 0;
  let lastTs = 0;
  let W = 960;
  let H = 600;
  let dpr = 1;
  let mixer = null;
  const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

  const sceneState = {
    multi: false,
    presetId: CAMERAS[0].id,
    yaw: CAMERAS[0].yaw,
    pitch: CAMERAS[0].pitch,
    dist: CAMERAS[0].dist,
    goal: { yaw: CAMERAS[0].yaw, pitch: CAMERAS[0].pitch, dist: CAMERAS[0].dist },
    follow: { ty: CAMERAS[0].ty, fz: CAMERAS[0].fz, focus: 'all' },
    target: { x: 0, y: 1.05, z: 2 },
    options: { routes: true, labels: true },
    setPreset(id) {
      const c = CAMERAS.find((x) => x.id === id) || CAMERAS[0];
      sceneState.presetId = c.id;
      sceneState.goal = { yaw: c.yaw, pitch: c.pitch, dist: c.dist };
      sceneState.follow = { ty: c.ty, fz: c.fz, focus: c.focus || 'all' };
      sceneState.target.y = c.ty;
    },
    cutTo(id) {
      const c = CAMERAS.find((x) => x.id === id) || CAMERAS[0];
      sceneState.setPreset(id);
      sceneState.yaw = c.yaw;
      sceneState.pitch = c.pitch;
      sceneState.dist = c.dist;
      sceneState.target = followTarget(c, sampler.sample(0));
    },
  };

  function followTarget(c, snap) {
    const meta = sampler.meta;
    if (c.focus === 'ball' && snap.ball && snap.ball.visible) {
      return {
        x: clamp(snap.ball.x, -fld.half * 0.8, fld.half * 0.8),
        y: clamp(snap.ball.y + 0.25, 0.95, 3.8),
        z: clamp(snap.ball.z, -3, fld.depth - 1),
      };
    }
    const qid = meta.carrierId || meta.qbId || meta.throwerId;
    if (c.focus === 'qb' && qid && snap.players[qid]) {
      const q = snap.players[qid];
      let cx = q.x;
      let cz = q.z;
      if (meta.targetId && meta.targetId !== meta.throwerId && snap.players[meta.targetId]) {
        const tg = snap.players[meta.targetId];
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

  // ------------------------------------------------------------- renderer
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch {
    overlay.remove();
    return null;
  }

  // ---------------------------------------------------------------------------
  // Postproceso: SUPERSAMPLING (se pinta a más resolución de la que se muestra)
  // + MOTION BLUR temporal (media exponencial móvil entre fotogramas:
  //   acc = mix(acc_prev, escena_actual, a), con a dependiente de dt) y pase
  // final con tone mapping ACES + sRGB. La escena se pinta en un render target
  // HalfFloat lineal; el pase final hace la conversión a pantalla.
  // ---------------------------------------------------------------------------
  let usePost = false;
  let rtScene = null;
  let rtAccA = null;
  let rtAccB = null;
  let blendMat = null;
  let finalMat = null;
  let blendQuad = null;
  let finalQuad = null;
  let blendScene = null;
  let finalScene = null;
  let postCam = null;
  let ssFactor = 1.5; // factor de supersampling (1 = nativo, 2 = 2x por eje)
  let lastBlurT = -1;
  let lastBlurPre = false;
  let perfAcc = 0;
  let perfN = 0;
  let perfSkip = 45;
  let perfLock = 0;

  function initPost() {
    try {
      const mkRT = () =>
        new THREE.WebGLRenderTarget(4, 4, {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: true,
          stencilBuffer: false,
        });
      rtScene = mkRT();
      rtAccA = mkRT();
      rtAccB = mkRT();
      postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const geo = new THREE.PlaneGeometry(2, 2);
      const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
      blendMat = new THREE.ShaderMaterial({
        uniforms: { tPrev: { value: null }, tCur: { value: null }, uA: { value: 1 } },
        depthTest: false,
        depthWrite: false,
        vertexShader: VERT,
        fragmentShader:
          'uniform sampler2D tPrev; uniform sampler2D tCur; uniform float uA; varying vec2 vUv;' +
          'void main(){ vec3 p = texture2D(tPrev, vUv).rgb; vec3 c = texture2D(tCur, vUv).rgb; gl_FragColor = vec4(mix(p, c, uA), 1.0); }',
      });
      finalMat = new THREE.ShaderMaterial({
        uniforms: { tMap: { value: null }, uExposure: { value: 1.08 } },
        depthTest: false,
        depthWrite: false,
        vertexShader: VERT,
        fragmentShader:
          'uniform sampler2D tMap; uniform float uExposure; varying vec2 vUv;' +
          'vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }' +
          'vec3 aces(vec3 c){' +
          '  const mat3 inM = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777));' +
          '  const mat3 outM = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));' +
          '  c *= uExposure / 0.6; c = inM * c; c = RRTAndODTFit(c); c = outM * c; return clamp(c, 0.0, 1.0);' +
          '}' +
          'vec3 toSRGB(vec3 c){ return mix(pow(c, vec3(1.0/2.4))*1.055 - 0.055, c*12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }' +
          'void main(){ vec3 col = texture2D(tMap, vUv).rgb; col = aces(col); col = toSRGB(col); gl_FragColor = vec4(col, 1.0); }',
      });
      blendQuad = new THREE.Mesh(geo, blendMat);
      blendQuad.frustumCulled = false;
      finalQuad = new THREE.Mesh(geo, finalMat);
      finalQuad.frustumCulled = false;
      blendScene = new THREE.Scene();
      blendScene.add(blendQuad);
      finalScene = new THREE.Scene();
      finalScene.add(finalQuad);
      // el tone mapping y el espacio de color los hace el pase final
      renderer.toneMapping = THREE.NoToneMapping;
      usePost = true;
    } catch {
      usePost = false;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
    }
  }
  initPost();

  let cast = null;
  try {
    cast = await loadCast();
  } catch {
    try {
      renderer.dispose();
    } catch {
      /* noop */
    }
    overlay.remove();
    return null;
  }
  if (closed) return null;

  const scene = new THREE.Scene();
  {
    // cielo nocturno con degradado (de casi negro arriba a verde profundo abajo)
    const skyCv = document.createElement('canvas');
    skyCv.width = 8;
    skyCv.height = 256;
    const sc = skyCv.getContext('2d');
    const sg = sc.createLinearGradient(0, 0, 0, 256);
    sg.addColorStop(0, '#020a08');
    sg.addColorStop(0.5, '#07160f');
    sg.addColorStop(0.8, '#0d251b');
    sg.addColorStop(1, '#143a2a');
    sc.fillStyle = sg;
    sc.fillRect(0, 0, 8, 256);
    const skt = new THREE.CanvasTexture(skyCv);
    skt.colorSpace = THREE.SRGBColorSpace;
    scene.background = skt;
  }
  scene.fog = new THREE.Fog('#0b1e18', 46, 130);

  // luces
  const hemi = new THREE.HemisphereLight(0xdcebff, 0x1f3a29, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.35);
  sun.position.set(-13, 22, -10);
  sun.target.position.set(0, 0, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9fc9ff, 0.4);
  fill.position.set(14, 10, 20);
  scene.add(fill);
  // luz de recorte fría desde atrás: separa las siluetas del fondo
  const rim = new THREE.DirectionalLight(0x7fb8ff, 0.7);
  rim.position.set(16, 11, -16);
  scene.add(rim);

  // césped exterior (fuera del campo)
  const apronGeo = new THREE.PlaneGeometry(fld.width + 26, fld.depth + fld.behind + 26);
  const apronMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(COL.apron), roughness: 1 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.02, (fld.depth - fld.behind) / 2);
  apron.receiveShadow = true;
  scene.add(apron);

  // rutas (para pintar en la textura)
  function buildRouteLines() {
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
        // mismo trazo (con curvas suaves) que el diagrama 2D
        const mp = smoothChain(p.pos, p.motion).map((q) => ({ x: q.x, z: q.y }));
        out.push({ color, dashed: true, pts: mp });
      }
      if (Array.isArray(p.path) && p.path.length) {
        const ini = startPos(p);
        const rp = smoothChain(ini, p.path).map((q) => ({ x: q.x, z: q.y }));
        out.push({ color, dashed: false, pts: rp });
      }
    }
    return out;
  }
  const routeLines = buildRouteLines();

  // plano del campo
  const D = fld.behind + fld.depth;
  let fieldTex = buildFieldTexture(play, fld, routeLines, true);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: fieldTex,
    roughness: 0.92,
    metalness: 0,
  });
  const field = new THREE.Mesh(new THREE.PlaneGeometry(fld.width, D), fieldMat);
  field.rotation.x = -Math.PI / 2;
  field.position.set(0, 0, (fld.depth - fld.behind) / 2);
  field.receiveShadow = true;
  scene.add(field);

  // números de yarda y rótulo de la end zone (sprites: siempre legibles)
  const fieldTexts = new THREE.Group();
  scene.add(fieldTexts);
  const finCampo = fld.depth - fld.ez;
  for (let zz = 5; zz <= finCampo - 2.5; zz += 5) {
    for (const lado of [-1, 1]) {
      const sp = makeFieldSprite(String(zz), { fontSize: 110, color: 'rgba(236,255,243,0.82)' });
      sp.position.set(lado * (fld.half - 2.2), 0.05, zz);
      sp.scale.set(1.25, 0.62, 1);
      fieldTexts.add(sp);
    }
  }
  {
    const sp = makeFieldSprite('TOUCHDOWN', { fontSize: 92, color: 'rgba(236,255,243,0.36)', w: 1024, h: 160 });
    sp.position.set(0, 0.05, finCampo + fld.ez / 2);
    sp.scale.set(11, 1.7, 1);
    fieldTexts.add(sp);
  }

  // postes naranjas (pylons) en las esquinas de la end zone
  {
    const pyGeo = new THREE.BoxGeometry(0.14, 0.56, 0.14);
    const pyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#ff7a1a'), emissive: new THREE.Color('#ff5a00'), emissiveIntensity: 0.35, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      for (const zz of [finCampo + 0.12, fld.depth - 0.12]) {
        const py = new THREE.Mesh(pyGeo, pyMat);
        py.position.set(sx * (fld.half - 0.16), 0.28, zz);
        py.castShadow = true;
        scene.add(py);
      }
    }
  }
  // logotipo tenue en el centro del campo
  {
    const lg = makeFieldSprite('FLAG PLAYS', { fontSize: 112, color: 'rgba(236,255,243,0.14)', w: 1024, h: 160, weight: 900 });
    lg.position.set(0, 0.04, finCampo / 2);
    lg.scale.set(7.2, 1.15, 1);
    fieldTexts.add(lg);
  }

  // ------------------------------------------------------------- estadio
  // Tribunas con público a los lados y al fondo, muro perimetral y torres de luz.
  {
    const standTex = standTexture();
    const standMat = new THREE.MeshStandardMaterial({ map: standTex, color: new THREE.Color('#aebbb5'), roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#0a1814'), roughness: 0.9, side: THREE.DoubleSide });
    const railMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#1a2f27'), roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    function quad(p1, p2, p3, p4, mat, uRep = 1) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p1, ...p2, ...p3, ...p4], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, uRep, 0, uRep, 1, 0, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = false;
      scene.add(m);
      return m;
    }
    const H = 0.55; // alto del muro delantero
    const yTop = 6.2;
    // gradas laterales (x = ±)
    for (const side of [-1, 1]) {
      const x0 = side * (fld.half + 2.3);
      const x1 = side * (fld.half + 11.5);
      const z0 = -fld.behind - 8;
      const z1 = fld.depth + 8;
      // público (plano inclinado)
      quad([x0, H, z0], [x0, H, z1], [x1, yTop, z1], [x1, yTop, z0], standMat, (z1 - z0) / 13);
      // muro delantero
      quad([x0, 0, z0], [x0, 0, z1], [x0, H, z1], [x0, H, z0], wallMat);
      // remate superior
      quad([x1, yTop, z0], [x1, yTop, z1], [x1, yTop + 0.5, z1], [x1, yTop + 0.5, z0], railMat);
      // parte de atrás (tapa el cielo)
      quad([x1 + side * 0.6, 0, z0], [x1 + side * 0.6, 0, z1], [x1 + side * 0.6, yTop + 1.4, z1], [x1 + side * 0.6, yTop + 1.4, z0], wallMat);
    }
    // gradas de fondo (detrás de la end zone) y de la banda cercana
    for (const [zf, zb, zdir] of [
      [fld.depth + 2.2, fld.depth + 10.5, 1],
      [-fld.behind - 2.2, -fld.behind - 10.5, -1],
    ]) {
      const xa = -(fld.half + 9);
      const xb = fld.half + 9;
      quad([xa, H, zf], [xb, H, zf], [xb, yTop, zb], [xa, yTop, zb], standMat, (xb - xa) / 13);
      quad([xa, 0, zf], [xb, 0, zf], [xb, H, zf], [xa, H, zf], wallMat);
      quad([xa, yTop, zb], [xb, yTop, zb], [xb, yTop + 0.5, zb], [xa, yTop + 0.5, zb], railMat);
      const zback = zb + zdir * 0.6;
      quad([xa, 0, zback], [xb, 0, zback], [xb, yTop + 1.4, zback], [xa, yTop + 1.4, zback], wallMat);
    }

    // torres de luz en las cuatro esquinas
    const poleMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#0f1d19'), roughness: 0.5, metalness: 0.5 });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3cf') });
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 12.5, 8);
    const lampGeo = new THREE.BoxGeometry(2.6, 1.0, 0.35);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * (fld.half + 11.2);
        const pz = sz > 0 ? fld.depth + 9.2 : -fld.behind - 9.2;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(px, 6.25, pz);
        scene.add(pole);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(px, 12.6, pz);
        lamp.lookAt(0, 0, (fld.depth - fld.behind) / 2);
        scene.add(lamp);
        // halo suave
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: dotTexture(), color: 0xfff0c8, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        halo.position.set(px, 12.6, pz);
        halo.scale.set(9, 9, 1);
        scene.add(halo);
      }
    }
  }

  // ------------------------------------------------------------- jugadores
  const players = [];
  const playersById = new Map();
  const matCache = new Map();

  function makePalette(p) {
    let vis;
    try {
      vis = resolvePlayerVisual(p, appearance, theme);
    } catch {
      vis = { fill: p.team === 'defense' ? '#ff7a5c' : '#f0fbf4', ink: '#08120c', size: 1 };
    }
    const fill = /^#[0-9a-f]{6}$/i.test(vis.fill || '') ? vis.fill : p.team === 'defense' ? '#ff7a5c' : '#f0fbf4';
    const hj = hashStr(p.id + p.label);
    const esDef = p.team === 'defense';
    const [r, g, b] = hexToRgb(fill);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return {
      jersey: fill,
      pants: tone(fill, esDef ? -0.8 : -0.84),
      sock: COL.sock,
      shoe: COL.shoe,
      skin: SKINS[hj % SKINS.length],
      hair: HAIRS[(hj >> 3) % HAIRS.length],
      dot: fill,
      ink: lum > 0.5 ? '#0a1410' : '#f4fff9',
      numInk: lum > 0.55 ? tone(fill, -0.86) : '#f4fff9',
      size: 0.95 + Math.max(-0.11, Math.min(0.13, ((Number(vis.size) || 1) - 1) * 0.22)),
      variant: (hj >> 2) % 8,
      num: String(p.number ?? '').trim() || '',
      hj,
    };
  }

  function matFor(hex, rough) {
    const key = `${hex}|${rough}`;
    let m = matCache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: rough, metalness: 0.0 });
      matCache.set(key, m);
    }
    return m;
  }
  function partDeMaterial(name) {
    const n = String(name || '').toLowerCase();
    if (n.includes('skin')) return 'skin';
    if (n.includes('eye') || n.includes('brow') || n.includes('teeth')) return 'eye';
    if (n.includes('hair')) return 'hair';
    if (n.includes('shirt') || n.includes('jacket')) return 'jersey';
    if (n.includes('pant')) return 'pants';
    if (n.includes('sock')) return 'sock';
    if (n.includes('shoe')) return 'shoe';
    return 'jersey';
  }

  for (const p of play.players || []) {
    if (!p || !p.id) continue;
    const pal = makePalette(p);
    const v = cast[CAST_BY_HASH[pal.variant] || 0] || cast[0];
    if (!v) continue;
    const inst = skeletonClone(v.gltf.scene);
    const meshes = [];
    inst.traverse((o) => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      const part = partDeMaterial(o.material?.name || '');
      let m;
      if (part === 'skin') m = matFor(pal.skin, 0.6);
      else if (part === 'eye') m = matFor('#1a1310', 0.35);
      else if (part === 'hair') m = matFor(pal.hair, 0.55);
      else if (part === 'pants') m = matFor(pal.pants, 0.92);
      else if (part === 'sock') m = matFor(pal.sock, 0.9);
      else if (part === 'shoe') m = matFor(pal.shoe, 0.55);
      else m = matFor(pal.jersey, 0.86);
      o.material = m;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      meshes.push(o);
    });
    const wrapper = new THREE.Group();
    const scl = ((v.h || 1.98) / (v.hModel || 4.7)) * pal.size;
    inst.scale.setScalar(scl);
    inst.position.y = -(v.restMinY || 0) * scl;
    wrapper.add(inst);
    scene.add(wrapper);

    // animaciones: Idle / Walk / Run del propio variante
    const mix = new THREE.AnimationMixer(inst);
    const clips = v.gltf.animations || [];
    const findClip = (re) => clips.find((c) => re.test(c.name)) || null;
    const cIdle = findClip(/(^|_)Idle$/i);
    const cWalk = findClip(/(^|_)Walk$/i);
    const cRun = findClip(/(^|_)Run$/i);
    const cStand = findClip(/(^|_)Standing$/i);
    const cJump = findClip(/(^|_)RunningJump$/i);
    const actions = {};
    for (const [k, clip] of Object.entries({ idle: cIdle, walk: cWalk, run: cRun, stand: cStand, jump: cJump })) {
      if (!clip) continue;
      const a = mix.clipAction(clip);
      a.play();
      a.setEffectiveWeight(k === 'idle' ? 1 : 0);
      actions[k] = a;
    }
    // huesos: UpperArmL/R → LowerArmL/R → PalmL/R (el . se quita al cargar)
    const bn = (n) => inst.getObjectByName(n) || null;
    const bones = {
      rArm: bn('UpperArmR'),
      rFore: bn('LowerArmR'),
      rPalm: bn('PalmR'),
      rHand: bn('MiddleHandR') || bn('PalmR'),
      lArm: bn('UpperArmL'),
      lFore: bn('LowerArmL'),
      lPalm: bn('PalmL'),
      lHand: bn('MiddleHandL') || bn('PalmL'),
      torso: bn('Torso'),
      head: bn('Head'),
      hips: bn('Hips'),
    };

    const pl = { player: p, pal, wrapper, inst, meshes, mixer: mix, actions, bones, label: null, numFront: null, numBack: null, scale: scl, hSm: null, lastWT: 0, animT: 0, prevT: null, blob: null, blobOff: 0 };

    // dorsal: plano con el número en el pecho y otro en la espalda
    {
      const numTxt = String(p.number ?? '').trim() || String(1 + ((pal.hj * 37) % 89));
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 256;
      const nc = cv.getContext('2d');
      nc.font = '900 172px "Segoe UI", system-ui, sans-serif';
      nc.textAlign = 'center';
      nc.textBaseline = 'middle';
      nc.fillStyle = pal.numInk;
      nc.fillText(numTxt, 128, 136);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      const mkPlane = (w, h) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.renderOrder = 4;
        scene.add(m);
        return m;
      };
      pl.numFront = mkPlane(0.42, 0.42);
      pl.numBack = mkPlane(0.52, 0.52);
      pl.numTxt = numTxt;
      pl.numMat = mat;
      pl.numTex = tex;
      pl.numVis = false;
    }
    players.push(pl);
    playersById.set(p.id, pl);
  }

  // sombras de contacto (blob) bajo cada jugador: los asientan en el césped
  {
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 128;
    const cc = cv.getContext('2d');
    const rg = cc.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.62)');
    rg.addColorStop(0.55, 'rgba(0,0,0,0.34)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    cc.fillStyle = rg;
    cc.fillRect(0, 0, 128, 128);
    const btex = new THREE.CanvasTexture(cv);
    const bmat = new THREE.MeshBasicMaterial({ map: btex, transparent: true, opacity: 0.55, depthWrite: false });
    const bgeo = new THREE.PlaneGeometry(1, 1);
    let bi = 0;
    for (const pl of players) {
      const m = new THREE.Mesh(bgeo, bmat);
      m.rotation.x = -Math.PI / 2;
      m.scale.set(1.05 * pl.pal.size, 0.78 * pl.pal.size, 1);
      m.position.set(0, 0.013 + bi * 0.0004, 0);
      m.renderOrder = 1;
      scene.add(m);
      pl.blob = m;
      pl.blobOff = bi * 0.0004;
      bi += 1;
    }
  }

  // etiquetas (sprites): escena HUD aparte; se pintan nítidas encima del blur
  const hudScene = new THREE.Scene();
  const labelsGroup = new THREE.Group();
  hudScene.add(labelsGroup);
  for (const pl of players) {
    const txt = String(pl.player.label || '').slice(0, 3);
    if (!txt) continue;
    const sp = makeLabelSprite(txt, pl.pal.dot);
    sp.position.set(0, 2.45, 0);
    labelsGroup.add(sp);
    pl.label = sp;
  }

  // balón: huso puntiagudo de fútbol americano (LatheGeometry)
  const ballGeo = (() => {
    const pts = [];
    const L = 0.17; // semilongitud (yd)
    const R = 0.105; // radio máximo
    const N = 28;
    for (let i = 0; i <= N; i += 1) {
      const t = (i / N) * 2 - 1;
      const r = Math.max(0.0008, R * Math.pow(Math.max(0, 1 - t * t), 0.6));
      pts.push(new THREE.Vector2(r, t * L));
    }
    const g = new THREE.LatheGeometry(pts, 24);
    g.rotateX(Math.PI / 2); // eje largo → z
    return g;
  })();
  const ballTex = footballTexture();
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5, metalness: 0.05 });
  const ballMesh = new THREE.Mesh(ballGeo, ballMat);
  ballMesh.castShadow = true;
  ballMesh.visible = false;
  scene.add(ballMesh);

  // línea de puntitos del pase (Points)
  let trailPoints = null;
  const trailTexture = dotTexture();
  function rebuildTrail() {
    if (trailPoints) {
      scene.remove(trailPoints);
      trailPoints.geometry.dispose();
      trailPoints = null;
    }
    const flights = sampler.flights || [];
    if (!flights.length) return;
    const arr = [];
    for (const f of flights) {
      const N = 26;
      for (let i = 0; i <= N; i += 1) {
        const u = i / N;
        arr.push(
          f.x0 + (f.x1 - f.x0) * u,
          1.55 + (1.25 - 1.55) * u + (f.apex || 0.8) * 4 * u * (1 - u),
          f.z0 + (f.z1 - f.z0) * u
        );
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.PointsMaterial({
      map: trailTexture,
      size: 0.28,
      transparent: true,
      depthWrite: false,
      color: 0xfff2cc,
      sizeAttenuation: true,
      alphaTest: 0.05,
    });
    trailPoints = new THREE.Points(g, m);
    trailPoints.renderOrder = 5;
    scene.add(trailPoints);
  }
  rebuildTrail();

  // cámara three
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 220);

  // ------------------------------------------------------------- render
  function applyCamera(camDef, target) {
    const look = makeLookCamera(camDef, target);
    camera.position.copy(look.pos);
    camera.lookAt(look.look);
    camera.near = 0.3;
    camera.far = 160;
  }

  const tmpV = new THREE.Vector3();
  const tmpTorso = new THREE.Vector3();
  const tmpHandA = new THREE.Vector3();
  const tmpHandB = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpQ2 = new THREE.Quaternion();
  const ZAXIS = new THREE.Vector3(0, 0, 1);

  // ---- poses de brazos (lanzar / recibir) con "aiming" en espacio mundo ---
  // Se gira cada hueso para que apunte en una dirección deseada, aplicando la
  // rotación en el espacio del padre (premultiply). Así el brazo no se retuerce
  // ni vuelve a la T-pose: parte de la pose de la animación y se superpone.
  const qId = new THREE.Quaternion();
  const qA = new THREE.Quaternion();
  const qP = new THREE.Quaternion();
  const qD = new THREE.Quaternion();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const vTgt = new THREE.Vector3();
  const vTgt2 = new THREE.Vector3();

  function aimBone(bone, child, dirWorld, weight) {
    if (!bone || !child || weight <= 0.001) return;
    bone.updateWorldMatrix(true, false);
    child.updateWorldMatrix(true, false);
    vA.setFromMatrixPosition(bone.matrixWorld);
    vB.setFromMatrixPosition(child.matrixWorld);
    vC.subVectors(vB, vA);
    if (vC.lengthSq() < 1e-9) return;
    vC.normalize();
    qA.setFromUnitVectors(vC, dirWorld);
    if (weight < 0.999) qA.slerp(qId, 1 - weight);
    bone.parent.getWorldQuaternion(qP); // con escala incluida: getWorldQuaternion la descompone bien
    qD.copy(qP).invert().multiply(qA).multiply(qP);
    bone.quaternion.premultiply(qD);
    bone.updateWorldMatrix(false, true);
  }

  /** Dirección local (x: +izquierda del muñeco, y: arriba, z: al frente) → mundo. */
  function localDir(h, x, y, z) {
    const c = Math.cos(h);
    const s = Math.sin(h);
    return vDir.set(x * c + z * s, y, -x * s + z * c).normalize();
  }

  function lerp3v(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }

  function poseOverrides(pl, snap, time) {
    const meta = sampler.meta;
    if (!pl.bones) return;
    const id = pl.player.id;
    const st = snap.players[id];
    const h = st ? st.heading : 0;
    const { bones } = pl;
    if (!bones.rArm || !bones.rFore || !bones.rPalm || !bones.lArm || !bones.lFore || !bones.lPalm) return;
    pl.wrapper.updateWorldMatrix(true, true);

    // Apunta ambos brazos del jugador hacia un punto del mundo (las manos del
    // otro jugador): así la entrega se ve claramente dirigida al receptor.
    const aimArmsAt = (target, weight, spread) => {
      const me = snap.players[id];
      if (!me || !target) return;
      const dx = target.x - me.x;
      const dz = target.z - me.z;
      const dy = (target.y != null ? target.y : 1.05) - 1.34;
      const L = Math.hypot(dx, dy, dz) || 1;
      const fx = dx / L;
      const fy = dy / L;
      const fz = dz / L;
      const lx = Math.cos(me.heading);
      const lz = -Math.sin(me.heading);
      for (const [arm, fore, palm, side] of [
        [bones.lArm, bones.lFore, bones.lPalm, 1],
        [bones.rArm, bones.rFore, bones.rPalm, -1],
      ]) {
        vTgt.set(fx + side * spread * lx, fy + 0.04, fz + side * spread * lz).normalize();
        aimBone(arm, fore, vTgt, weight);
        vTgt2.set(fx + side * spread * 0.45 * lx, fy - 0.02, fz + side * spread * 0.45 * lz).normalize();
        aimBone(fore, palm, vTgt2, weight);
      }
    };

    // ---- 1) lanzar / recibir (vale para pases encadenados: cada tramo tiene
    //         su lanzador y su receptor) ----
    let throwW = 0;
    let throwDt = 0;
    let catchW = 0;
    let catchDt = 0;
    for (const f of sampler.flights || []) {
      if (f.fromId === id) {
        const dt = time - f.t0;
        if (dt > -0.44 && dt < 0.46) {
          const w = Math.min(clamp((dt + 0.44) / 0.16, 0, 1), clamp(1 - (dt - 0.16) / 0.28, 0, 1));
          if (w > throwW) {
            throwW = w;
            throwDt = dt;
          }
        }
      }
      if (f.toId === id) {
        const dt = time - f.t1;
        if (dt > -0.5 && dt < 0.62) {
          const w = Math.min(clamp((dt + 0.5) / 0.2, 0, 1), clamp(1 - (dt - 0.28) / 0.34, 0, 1));
          if (w > catchW) {
            catchW = w;
            catchDt = dt;
          }
        }
      }
    }
    if (throwW > 0.001) {
      const dt = throwDt;
      const w = throwW;
      const u = clamp((dt + 0.42) / 0.42, 0, 1); // 0 = armado atrás, 1 = suelta
      const e = u * u * (3 - 2 * u);
      const f2 = clamp(dt / 0.28, 0, 1); // seguimiento
      let up = lerp3v([-0.55, 0.28, -0.78], [-0.28, 0.55, 0.78], e);
      up = lerp3v(up, [-0.12, -0.25, 0.96], f2);
      let fo = lerp3v([-0.12, 0.9, 0.12], [-0.12, 0.78, 0.6], e);
      fo = lerp3v(fo, [-0.05, -0.05, 0.99], f2);
      aimBone(bones.rArm, bones.rFore, localDir(h, up[0], up[1], up[2]), w);
      aimBone(bones.rFore, bones.rPalm, localDir(h, fo[0], fo[1], fo[2]), w);
      aimBone(bones.lArm, bones.lFore, localDir(h, 0.36, 0.06, 0.93), w * 0.85);
      aimBone(bones.lFore, bones.lPalm, localDir(h, 0.22, 0.2, 0.95), w * 0.85);
    }
    if (catchW > 0.001) {
      const dt = catchDt;
      const w = catchW;
      const k = clamp(dt / 0.3, 0, 1);
      for (const [arm, fore, palm, side] of [
        [bones.lArm, bones.lFore, bones.lPalm, 1],
        [bones.rArm, bones.rFore, bones.rPalm, -1],
      ]) {
        const up = lerp3v([side * 0.34, 0.22, 0.91], [side * 0.16, 0.02, 0.98], k);
        const fo = lerp3v([side * 0.2, 0.58, 0.79], [-side * 0.28, 0.38, 0.88], k);
        aimBone(arm, fore, localDir(h, up[0], up[1], up[2]), w);
        aimBone(fore, palm, localDir(h, fo[0], fo[1], fo[2]), w);
      }
    }

    // ---- 2) snap: el center pasa el balón hacia atrás (a su QB) y el QB lo
    //         recibe con las manos delante ----
    if (sampler.snap) {
      const sg = sampler.snap;
      // empieza justo en el snap: antes, el center espera con el balón en la mano
      if (time > sg.t0 - 0.02 && time < sg.t1 + 0.24) {
        const w = Math.min(clamp((time - (sg.t0 - 0.02)) / 0.12, 0, 1), clamp(1 - (time - sg.t1) / 0.24, 0, 1));
        if (w > 0.001) {
          if (id === sg.fromId) {
            // center: entrega el balón al QB que tiene detrás
            const q = snap.players[sg.toId];
            aimArmsAt(q ? { x: q.x, y: 1.02, z: q.z } : null, w, 0.22);
          } else if (id === sg.toId) {
            // QB: recibe con las manos tendidas hacia el center
            const c = snap.players[sg.fromId];
            aimArmsAt(c ? { x: c.x, y: 1.0, z: c.z } : null, w, 0.26);
          }
        }
      }
    }

    // ---- 3) entregas y laterales: el que entrega extiende los brazos hacia el
    //         receptor y el receptor abre las manos hacia el balón ----
    for (const hf of sampler.handoffs || []) {
      if (time < hf.t0 - 0.18 || time > hf.t1 + 0.24) continue;
      const w = Math.min(clamp((time - (hf.t0 - 0.18)) / 0.16, 0, 1), clamp(1 - (time - hf.t1) / 0.24, 0, 1));
      if (w <= 0.001) continue;
      const esPitch = hf.kind === 'pitch';
      if (id === hf.fromId) {
        // el que entrega apunta los brazos al receptor
        const o = snap.players[hf.toId];
        aimArmsAt(o ? { x: o.x, y: 1.05, z: o.z } : null, w * (esPitch ? 0.8 : 1), esPitch ? 0.24 : 0.2);
      } else if (id === hf.toId) {
        // el que recibe abre las manos hacia el que entrega
        const o = snap.players[hf.fromId];
        aimArmsAt(o ? { x: o.x, y: 1.05, z: o.z } : null, w, 0.28);
      }
    }
  }

  function updateWorld(time, dt, preSnap = false, rawT = time) {
    const snap = sampler.sample(time);
    const meta = sampler.meta;
    const fls = sampler.flights || [];
    const lastFl = fls[fls.length - 1];
    // pases profundos: el receptor salta a por el balón (clip RunningJump)
    const deepCatch = !!(lastFl && lastFl.apex >= 1.25 && lastFl.dist >= 8);
    // jugadores
    for (const pl of players) {
      const s = snap.players[pl.player.id];
      if (!s) continue;
      const plw = pl.wrapper;
      // rumbo suavizado: al cambiar de dirección el muñeco gira progresivamente.
      // Antes del snap todos miran a la línea: la ofensiva al fondo (+z), la
      // defensa hacia la ofensiva (-z). Así el QB espera de cara al campo,
      // pegado al center, y al snap gira suavemente hacia su ruta.
      // --- motion previo al snap: en la previa el jugador se desplaza por su
      // trayectoria de motion hasta el inicio de su ruta (el reloj aún no corre).
      const mg = preSnap ? motionPaths.get(pl.player.id) || null : null;
      let posX = s.x;
      let posZ = s.z;
      let motionDir = null;
      let motionSpeed = 0;
      if (mg) {
        const u = clamp(rawT / PRE_SNAP, 0, 1);
        const ue = u * u * (3 - 2 * u);
        const d = ue * mg.total;
        const pt = geometryAt(mg, d);
        posX = pt.x;
        posZ = pt.y;
        motionSpeed = mg.total / Math.max(0.25, PRE_SNAP);
        const a = geometryAt(mg, Math.max(0, d - 0.3));
        const b = geometryAt(mg, Math.min(mg.total, d + 0.3));
        if (Math.hypot(b.x - a.x, b.y - a.y) > 0.02) motionDir = Math.atan2(b.x - a.x, b.y - a.y);
      }
      const hasMotion = motionPaths.has(pl.player.id);
      // rumbo suavizado: al cambiar de dirección el muñeco gira progresivamente.
      // Antes del snap todos miran a la línea: la ofensiva al fondo (+z), la
      // defensa hacia la ofensiva (-z). Así el QB espera de cara al campo,
      // pegado al center, y al snap gira suavemente hacia su ruta.
      const rawH = motionDir != null ? motionDir : preSnap ? (pl.player.team === 'defense' ? Math.PI : 0) : s.heading;
      if (pl.hSm == null || Math.abs(time - (pl.lastWT ?? 0)) > 0.3) pl.hSm = rawH;
      else {
        let dh = rawH - pl.hSm;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        pl.hSm += dh * (1 - Math.exp(-(dt || 0.016) * 12));
      }
      pl.lastWT = time;
      const hDir = pl.hSm;
      plw.position.set(posX, 0, posZ);
      plw.rotation.y = hDir;
      plw.scale.setScalar(pl.pal.size);
      if (pl.blob) pl.blob.position.set(posX, 0.013 + pl.blobOff, posZ);
      // animación según velocidad
      const sp = mg ? motionSpeed : s.speed;
      const idleW = clamp(1 - sp / 1.4, 0, 1);
      const runW = clamp((sp - 2.2) / 2.6, 0, 1);
      const walkW = Math.max(0, 1 - idleW - runW);
      const { actions, mixer: mx } = pl;
      // --- clip de espera (pre-snap): postura Standing; se funde con la carrera
      // en los primeros 0,24 s tras el snap. Los que llevan motion ya vienen
      // corriendo de la previa: enlazan directo con su ruta. ---
      const standW = preSnap ? (mg ? 0 : 1) : clamp(1 - time / 0.24, 0, 1) * (hasMotion ? 0 : 1);
      if (actions.stand) {
        actions.stand.setEffectiveWeight(standW);
        actions.stand.time = rawT % actions.stand.getClip().duration;
      }
      // --- salto en pases profundos: clip RunningJump centrado en la recepción ---
      let jumpW = 0;
      let jumpTime = 0;
      if (actions.jump && deepCatch && meta.targetId === pl.player.id && meta.catchAt != null && !preSnap) {
        const dtc = time - meta.catchAt;
        const jd = actions.jump.getClip().duration;
        if (dtc > -0.42 && dtc < 0.46) {
          jumpW = clamp(Math.min((dtc + 0.42) / 0.16, (0.46 - dtc) / 0.16), 0, 1);
          const span = Math.min(0.88, jd - 0.02);
          jumpTime = clamp(((dtc + 0.42) / 0.88) * span, 0, span);
        }
      }
      if (actions.jump) {
        actions.jump.setEffectiveWeight(jumpW);
        actions.jump.time = jumpTime;
      }
      const wBase = (1 - standW) * (1 - jumpW);
      if (actions.idle) actions.idle.setEffectiveWeight(idleW * wBase);
      if (actions.walk) actions.walk.setEffectiveWeight(walkW * wBase);
      if (actions.run) actions.run.setEffectiveWeight(runW * wBase);
      // Fase de animación continua: se integra la velocidad de cada clip en vez
      // de calcular t*timeScale (que hacía saltar la zancada al cambiar de
      // velocidad). El ciclo de piernas ya nunca da tirones.
      const walkRate = clamp((1.04 * sp) / 1.55, 0.3, 2.2);
      const runRate = clamp((0.88 * sp) / 4.7, 0.4, 2.4);
      const blendRate = runW > 0.001 ? walkW * walkRate + runW * runRate : walkRate;
      if (pl.prevT == null || Math.abs(time - pl.prevT) > 0.3) pl.animT = time * blendRate;
      else pl.animT += (time - pl.prevT) * blendRate;
      pl.prevT = time;
      if (actions.walk) actions.walk.time = pl.animT % actions.walk.getClip().duration;
      if (actions.run) actions.run.time = pl.animT % actions.run.getClip().duration;
      if (actions.idle) actions.idle.time = time % actions.idle.getClip().duration;
      mx.update(0);
      poseOverrides(pl, snap, time);
      // dorsales pegados al torso (siguen el balanceo de la animación)
      if (pl.numFront && pl.bones.torso) {
        pl.bones.torso.getWorldPosition(tmpTorso);
        const fwdx = Math.sin(hDir);
        const fwdz = Math.cos(hDir);
        const off = 0.158 * pl.pal.size;
        pl.numFront.position.set(tmpTorso.x + fwdx * off, tmpTorso.y + 0.045, tmpTorso.z + fwdz * off);
        pl.numFront.rotation.set(0, hDir, 0);
        pl.numBack.position.set(tmpTorso.x - fwdx * off, tmpTorso.y + 0.075, tmpTorso.z - fwdz * off);
        pl.numBack.rotation.set(0, hDir + Math.PI, 0);
        pl.numVis = true;
      }
      if (pl.label) {
        pl.label.position.set(posX, 2.52, posZ);
        pl.label.visible = sceneState.options.labels;
      }
    }
    // anclas de las manos (posición real de las manos según el esqueleto animado)
    const handMid = new Map();
    const handR = new Map();
    for (const pl of players) {
      const bb = pl.bones;
      if (!bb || !bb.lHand || !bb.rHand) continue;
      bb.lHand.getWorldPosition(tmpHandA);
      bb.rHand.getWorldPosition(tmpHandB);
      handMid.set(pl.player.id, {
        x: (tmpHandA.x + tmpHandB.x) / 2,
        y: (tmpHandA.y + tmpHandB.y) / 2 + 0.015,
        z: (tmpHandA.z + tmpHandB.z) / 2,
      });
      handR.set(pl.player.id, { x: tmpHandB.x, y: tmpHandB.y + 0.015, z: tmpHandB.z });
    }
    // balón: anclado a las manos REALES (se ve de dónde sale y a dónde llega)
    const b = snap.ball;
    if (b && b.visible) {
      ballMesh.visible = true;
      let bx = b.x;
      let by = b.y;
      let bz = b.z;
      const smk = (x) => {
        const c = clamp(x, 0, 1);
        return c * c * (3 - 2 * c);
      };
      const hmOf = (id2) => (id2 ? handMid.get(id2) : null);
      if (b.held && b.owner) {
        // en las manos del que lo tiene
        const hm = hmOf(b.owner);
        if (hm) {
          bx = hm.x;
          by = hm.y;
          bz = hm.z;
          // si va a lanzar en breve, el balón pasa a su mano derecha (armado)
          for (const fl of sampler.flights || []) {
            if (fl.fromId === b.owner && time > fl.t0 - 0.42 && time < fl.t0) {
              const r = handR.get(b.owner);
              if (r) {
                const k = smk((time - (fl.t0 - 0.42)) / 0.42);
                bx += (r.x - bx) * k;
                by += (r.y - by) * k;
                bz += (r.z - bz) * k;
              }
            }
          }
        }
      } else if (b.kind === 'snap' || b.kind === 'handoff' || b.kind === 'pitch') {
        // de las manos del que entrega a las del que recibe
        const a = hmOf(b.from);
        const c = hmOf(b.to);
        if (a && c) {
          const k = smk(b.u);
          const arc = b.kind === 'pitch' ? 0.24 : 0.035;
          bx = a.x + (c.x - a.x) * k;
          bz = a.z + (c.z - a.z) * k;
          by = a.y + (c.y - a.y) * k + arc * 4 * b.u * (1 - b.u);
        }
      } else if (b.kind === 'pass' && b.inAir) {
        const fl = (sampler.flights || []).find((f2) => time >= f2.t0 && time <= f2.t1);
        if (fl) {
          const u = clamp((time - fl.t0) / Math.max(1e-6, fl.t1 - fl.t0), 0, 1);
          if (u < 0.16) {
            // sale de la mano derecha del lanzador
            const r = fl.fromId ? handR.get(fl.fromId) : null;
            if (r) {
              const k = smk(u / 0.16);
              bx += (r.x - bx) * (1 - k);
              by += (r.y - by) * (1 - k);
              bz += (r.z - bz) * (1 - k);
            }
          } else if (u > 0.8) {
            // llega a las manos del receptor
            const hm = hmOf(fl.toId);
            if (hm) {
              const k = smk((u - 0.8) / 0.2);
              bx += (hm.x - bx) * k;
              by += (hm.y - by) * k;
              bz += (hm.z - bz) * k;
            }
          }
        }
      }
      ballMesh.position.set(bx, by, bz);
      // orientación: eje largo hacia la dirección de vuelo + giro
      let dir = ZAXIS;
      const f = (sampler.flights || []).find((fl) => time >= fl.t0 && time <= fl.t1);
      if (f) {
        tmpV.set(f.x1 - f.x0, 0.3, f.z1 - f.z0).normalize();
        dir = tmpV;
        tmpQ.setFromUnitVectors(ZAXIS, dir);
        tmpQ2.setFromAxisAngle(dir, time * 26);
        ballMesh.quaternion.copy(tmpQ2).multiply(tmpQ);
      } else {
        tmpQ.setFromAxisAngle(ZAXIS, time * 2);
        ballMesh.quaternion.copy(tmpQ);
      }
    } else {
      ballMesh.visible = false;
    }
    // rastro de puntitos: se dibuja a medida que el balón avanza por el aire
    if (trailPoints) {
      const fl = sampler.flights || [];
      const NP = 26;
      let cnt = 0;
      for (const f of fl) {
        if (time >= f.t1) cnt += NP + 1;
        else if (time > f.t0) {
          cnt += Math.min(NP + 1, Math.floor(((time - f.t0) / Math.max(1e-6, f.t1 - f.t0)) * NP) + 1);
          break;
        } else break;
      }
      trailPoints.geometry.setDrawRange(0, cnt);
    }
    return snap;
  }

  // Realizador automático: plano de jugada → cámara Balón durante el vuelo →
  // seguimiento del portador tras la recepción (o del corredor en carreras).
  function autoCamFor(time) {
    const meta = sampler.meta;
    const rel = meta.releaseAt;
    if (rel == null) return { key: 'run', yaw: 50, pitch: 17, dist: 16, ty: 1.15, fz: 0.9, focus: 'qb' };
    if (time < rel - 0.12) return { key: 'pre', yaw: 55, pitch: 19, dist: 19, ty: 1.12, fz: 0.7, focus: 'qb' };
    const fin = meta.catchAt != null ? meta.catchAt : rel + 0.6;
    if (time <= fin + 0.08) return { key: 'air', yaw: 42, pitch: 16, dist: 13, ty: 1.2, fz: 0, focus: 'ball' };
    return { key: 'post', yaw: 50, pitch: 17, dist: 16, ty: 1.15, fz: 0.8, focus: 'qb' };
  }

  // Arranque suave: los jugadores no salen disparados en el fotograma 0;
  // la primera décima de segundo acelera de forma progresiva.
  function easeTime(t) {
    if (!(t > 0)) return 0;
    let x = t - 0.16 * (1 - Math.exp(-t / 0.1));
    // en el último tramo se recupera el desfase para que el bucle empalme liso
    const tail = clamp((t - (duration - 0.3)) / 0.3, 0, 1);
    x += 0.16 * tail * tail * (3 - 2 * tail);
    return Math.min(duration, Math.max(0, x));
  }

  function renderFrame(time, dt = 0.016) {
    if (!renderer) return;
    const preSnap = time < PRE_SNAP;
    const pt = clamp(time - PRE_SNAP, 0, duration);
    const te = preSnap ? 0 : easeTime(pt);
    updateWorld(te, dt, preSnap, time);
    time = te;
    const dts = Math.max(0.001, Math.min(0.05, dt || 0.016));
    // El postproceso (motion blur + ACES + supersampling por RT) se usa en la
    // vista simple. En «4 vistas» se pinta directo al lienzo con tone mapping
    // ACES (el render target resetea el viewport por cuadrantes tras el pase
    // de sombras). El supersampling sigue activo vía pixelRatio.
    const postNow = usePost && !sceneState.multi;
    if (postNow) renderer.setRenderTarget(rtScene);
    else {
      renderer.setRenderTarget(null);
      if (usePost) renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }

    if (!sceneState.multi) {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
      // realizador automático: los cambios de plano se hacen con un barrido
      // suave de cámara (zoom + giro + paneo) en vez de un corte seco
      if (sceneState.presetId === 'auto') {
        const ac = autoCamFor(time);
        if (sceneState.autoKey !== ac.key) {
          sceneState.autoKey = ac.key;
          sceneState.goal = { yaw: ac.yaw, pitch: ac.pitch, dist: ac.dist };
          sceneState.follow = { ty: ac.ty, fz: ac.fz, focus: ac.focus };
        }
      } else {
        sceneState.autoKey = null;
      }
      // cámara con suavizado independiente del framerate
      const kMul = sceneState.presetId === 'auto' ? 1.9 : 1;
      const goal = sceneState.goal;
      const kRot = 1 - Math.exp(-dts * 9 * kMul);
      let dyaw = ((goal.yaw - sceneState.yaw + 540) % 360) - 180;
      sceneState.yaw += dyaw * kRot;
      sceneState.pitch += (goal.pitch - sceneState.pitch) * kRot;
      sceneState.dist += (goal.dist - sceneState.dist) * kRot;
      const snap = sampler.sample(time);
      const tgt = followTarget({ focus: sceneState.follow.focus, ty: sceneState.follow.ty, fz: sceneState.follow.fz }, snap);
      const kxz = 1 - Math.exp(-dts * 4.2 * kMul);
      const kxy = 1 - Math.exp(-dts * (sceneState.follow.focus === 'ball' ? 9 : 6) * kMul);
      sceneState.target.x += (tgt.x - sceneState.target.x) * kxz;
      sceneState.target.z += (tgt.z - sceneState.target.z) * kxz;
      sceneState.target.y += (tgt.y - sceneState.target.y) * kxy;
      applyCamera({ yaw: sceneState.yaw, pitch: sceneState.pitch, dist: sceneState.dist }, sceneState.target);
      camera.fov = 38;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (!postNow) {
        const wasAuto = renderer.autoClear;
        renderer.autoClear = false;
        renderer.render(hudScene, camera);
        renderer.autoClear = wasAuto;
      }
    } else {
      // 4 vistas
      const hw = W / 2;
      const hh = H / 2;
      const celdas = [
        [0, hh, hw, hh], // TL
        [hw, hh, hw, hh], // TR
        [0, 0, hw, hh], // BL
        [hw, 0, hw, hh], // BR
      ];
      const snap = sampler.sample(time);
      renderer.setScissorTest(true);
      for (let i = 0; i < MULTI_CAMS.length; i += 1) {
        const c = CAMERAS.find((x) => x.id === MULTI_CAMS[i]) || CAMERAS[0];
        const tgt = followTarget({ focus: c.focus, ty: c.ty, fz: c.fz }, snap);
        applyCamera({ yaw: c.yaw, pitch: c.pitch, dist: c.dist }, tgt);
        camera.fov = 42;
        camera.aspect = hw / hh;
        camera.updateProjectionMatrix();
        const [vx, vy, vw, vh] = celdas[i];
        renderer.setViewport(vx, vy, vw, vh);
        renderer.setScissor(vx, vy, vw, vh);
        renderer.render(scene, camera);
        {
          const wasAuto = renderer.autoClear;
          renderer.autoClear = false;
          renderer.render(hudScene, camera);
          renderer.autoClear = wasAuto;
        }
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
    }

    if (!postNow) {
      if (usePost) renderer.toneMapping = THREE.NoToneMapping;
      return;
    }

    // ------- motion blur temporal (EMA) + pase final ACES / sRGB ----------
    // acc = mix(acc_prev, escena_actual, a). Al saltar (scrub, bucle, cambio
    // de plano brusco) se reinicia para no dejar estelas fantasma.
    const jump = lastBlurT < 0 || Math.abs(time - lastBlurT) > 0.12 || preSnap !== lastBlurPre;
    lastBlurT = time;
    lastBlurPre = preSnap;
    if (jump) {
      blendMat.uniforms.tPrev.value = rtScene.texture;
      blendMat.uniforms.tCur.value = rtScene.texture;
      blendMat.uniforms.uA.value = 1;
    } else {
      blendMat.uniforms.tPrev.value = rtAccA.texture;
      blendMat.uniforms.tCur.value = rtScene.texture;
      blendMat.uniforms.uA.value = 1 - Math.exp(-dts * 50);
    }
    renderer.setRenderTarget(rtAccB);
    renderer.render(blendScene, postCam);
    finalMat.uniforms.tMap.value = rtAccB.texture;
    finalMat.uniforms.uExposure.value = 1.08;
    renderer.setRenderTarget(null);
    renderer.render(finalScene, postCam);
    // etiquetas HUD nítidas por encima del motion blur (escena sin fondo)
    {
      const wasAuto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(hudScene, camera);
      renderer.autoClear = wasAuto;
    }
    const tmp = rtAccA;
    rtAccA = rtAccB;
    rtAccB = tmp;
  }

  // ------------------------------------------------------------- grabación
  let recorder = null;
  let recChunks = [];
  let recActive = false;
  let tour = null;
  let recCanvas = null;
  let recCtx = null;
  let recBadge = 'REC';

  function recTitle() {
    if (sceneState.multi) return 'Grabar las 4 vistas en un vídeo (WebM)';
    return 'Grabar vídeo: recorrido por 4 cámaras (TV → QB → Aérea → Lateral)';
  }
  function setRecUi(on) {
    recBtn.classList.toggle('is-on', on);
    recBtn.textContent = on ? 'Grabando…' : 'Grabar';
    recBtn.title = on ? 'Grabando el vídeo…' : recTitle();
  }
  function drawRecBadge() {
    if (!recCanvas || !recCtx || !recActive) return;
    const cw = recCanvas.width;
    const ch = recCanvas.height;
    recCtx.drawImage(canvas, 0, 0, cw, ch);
    // sello REC
    const s = Math.max(1, cw / 1500);
    recCtx.save();
    recCtx.font = `800 ${Math.round(15 * s)}px Inter, "Segoe UI", system-ui, sans-serif`;
    const etiqueta = sceneState.multi ? 'Multicámara' : CAMERAS.find((c) => c.id === sceneState.presetId)?.label || 'TV';
    const paso = tour ? ` ${tour.idx + 1}/${TOUR.length}` : '';
    const txt = `REC · ${etiqueta}${paso}`;
    const wb = recCtx.measureText(txt).width + 52 * s;
    recCtx.fillStyle = 'rgba(3,10,7,0.76)';
    recCtx.beginPath();
    recCtx.roundRect ? recCtx.roundRect(16 * s, 16 * s, wb, 34 * s, 10 * s) : recCtx.rect(16 * s, 16 * s, wb, 34 * s);
    recCtx.fill();
    recCtx.strokeStyle = 'rgba(255,255,255,0.16)';
    recCtx.lineWidth = 1.2 * s;
    recCtx.stroke();
    recCtx.fillStyle = '#ff5a4a';
    recCtx.beginPath();
    recCtx.arc(32 * s, 33 * s, 6 * s, 0, Math.PI * 2);
    recCtx.fill();
    recCtx.fillStyle = '#f2fff7';
    recCtx.textAlign = 'left';
    recCtx.textBaseline = 'middle';
    recCtx.fillText(txt, 46 * s, 33.5 * s);
    const nombre = String(play.name || '');
    if (nombre) {
      recCtx.font = `600 ${Math.round(14 * s)}px Inter, "Segoe UI", system-ui, sans-serif`;
      const wn = Math.min(cw * 0.4, recCtx.measureText(nombre).width + 28 * s);
      recCtx.fillStyle = 'rgba(3,10,7,0.64)';
      recCtx.beginPath();
      recCtx.roundRect ? recCtx.roundRect(16 * s + wb + 10 * s, 16 * s, wn, 34 * s, 10 * s) : recCtx.rect(16 * s + wb + 10 * s, 16 * s, wn, 34 * s);
      recCtx.fill();
      recCtx.fillStyle = '#cfe4d8';
      recCtx.fillText(nombre, 16 * s + wb + 24 * s, 33.5 * s, wn - 22 * s);
    }
    recCtx.restore();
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
    if (typeof MediaRecorder === 'undefined') {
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
      // lienzo 2D de grabación: copia el WebGL + sello REC
      recCanvas = document.createElement('canvas');
      const rw = Math.min(2560, Math.round(W * dpr));
      recCanvas.width = rw;
      recCanvas.height = Math.round((rw * H) / Math.max(1, W));
      recCtx = recCanvas.getContext('2d');
      const stream = recCanvas.captureStream(30);
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 9_000_000 });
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
    if (!sceneState.multi) {
      tour = { idx: 0 };
      sceneState.cutTo(TOUR[0]);
    }
    setRecUi(true);
    playing = true;
    setPlayState();
  });

  // ------------------------------------------------------------- UI sync
  function syncChips() {
    for (const [id, b] of camBtns) b.classList.toggle('is-on', !sceneState.multi && sceneState.presetId === id);
  }
  function multiSet(on) {
    sceneState.multi = !!on;
    multiBtn.classList.toggle('is-on', sceneState.multi);
    quadTags.hidden = !sceneState.multi;
    quadTags.classList.toggle('is-on', sceneState.multi);
    if (!recActive) recBtn.title = recTitle();
    syncChips();
  }
  multiBtn.addEventListener('click', () => multiSet(!sceneState.multi));
  syncChips();

  function setPlayState() {
    playBtn.innerHTML = icon(playing ? 'pause' : 'play', { size: 15 });
    playBtn.setAttribute('aria-label', playing ? 'Pausa' : 'Reproducir');
    playBtn.title = playing ? 'Pausa (espacio)' : 'Reproducir (espacio)';
  }
  function syncTime() {
    const f = totalDur > 0 ? t / totalDur : 0;
    range.value = String(Math.round(f * 1000));
    timeEl.textContent = `${t.toFixed(2).replace('.', ',')} s`;
  }
  function seek(v) {
    t = clamp(v, 0, totalDur);
    syncTime();
  }
  function togglePlay() {
    if (t >= totalDur - 0.01) t = 0;
    playing = !playing;
    setPlayState();
  }
  playBtn.addEventListener('click', togglePlay);
  range.addEventListener('input', () => seek((Number(range.value) / 1000) * totalDur));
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
    sceneState.options.routes = !sceneState.options.routes;
    routesBtn.classList.toggle('is-on', sceneState.options.routes);
    // repintar el césped con o sin rutas
    const nuevo = buildFieldTexture(play, fld, routeLines, sceneState.options.routes);
    fieldMat.map = nuevo;
    fieldMat.needsUpdate = true;
    if (fieldTex) fieldTex.dispose();
    fieldTex = nuevo;
  });
  labelsBtn.addEventListener('click', () => {
    sceneState.options.labels = !sceneState.options.labels;
    labelsBtn.classList.toggle('is-on', sceneState.options.labels);
  });
  fullBtn.addEventListener('click', () => {
    const on = overlay.classList.toggle('is-full');
    fullBtn.classList.toggle('is-on', on);
    fullBtn.title = on ? 'Salir de pantalla completa' : 'Pantalla completa';
    resize();
  });

  // cámara: arrastrar, rueda, pinza
  const pointers = new Map();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pinch0 = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (sceneState.multi) return;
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
      if (pinch0 > 0) sceneState.goal.dist = clamp(sceneState.goal.dist * (pinch0 / Math.max(1, d)), 6.5, 55);
      pinch0 = d;
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    sceneState.goal.yaw -= dx * 0.32;
    sceneState.goal.pitch = clamp(sceneState.goal.pitch + dy * 0.26, 4, 82);
    sceneState.presetId = null;
    syncChips();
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
      if (sceneState.multi) return;
      e.preventDefault();
      sceneState.goal.dist = clamp(sceneState.goal.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0016), 6.5, 55);
      hint.classList.add('is-off');
    },
    { passive: false }
  );

  // teclado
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

  // tamaño
  function resize() {
    const r = stage.getBoundingClientRect();
    W = Math.max(320, Math.round(r.width));
    H = Math.max(220, Math.round(r.height));
    const base = Math.min(2, window.devicePixelRatio || 1);
    dpr = Math.min(3.2, base * ssFactor);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    if (usePost) {
      const pw = Math.max(4, Math.floor(W * dpr));
      const ph = Math.max(4, Math.floor(H * dpr));
      rtScene.setSize(pw, ph);
      rtAccA.setSize(pw, ph);
      rtAccB.setSize(pw, ph);
      lastBlurT = -1;
    }
  }
  let ro = null;
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(() => resize());
    ro.observe(stage);
  }
  window.addEventListener('resize', resize);

  // bucle
  function frame(ts) {
    if (closed) return;
    raf = requestAnimationFrame(frame);
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    // calidad adaptativa: mide fps reales y ajusta el supersampling
    if (usePost && dt > 0) {
      if (perfSkip > 0) perfSkip -= 1;
      else {
        perfAcc += dt;
        perfN += 1;
        if (perfN >= 75) {
          const fpsReal = perfN / perfAcc;
          perfAcc = 0;
          perfN = 0;
          let ss = ssFactor;
          if (fpsReal < 51) {
            if (ss >= 1.9) ss = 1.5;
            else if (ss > 1.05) ss = 1.0;
          } else if (fpsReal > 58.4) {
            if (ss < 1.1) ss = 1.5;
            else if (ss < 1.9) ss = 2.0;
          }
          if (ss !== ssFactor) {
            ssFactor = ss;
            resize();
          }
        }
      }
    }
    if (playing && dt > 0) {
      t += dt * speed;
      if (recActive && t >= totalDur - 0.01) {
        if (tour && tour.idx < TOUR.length - 1) {
          tour.idx += 1;
          sceneState.cutTo(TOUR[tour.idx]);
          t = 0;
          syncTime();
        } else {
          t = totalDur;
          syncTime();
          detenerGrabacion();
        }
      } else if (t >= totalDur) {
        if (loop) {
          t = 0;
          lastBlurT = -1;
          // estados de pose/cabeceo a cero para que la previa empiece limpia
          for (const pl of players) {
            pl.hSm = null;
            pl.lastWT = -9;
            pl.prevT = null;
          }
          // al reiniciar el bucle la cámara vuelve de golpe al plano inicial
          if (!sceneState.multi && sceneState.presetId && sceneState.presetId !== 'auto') sceneState.cutTo(sceneState.presetId);
        } else {
          t = totalDur;
          playing = false;
          setPlayState();
        }
        syncTime();
      } else {
        syncTime();
      }
    }
    renderFrame(t, dt);
    if (recActive) drawRecBadge();
  }

  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', resize);
    try {
      ro?.disconnect();
    } catch {
      /* noop */
    }
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } catch {
      /* noop */
    }
    try {
      mixer = null;
      for (const pl of players) {
        pl.mixer.stopAllAction();
        for (const m of pl.meshes) {
          if (m.geometry) m.geometry.dispose();
        }
      }
      sharedMat.dispose();
      fieldMat.dispose();
      if (fieldTex) fieldTex.dispose();
      apronMat.dispose();
      apronGeo.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      ballTex.dispose();
      trailTexture.dispose();
      for (const pl of players) {
        if (pl.label) {
          pl.label.material.map?.dispose();
          pl.label.material.dispose();
        }
        if (pl.numFront) pl.numFront.geometry.dispose();
        if (pl.numBack) pl.numBack.geometry.dispose();
        if (pl.numMat) pl.numMat.dispose();
        if (pl.numTex) pl.numTex.dispose();
      }
      if (trailPoints) {
        trailPoints.geometry.dispose();
        trailPoints.material.dispose();
      }
      renderer.dispose();
    } catch {
      /* noop */
    }
    overlay.remove();
    if (currentPro && currentPro.overlay === overlay) currentPro = null;
    document.body.classList.remove('v3-pro-open');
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

  // ------------------------------------------------------------- arranque
  canvas.style.display = 'block';
  loading.remove();
  resize();
  setPlayState();
  syncTime();
  syncChips();
  document.body.classList.add('v3-pro-open');
  requestAnimationFrame(() => {
    resize();
    raf = requestAnimationFrame(frame);
  });
  setTimeout(() => hint.classList.add('is-off'), 6000);
  try {
    panel.focus({ preventScroll: true });
  } catch {
    /* noop */
  }

  window.__v3pro = null;
  currentPro = {
    close,
    overlay,
    debug: { sampler, players },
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
    get ssFactor() {
      return ssFactor;
    },
    get usePost() {
      return usePost;
    },
    setSuperSample(v) {
      ssFactor = Math.max(0.5, Math.min(2.5, Number(v) || 1));
      perfSkip = 999999;
      resize();
    },
    get playing() {
      return playing;
    },
    scene,
    renderer,
  };
  window.__v3pro = currentPro;
  return currentPro;
}

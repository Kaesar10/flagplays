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
// Carga del modelo (una sola vez; se cachea entre aperturas)
// ---------------------------------------------------------------------------
let xbotPromise = null;
function loadXbot() {
  if (!xbotPromise) {
    xbotPromise = new Promise((resolve, reject) => {
      let done = false;
      const fail = (e) => {
        if (done) return;
        done = true;
        xbotPromise = null;
        reject(e || new Error('modelo 3D no disponible'));
      };
      try {
        const loader = new GLTFLoader();
        loader.load(
          './vendor/models/Xbot.glb',
          (gltf) => {
            if (done) return;
            done = true;
            resolve(gltf);
          },
          undefined,
          fail
        );
      } catch (e) {
        fail(e);
      }
      setTimeout(() => fail(new Error('tiempo de espera del modelo 3D')), 25000);
    });
  }
  return xbotPromise;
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
  { id: 'tv', label: 'TV', yaw: 64, pitch: 21, dist: 22, ty: 1.05, tz: 0, fz: 0.5, focus: 'all' },
  { id: 'sky', label: 'Aérea', yaw: 0, pitch: 58, dist: 26, ty: 0, tz: 0, fz: 0.55, focus: 'all' },
  { id: 'qb', label: 'QB', yaw: 0, pitch: 14, dist: 13.5, ty: 1.2, tz: 0, fz: 4.8, focus: 'qb' },
  { id: 'side', label: 'Lateral', yaw: 88, pitch: 10, dist: 26, ty: 1.25, tz: 0, fz: 0.5, focus: 'all' },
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

/**
 * Abre la vista 3D Pro. Devuelve null si WebGL o el modelo no están disponibles
 * (la app abrirá entonces el visor clásico Canvas 2D).
 */
export async function openView3DPro(opts = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  const play = opts.play;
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

  const sampler = createSampler(play, { qbReads: opts.qbReads === true, level: opts.level || 'rec' });
  const duration = sampler.duration;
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
  const SPEEDS = [0.5, 1, 1.5, 2];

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
    if (c.focus === 'qb' && meta.throwerId && snap.players[meta.throwerId]) {
      const q = snap.players[meta.throwerId];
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

  let gltf = null;
  try {
    gltf = await loadXbot();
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
  scene.background = new THREE.Color(COL.bg);
  scene.fog = new THREE.Fog(COL.fog, 38, 85);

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
        out.push({ color, dashed: true, pts: [p.pos, ...p.motion].map((q) => ({ x: q.x, z: q.y })) });
      }
      if (Array.isArray(p.path) && p.path.length) {
        const ini = startPos(p);
        out.push({ color, dashed: false, pts: [{ x: ini.x, z: ini.y }, ...p.path.map((q) => ({ x: q.x, z: q.y }))] });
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

  // ------------------------------------------------------------- jugadores
  const sharedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.03 });
  const players = [];
  const playersById = new Map();
  const allBones = new Map();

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
    return {
      jersey: fill,
      shorts: tone(fill, esDef ? -0.76 : -0.82),
      sock: COL.sock,
      shoe: COL.shoe,
      skin: SKINS[hj % SKINS.length],
      hair: HAIRS[(hj >> 3) % HAIRS.length],
      dot: fill,
      ink: vis.ink || '#08120c',
      size: 0.92 + Math.max(-0.25, Math.min(0.35, ((Number(vis.size) || 1) - 1) * 0.4)),
      hairStyle: hj % 5,
      hj,
    };
  }

  // Geometrías base del modelo (para clonar y colorear)
  const baseMeshes = [];
  gltf.scene.traverse((o) => {
    if (o.isSkinnedMesh) baseMeshes.push(o);
  });

  for (const p of play.players || []) {
    if (!p || !p.id) continue;
    const pal = makePalette(p);
    const inst = skeletonClone(gltf.scene);
    const meshes = [];
    inst.traverse((o) => {
      if (o.isSkinnedMesh) {
        // geometría propia con colores de este jugador
        const g = o.geometry.clone();
        colorizeGeometry(g, o.skeleton, pal);
        o.geometry = g;
        o.material = sharedMat;
        o.castShadow = true;
        o.receiveShadow = false;
        o.frustumCulled = false;
        meshes.push(o);
      }
    });
    const wrapper = new THREE.Group();
    inst.scale.setScalar(1.0936); // 1 m = 1,0936 yd → 1,81 m ≈ 1,98 yd
    wrapper.add(inst);
    scene.add(wrapper);

    // animaciones
    const mix = new THREE.AnimationMixer(inst);
    const clips = gltf.animations || [];
    const find = (n) => clips.find((c) => c.name.toLowerCase() === n) || null;
    const cIdle = find('idle');
    const cWalk = find('walk');
    const cRun = find('run');
    const actions = {};
    for (const [k, clip] of Object.entries({ idle: cIdle, walk: cWalk, run: cRun })) {
      if (!clip) continue;
      const a = mix.clipAction(clip);
      a.play();
      a.setEffectiveWeight(k === 'idle' ? 1 : 0);
      actions[k] = a;
    }
    // huesos para las poses de lanzar / recibir
    const getBone = (n) => inst.getObjectByName(n) || inst.getObjectByName('mixamorig:' + n) || inst.getObjectByName('mixamorig' + n);
    const bones = {
      rArm: getBone('RightArm'),
      rFore: getBone('RightForeArm'),
      rHand: getBone('RightHand'),
      lArm: getBone('LeftArm'),
      lFore: getBone('LeftForeArm'),
      lHand: getBone('LeftHand'),
      spine: getBone('Spine2'),
      head: getBone('Head'),
    };
    const rest = {};
    for (const [k, b] of Object.entries(bones)) rest[k] = b ? b.quaternion.clone() : null;

    const pl = { player: p, pal, wrapper, inst, meshes, mixer: mix, actions, bones, rest, label: null };
    players.push(pl);
    playersById.set(p.id, pl);
  }

  // etiquetas (sprites)
  const labelsGroup = new THREE.Group();
  scene.add(labelsGroup);
  for (const pl of players) {
    const txt = String(pl.player.label || '').slice(0, 3);
    if (!txt) continue;
    const sp = makeLabelSprite(txt, pl.pal.dot);
    sp.position.set(0, 2.55, 0);
    labelsGroup.add(sp);
    pl.label = sp;
  }

  // balón
  const ballGeo = new THREE.SphereGeometry(0.17, 28, 18);
  ballGeo.scale(0.62, 0.62, 1.0);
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
  const tmpQ = new THREE.Quaternion();
  const tmpQ2 = new THREE.Quaternion();
  const ZAXIS = new THREE.Vector3(0, 0, 1);

  function poseOverrides(pl, snap, time) {
    // gestos de lanzar / recibir: rotación extra sobre los brazos
    const meta = sampler.meta;
    const id = pl.player.id;
    const { bones, rest } = pl;
    if (!bones || !rest) return;
    let throwW = 0;
    let catchW = 0;
    if (id === meta.throwerId) {
      const dt = time - meta.releaseAt;
      if (dt > -0.4 && dt < 0.5) throwW = clamp(1 - Math.abs(dt) / 0.4, 0, 1);
    }
    if (id === meta.targetId && meta.catchAt != null) {
      const dt = time - meta.catchAt;
      if (dt > -0.45 && dt < 0.5) catchW = clamp(1 - Math.abs(dt) / 0.45, 0, 1);
    }
    if (throwW > 0 && bones.rArm) {
      // brazo derecho hacia delante/arriba
      const e = new THREE.Euler(-1.9 * throwW, 0.25 * throwW, -0.5 * throwW, 'XYZ');
      tmpQ.setFromEuler(e);
      bones.rArm.quaternion.copy(rest.rArm).multiply(tmpQ);
      if (bones.rFore) {
        tmpQ2.setFromEuler(new THREE.Euler(-0.9 * throwW, 0, 0, 'XYZ'));
        bones.rFore.quaternion.copy(rest.rFore).multiply(tmpQ2);
      }
    }
    if (catchW > 0) {
      for (const [arm, fore] of [
        ['lArm', 'lFore'],
        ['rArm', 'rFore'],
      ]) {
        if (!bones[arm]) continue;
        tmpQ.setFromEuler(new THREE.Euler(-1.5 * catchW, 0, 0, 'XYZ'));
        bones[arm].quaternion.copy(rest[arm]).multiply(tmpQ);
        if (bones[fore]) {
          tmpQ2.setFromEuler(new THREE.Euler(-0.6 * catchW, 0, 0, 'XYZ'));
          bones[fore].quaternion.copy(rest[fore]).multiply(tmpQ2);
        }
      }
    }
  }

  function updateWorld(time) {
    const snap = sampler.sample(time);
    // jugadores
    for (const pl of players) {
      const s = snap.players[pl.player.id];
      if (!s) continue;
      const plw = pl.wrapper;
      plw.position.set(s.x, 0, s.z);
      plw.rotation.y = s.heading;
      plw.scale.setScalar(pl.pal.size);
      // animación según velocidad
      const sp = s.speed;
      const idleW = clamp(1 - sp / 1.4, 0, 1);
      const runW = clamp((sp - 2.2) / 2.6, 0, 1);
      const walkW = Math.max(0, 1 - idleW - runW);
      const { actions, mixer: mx } = pl;
      if (actions.idle) actions.idle.setEffectiveWeight(idleW);
      if (actions.walk) {
        actions.walk.setEffectiveWeight(walkW);
        actions.walk.timeScale = clamp((0.97 * sp) / 1.6, 0.3, 2.2);
      }
      if (actions.run) {
        actions.run.setEffectiveWeight(runW);
        actions.run.timeScale = clamp((0.7 * sp) / 4.6, 0.4, 2.4);
      }
      if (actions.idle) actions.idle.timeScale = 1;
      mx.setTime(time);
      poseOverrides(pl, snap, time);
      if (pl.label) {
        pl.label.position.set(s.x, 2.52, s.z);
        pl.label.visible = sceneState.options.labels;
      }
    }
    // balón
    const b = snap.ball;
    if (b && b.visible) {
      ballMesh.visible = true;
      ballMesh.position.set(b.x, b.y, b.z);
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
    return snap;
  }

  function renderFrame(time) {
    if (!renderer) return;
    updateWorld(time);
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (!sceneState.multi) {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
      // cámara con suavizado
      const goal = sceneState.goal;
      let dyaw = ((goal.yaw - sceneState.yaw + 540) % 360) - 180;
      sceneState.yaw += dyaw * 0.14;
      sceneState.pitch += (goal.pitch - sceneState.pitch) * 0.14;
      sceneState.dist += (goal.dist - sceneState.dist) * 0.14;
      const snap = sampler.sample(time);
      const tgt = followTarget({ focus: sceneState.follow.focus, ty: sceneState.follow.ty, fz: sceneState.follow.fz }, snap);
      sceneState.target.x += (tgt.x - sceneState.target.x) * 0.07;
      sceneState.target.z += (tgt.z - sceneState.target.z) * 0.07;
      sceneState.target.y += (tgt.y - sceneState.target.y) * 0.1;
      applyCamera({ yaw: sceneState.yaw, pitch: sceneState.pitch, dist: sceneState.dist }, sceneState.target);
      camera.fov = 38;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      return;
    }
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
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    void db;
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
      recCanvas.width = Math.round(W * dpr);
      recCanvas.height = Math.round(H * dpr);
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
    const f = duration > 0 ? t / duration : 0;
    range.value = String(Math.round(f * 1000));
    timeEl.textContent = `${t.toFixed(2).replace('.', ',')} s`;
  }
  function seek(v) {
    t = clamp(v, 0, duration);
    syncTime();
  }
  function togglePlay() {
    if (t >= duration - 0.01) t = 0;
    playing = !playing;
    setPlayState();
  }
  playBtn.addEventListener('click', togglePlay);
  range.addEventListener('input', () => seek((Number(range.value) / 1000) * duration));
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
    dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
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
    if (playing && dt > 0) {
      t += dt * speed;
      if (recActive && t >= duration - 0.01) {
        if (tour && tour.idx < TOUR.length - 1) {
          tour.idx += 1;
          sceneState.cutTo(TOUR[tour.idx]);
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
    renderFrame(t);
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

  currentPro = {
    close,
    overlay,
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
    scene,
    renderer,
  };
  return currentPro;
}

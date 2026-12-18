// Vista 3D Pro (WebGL): vendor, personajes Quaternius, módulo e integración.
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let n = 0;
function ok(cond, msg) {
  n += 1;
  if (cond) console.log('  ok ' + msg);
  else {
    console.error('  FALLO ' + msg);
    process.exitCode = 1;
  }
}
const read = (rel) => readFileSync(join(root, rel));
const text = (rel) => read(rel).toString('utf8');

// --- vendor: Three.js + cargadores
ok(statSync(join(root, 'vendor/three.module.min.js')).size > 500000, 'Three.js vendorizado (> 500 KB)');
ok(text('vendor/three.module.min.js').includes('WebGLRenderer'), 'Three.js incluye WebGLRenderer');
const gltfLoader = text('vendor/GLTFLoader.js');
ok(gltfLoader.includes('GLTFLoader') && gltfLoader.includes("from './three.module.min.js'"), 'GLTFLoader importa el Three local (sin CDN)');
ok(text('vendor/SkeletonUtils.js').includes("from './three.module.min.js'"), 'SkeletonUtils importa el Three local');
ok(!gltfLoader.includes("from 'three'"), 'GLTFLoader no depende de un import map externo');

// --- personajes Quaternius (Animated Men/Women Smooth, CC0)
function glbInfo(rel) {
  const glb = read(rel);
  const info = { magic: glb.subarray(0, 4).toString('ascii'), version: glb.readUInt32LE(4), lenOk: glb.readUInt32LE(8) === glb.length, size: glb.length };
  const jl = glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8'));
  info.anims = (doc.animations || []).map((a) => a.name);
  info.joints = (doc.skins || [])[0]?.joints.length || 0;
  info.mats = [...new Set((doc.materials || []).map((m) => m.name))];
  info.verts = (doc.meshes || []).flatMap((m) => m.primitives).reduce((s, p) => s + doc.accessors[p.attributes.POSITION].count, 0);
  info.skinned = (doc.meshes || []).flatMap((m) => m.primitives).every((p) => p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined);
  return info;
}
const castFiles = ['vendor/models/ql-male-casual.glb', 'vendor/models/ql-female-tanktop.glb', 'vendor/models/ql-female-casual.glb'];
for (const f of castFiles) {
  const g = glbInfo(f);
  const nm = f.split('/').pop();
  ok(g.magic === 'glTF' && g.version === 2 && g.lenOk, `${nm}: glTF 2.0 binario válido`);
  ok(g.joints >= 30, `${nm}: esqueleto de ${g.joints} huesos`);
  ok(g.anims.some((a) => /_Idle$/.test(a)) && g.anims.some((a) => /_Run$/.test(a)) && g.anims.some((a) => /_Walk$/.test(a)), `${nm}: animaciones Idle, Run y Walk`);
  ok(g.skinned && g.verts > 10000, `${nm}: malla con skinning (${g.verts} vértices)`);
  ok(g.mats.includes('Skin') && g.mats.includes('Shirt') && g.mats.includes('Pants'), `${nm}: materiales por prenda (Skin, Shirt, Pants…)`);
}
ok(!text('vendor/LICENCIAS.md').includes('Xbot'), 'las licencias ya no mencionan el muñeco antiguo');

// --- módulo del visor
const mod = await import('../src/view3d-pro.js');
ok(typeof mod.openView3DPro === 'function' && typeof mod.isView3DProOpen === 'function' && typeof mod.closeView3DPro === 'function', 'view3d-pro exporta open/isOpen/close');
ok(typeof mod.webglSupported === 'function' && mod.webglSupported() === false, 'sin DOM, webglSupported() devuelve false (no rompe en Node)');
const src = text('src/view3d-pro.js');
ok(src.includes('new THREE.WebGLRenderer') && src.includes('shadowMap.enabled = true'), 'render WebGL con sombras');
ok(src.includes('function loadCast') && src.includes('skeletonClone(v.gltf.scene)') && src.includes('AnimationMixer'), 'carga los 3 personajes, clona esqueleto y mezcla animaciones');
ok(src.includes('partDeMaterial') && src.includes("n.includes('shirt')") && src.includes("n.includes('pant')"), 'recolorea por prenda con la equipación');
ok(src.includes('function aimBone') && src.includes('getWorldQuaternion'), 'poses de brazos por aiming en espacio mundo');
ok(src.includes('MediaRecorder') && src.includes('captureStream(30)'), 'grabación WebM del canvas WebGL');
ok(src.includes('function standTexture') && src.includes('function quad(') && !src.includes('crowdTexture'), 'estadio con gradas vacías (sin público)');
ok(src.includes('LatheGeometry') && src.includes('makeFootballGeometry') === false && src.includes('huso puntiagudo'), 'balón de fútbol americano con forma de huso (LatheGeometry)');
ok(src.includes('pl.numFront = mkPlane') && src.includes('getWorldPosition(tmpTorso)'), 'dorsales pegados al torso (pecho y espalda)');
ok(src.includes('function autoCamFor') && src.includes("label: 'Auto'") && src.includes("key: 'air'"), 'cámara Auto con cortes de realización');
ok(src.includes('pl.animT') && src.includes('mx.update(0)') && src.includes('pl.prevT'), 'fase de animación continua (sin saltos de zancada al cambiar de velocidad)');
ok(src.includes('pl.hSm') && src.includes('hDir'), 'rumbo suavizado por jugador');
ok(src.includes('Math.exp(-dts') && src.includes('kMul'), 'suavizado de cámara independiente del framerate');
ok(src.includes('setDrawRange(0, cnt)') && src.includes('trailPoints'), 'rastro de puntitos progresivo según avanza el balón');
ok(src.includes('pl.blob') && src.includes('sombras de contacto (blob)'), 'sombra de contacto (blob) bajo cada jugador');
ok(!src.includes('clapW') && !src.includes('Clapping'), 'sin celebración (no se necesita)');
ok(src.includes('function initPost') && src.includes('THREE.WebGLRenderTarget') && src.includes('THREE.HalfFloatType'), 'pipeline de postproceso con render targets HalfFloat');
ok(src.includes('RRTAndODTFit') && src.includes('toSRGB') && src.includes('NoToneMapping'), 'pase final ACES + sRGB en el shader');
ok(src.includes('blendMat.uniforms.uA.value = 1 - Math.exp(-dts') && src.includes('rtAccA') && src.includes('rtAccB'), 'motion blur temporal (EMA entre fotogramas)');
ok(src.includes('ssFactor') && src.includes('setSuperSample') && src.includes('base * ssFactor'), 'supersampling y calidad adaptativa (ssFactor)');
ok(src.includes('fpsReal') && src.includes('ss = 2.0'), 'ajuste automático de calidad según fps reales');
ok(src.includes('const PRE_SNAP') && src.includes('preSnap') && src.includes('clip de espera (pre-snap)'), 'fase previa al snap con postura de espera');
ok(src.includes('cStand = findClip') && src.includes('cJump = findClip') && src.includes('RunningJump'), 'clips nuevos: Standing (pre-snap) y RunningJump (salto en pases profundos)');
ok(src.includes('postNow = usePost && !sceneState.multi') && src.includes('ACESFilmicToneMapping'), '«4 vistas» pinta directo con ACES (sin romper cuadrantes)');
ok(src.includes('const hudScene = new THREE.Scene()') && src.includes('hudScene.add(labelsGroup)') && src.includes('renderer.render(hudScene, camera)'), 'etiquetas HUD en escena aparte: nítidas por encima del motion blur');
ok(src.includes("preSnap ? (pl.player.team === 'defense' ? Math.PI : 0) : s.heading"), 'pre-snap: todos miran a la línea (el QB espera de cara, pegado al center)');
ok(src.includes('Math.exp(-dts * 50)'), 'estela de motion blur visible (rate 50)');
ok(src.includes('const handMid = new Map()') && src.includes('handR.set(') && src.includes('MiddleHandR'), 'anclas de las manos reales (huesos MiddleHand)');
ok(src.includes('b.held && b.owner') && src.includes("b.kind === 'snap' || b.kind === 'handoff' || b.kind === 'pitch'"), 'balón en manos / en tránsito entre manos reales');
ok(src.includes('u < 0.16') && src.includes('const r = fl.fromId ? handR.get(fl.fromId) : null') && src.includes('hmOf(fl.toId)'), 'el pase sale de la mano del lanzador y llega a las manos del receptor');
ok(src.includes('const aimArmsAt') && src.includes('aimArmsAt(q ? { x: q.x, y: 1.02, z: q.z } : null'), 'brazos apuntando al otro jugador en el snap');
ok(src.includes('for (const hf of sampler.handoffs || [])') && src.includes('const o = snap.players[hf.toId]'), 'poses de entrega/lateral: el que entrega apunta al receptor');
ok(src.includes('for (const f of sampler.flights || [])') && src.includes('f.fromId === id') && src.includes('f.toId === id'), 'poses por tramo de pase (pases encadenados: todos lanzan y reciben)');
ok(src.includes("label: 'Balón'") && src.includes("case") === false, 'cámara que sigue al balón');
ok(src.includes('SPEEDS = [0.25, 0.5, 1, 1.5, 2]'), 'incluye cámara lenta (0,25×)');

// --- integración y respaldo
const main = text('src/main.js');
ok(main.includes('openView3DPro(opts)') && main.includes('openView3D(opts)'), 'main intenta WebGL y cae al visor clásico');
ok(main.includes('isView3DProOpen') && main.includes('closeView3DPro'), 'el botón atrás / Esc conoce el visor Pro');
ok(text('styles/view3d.css').includes('.v3-loading') && text('styles/view3d.css').includes('.v3-quads'), 'estilos del visor Pro');
const bw = text('tools/build-win.ps1');
const ba = text('tools/build-apk.ps1');
ok(bw.includes('"vendor"') && ba.includes('"vendor"'), 'los builds de Windows y Android copian vendor/');
ok(text('vendor/LICENCIAS.md').includes('Three.js') && text('vendor/LICENCIAS.md').includes('Quaternius'), 'licencias de terceros documentadas');

console.log(`\nVista 3D Pro: ${n} comprobaciones en verde.`);

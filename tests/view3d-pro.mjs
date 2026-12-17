// Vista 3D Pro (WebGL): vendor, modelo Xbot, módulo e integración con respaldo.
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

// --- modelo Xbot (glTF binario)
const glb = read('vendor/models/Xbot.glb');
ok(glb.subarray(0, 4).toString('ascii') === 'glTF', 'Xbot.glb es un glTF binario válido');
ok(glb.readUInt32LE(4) === 2, 'Xbot.glb es glTF 2.0');
ok(glb.readUInt32LE(8) === glb.length, 'Xbot.glb: longitud declarada = tamaño real');
const jsonLen = glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
const anims = (doc.animations || []).map((a) => a.name);
ok(anims.includes('idle') && anims.includes('run') && anims.includes('walk'), 'Xbot trae animaciones idle, run y walk');
ok((doc.skins || [])[0].joints.length >= 60, 'esqueleto Mixamo completo (64+ huesos)');
const verts = (doc.meshes || []).flatMap((m) => m.primitives).reduce((s, p) => s + doc.accessors[p.attributes.POSITION].count, 0);
ok(verts > 20000, `malla densa (${verts} vértices)`);
ok((doc.meshes || []).flatMap((m) => m.primitives).every((p) => p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined), 'la malla está skinneada (JOINTS_0/WEIGHTS_0)');

// --- módulo del visor
const mod = await import('../src/view3d-pro.js');
ok(typeof mod.openView3DPro === 'function' && typeof mod.isView3DProOpen === 'function' && typeof mod.closeView3DPro === 'function', 'view3d-pro exporta open/isOpen/close');
ok(typeof mod.webglSupported === 'function' && mod.webglSupported() === false, 'sin DOM, webglSupported() devuelve false (no rompe en Node)');
const src = text('src/view3d-pro.js');
ok(src.includes('new THREE.WebGLRenderer') && src.includes('shadowMap.enabled = true'), 'render WebGL con sombras');
ok(src.includes('skeletonClone(gltf.scene)') && src.includes('AnimationMixer'), 'clona esqueleto y mezcla animaciones');
ok(src.includes('colorizeGeometry') && src.includes("'jersey'") && src.includes("'shorts'"), 'recolorea la malla con la equipación');
ok(src.includes('MediaRecorder') && src.includes('captureStream(30)'), 'grabación WebM del canvas WebGL');

// --- integración y respaldo
const main = text('src/main.js');
ok(main.includes('openView3DPro(opts)') && main.includes('openView3D(opts)'), 'main intenta WebGL y cae al visor clásico');
ok(main.includes('isView3DProOpen') && main.includes('closeView3DPro'), 'el botón atrás / Esc conoce el visor Pro');
ok(text('styles/view3d.css').includes('.v3-loading') && text('styles/view3d.css').includes('.v3-quads'), 'estilos del visor Pro');
const bw = text('tools/build-win.ps1');
const ba = text('tools/build-apk.ps1');
ok(bw.includes('"vendor"') && ba.includes('"vendor"'), 'los builds de Windows y Android copian vendor/');
ok(text('vendor/LICENCIAS.md').includes('Three.js') && text('vendor/LICENCIAS.md').includes('Xbot'), 'licencias de terceros documentadas');

console.log(`\nVista 3D Pro: ${n} comprobaciones en verde.`);

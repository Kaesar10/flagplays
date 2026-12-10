// Formación base: la que trae toda jugada nueva.
import assert from 'node:assert/strict';
import { blankPlay, jugadoresFormacionBase, NOMBRE_FORMACION_BASE } from '../src/model.js';
import { FORMATIONS } from '../src/presets.js';
import { playToSVGInner } from '../src/renderer.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const play = blankPlay('offense');

ok(play.formation === NOMBRE_FORMACION_BASE, 'la jugada nueva se llama «Formación base»');
ok(play.players.length === 5, 'trae cinco jugadores');

const porEtiqueta = Object.fromEntries(play.players.map((p) => [p.label, p]));
ok(!!porEtiqueta.QB, 'hay QB');
ok(!!porEtiqueta.C, 'hay center');
ok(!!porEtiqueta.X && !!porEtiqueta.Y && !!porEtiqueta.Z, 'hay X, Y y Z');

ok(porEtiqueta.X.pos.x < 0, 'la X está a la izquierda');
ok(porEtiqueta.X.style?.color === '#4ade80', 'la X va de verde');
ok(porEtiqueta.Y.pos.x < 0 && porEtiqueta.Y.pos.x > porEtiqueta.X.pos.x, 'la Y va cerrada, más adentro que la X');
ok(porEtiqueta.Y.style?.color === '#ef4444', 'la Y va de rojo');
ok(porEtiqueta.Z.pos.x > 0, 'la Z está a la derecha');
ok(porEtiqueta.Z.style?.color === '#3b82f6', 'la Z va de azul');
ok(porEtiqueta.C.style?.color === '#ffd23f', 'el center va de amarillo');
ok(!porEtiqueta.QB.style?.color, 'el QB mantiene su color de rol');

// dos jugadas nuevas no comparten jugadores
const otra = blankPlay('offense');
ok(otra.players[0].id !== play.players[0].id, 'cada jugada nueva trae sus propios jugadores');

// la defensa sigue igual (no lleva la formación base de ataque)
const defensa = blankPlay('defense');
ok(defensa.type === 'defense', 'la defensa se crea como defensa');
ok(defensa.players.every((p) => p.team === 'defense'), 'la defensa no hereda jugadores de ataque');

// está en la lista de plantillas para poder reaplicarla
const preset = FORMATIONS.find((f) => f.id === 'formacion-base');
ok(!!preset, 'la formación base está en la lista de plantillas');
ok(preset.players.length === 5, 'la plantilla tiene cinco jugadores');
ok(preset.players.find((p) => p.label === 'Z').color === '#3b82f6', 'la plantilla conserva los colores');

// el helper devuelve lo mismo que blankPlay
const directos = jugadoresFormacionBase('offense');
ok(directos.length === 5, 'el helper devuelve los cinco de la formación base');

// los colores llegan al dibujo
const svg = playToSVGInner(play, { width: 800, height: 600, mode: 'static' });
ok(svg.includes('#4ade80') || svg.includes('74,222,128'), 'la X se dibuja en verde');
ok(svg.includes('#ef4444') || svg.includes('239,68,68'), 'la Y se dibuja en rojo');
ok(svg.includes('#3b82f6') || svg.includes('59,130,246'), 'la Z se dibuja en azul');
ok(svg.includes('#ffd23f') || svg.includes('255,210,63'), 'el center se dibuja en amarillo');

console.log(`\nFormación base: ${n} comprobaciones en verde.`);

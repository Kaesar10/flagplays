// La línea del pase también sale al imprimir y al guardar en PDF.
import assert from 'node:assert/strict';
import { createPlay, jugadoresFormacionBase } from '../src/model.js';
import { playToSVG } from '../src/renderer.js';
import { renderWristbandSheet } from '../src/print.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

const jugada = (extra = {}) => {
  const play = createPlay({ name: 'Pase de prueba', players: jugadoresFormacionBase('offense') });
  const por = (l) => play.players.find((p) => p.label === l);
  por('X').path = [{ x: -12, y: 5 }, { x: -8, y: 8 }];
  por('Y').path = [{ x: -4, y: 6 }];
  play.ball = { targetId: por('X').id, releaseAt: 0.9, passes: [], ...extra };
  return play;
};

const lineas = (svg) => [...svg.matchAll(/<line data-ball="1" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"[^>]*stroke-width="([\d.]+)"/g)];

const play = jugada();

// --- editor (como antes) -----------------------------------------------------
const ed = playToSVG(play, { width: 800, height: 600, mode: 'editor' });
const le = lineas(ed);
ok(le.length === 1, 'el editor dibuja la línea del pase');
ok(Number(le[0][5]) === 1.4, 'en el editor conserva su grosor fino');

// --- impresión ---------------------------------------------------------------
const pr = playToSVG(play, { width: 600, height: 440, mode: 'print', padding: 10 });
const lp = lineas(pr);
ok(lp.length === 1, 'en modo impresión también se dibuja la línea del pase');
ok(Number(lp[0][5]) > 1.4, `en papel va más gruesa (${lp[0][5]})`);
ok(/stroke-dasharray="[^"]+"/.test(pr.match(/<line data-ball="1"[^>]*>/)[0]), 'va discontinuada como en el editor');
ok(pr.includes('stroke="#7a4d10"'), 'en papel usa el color sólido del balón');
ok(!/<line data-ball="1"/.test(playToSVG(play, { width: 600, height: 440, mode: 'print', padding: 10, showThrowLine: false })), 'se puede apagar con showThrowLine: false');

// el grosor del pase acompaña al control de grosor de rutas
const pr2 = playToSVG(play, { width: 600, height: 440, mode: 'print', padding: 10, routeScale: 2 });
ok(Number(lineas(pr2)[0][5]) > Number(lp[0][5]), '«muy gruesas» engorda también la línea del pase');

// --- muñequera (el caso del aviso) ------------------------------------------
const html = renderWristbandSheet([play], { playsPerCard: 1 });
const enHtml = [...html.matchAll(/<line data-ball="1"[^>]*>/g)].map((m) => m[0]);
ok(enHtml.length === 1, 'la muñequera incluye la línea del pase');
ok(Number((enHtml[0].match(/stroke-width="([\d.]+)"/) || [])[1]) > 1.4, 'en la muñequera el pase es visible (grueso)');

// el recorte de la muñequera no deja fuera la línea: sus dos extremos caen dentro del viewBox
const vb = html.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/);
ok(!!vb, 'la muñequera va recortada al contenido');
if (vb) {
  const [x, y, w, h] = vb.slice(1).map(Number);
  const [, x1, y1, x2, y2] = enHtml[0].match(/x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/).map(Number);
  const dentro = (px, py) => px >= x && px <= x + w && py >= y && py <= y + h;
  ok(dentro(x1, y1) && dentro(x2, y2), 'los dos extremos del pase quedan dentro del recorte');
}

// dos tramos -> dos líneas
const doble = jugada({
  passes: [
    { fromId: play.players.find((p) => p.role === 'qb').id, toId: play.players.find((p) => p.label === 'X').id, releaseAt: 0.9 },
    { fromId: play.players.find((p) => p.label === 'X').id, toId: play.players.find((p) => p.label === 'Y').id, releaseAt: 2.2 },
  ],
});
const htmlDoble = renderWristbandSheet([doble], { playsPerCard: 1 });
ok([...htmlDoble.matchAll(/<line data-ball="1"/g)].length === 2, 'un doble pase imprime sus dos tramos');

// --- resto de salidas -------------------------------------------------------
const card = playToSVG(play, { width: 96, height: 72, mode: 'card', padding: 6 });
ok(card.length > 0, 'la miniatura sigue generándose');

console.log(`\nLínea de pase impresa: ${n} comprobaciones en verde.`);

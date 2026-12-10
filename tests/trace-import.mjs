// Pruebas del importador de jugadas desde imágenes (parte pura).
import assert from 'node:assert/strict';
import { nombreDesdeArchivo, esquinasDeBorde, vistaDeCampo, normalizadaAYardas } from '../src/trace-import.js';
import { emptyPlaybook } from '../src/model.js';

let ok = 0;
const prueba = (nombre, fn) => {
  fn();
  ok += 1;
  console.log('  ok', nombre);
};

prueba('el nombre sale del fichero, sin extensión ni guiones bajos', () => {
  assert.equal(nombreDesdeArchivo('trips_derecha_rueda.png'), 'Trips derecha rueda');
  assert.equal(nombreDesdeArchivo('C:\\fotos\\Spread - Slant.JPG'), 'Spread - Slant');
  assert.equal(nombreDesdeArchivo('bunch-derecha-roce.webp'), 'Bunch - derecha - roce');
});

prueba('un fichero sin nombre útil recibe uno por defecto', () => {
  assert.equal(nombreDesdeArchivo(''), 'Jugada importada');
  assert.equal(nombreDesdeArchivo('.png'), 'Jugada importada');
});

prueba('las esquinas por defecto son el borde con margen', () => {
  const e = esquinasDeBorde(1000, 800);
  assert.equal(e.length, 4);
  assert.ok(e[0].x > 0 && e[0].y > 0, 'margen arriba-izquierda');
  assert.ok(e[2].x < 1000 && e[2].y < 800, 'margen abajo-derecha');
  // el centro del cuadrilátero cae en el centro de la imagen
  const cx = (e[0].x + e[1].x + e[2].x + e[3].x) / 4;
  const cy = (e[0].y + e[1].y + e[2].y + e[3].y) / 4;
  assert.ok(Math.abs(cx - 500) < 1e-6 && Math.abs(cy - 400) < 1e-6);
});

prueba('la vista de campo mapea la imagen al campo de la jugada', () => {
  const playbook = emptyPlaybook();
  const field = { width: 40, depth: 26, ez: 10 };
  const view = vistaDeCampo(field);
  // esquina superior izquierda de la imagen -> extremo izquierdo y fondo del campo
  const arribaIzq = normalizadaAYardas(0, 0, view);
  const abajoDer = normalizadaAYardas(1, 1, view);
  assert.ok(Math.abs(arribaIzq.x + field.width / 2) < 1.5, `x=${arribaIzq.x}`);
  assert.ok(Math.abs(abajoDer.x - field.width / 2) < 1.5, `x=${abajoDer.x}`);
  assert.ok(arribaIzq.y > abajoDer.y, 'arriba en la imagen = más profundo en el campo');
  assert.ok(arribaIzq.y <= field.depth + 1, `profundidad=${arribaIzq.y}`);
  assert.ok(abajoDer.y >= -6 && abajoDer.y <= 1, `detrás=${abajoDer.y}`);
  assert.ok(playbook.folders.length >= 0);
});

prueba('el centro de la imagen cae en el centro del campo', () => {
  const field = { width: 40, depth: 26, ez: 10 };
  const view = vistaDeCampo(field);
  const centro = normalizadaAYardas(0.5, 0.5, view);
  assert.ok(Math.abs(centro.x) < 0.6, `x=${centro.x}`);
  assert.ok(centro.y > 0 && centro.y < field.depth, `y=${centro.y}`);
});

console.log(`\nImportar imágenes: ${ok} pruebas en verde.`);

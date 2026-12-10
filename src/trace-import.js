// Importar jugadas desde imágenes: cada foto se convierte en una jugada.
//
// Aprovecha el motor del calco (enderezar la foto + detectar fichas y líneas)
// pero sin asistente: coge varias imágenes, asume que el campo es el borde de
// la imagen y crea una jugada por cada una con sus jugadores y rutas.
import { h, escapeHTML, modal, toast } from './ui.js';
import { icon } from './icons.js';
import { cargarImagen, deformarConCanvas, pedirEsquinas, SALIDA_ANCHO, SALIDA_ALTO } from './trace-ui.js';
import { detectarFichas, detectarRutas } from './trace-detect.js';
import { trazoARuta } from './trace-math.js';
import { makeView, pxToField } from './field.js';
import { fieldRectPx } from './renderer.js';

/** Nombre de jugada a partir del nombre del fichero. */
export function nombreDesdeArchivo(nombre) {
  const limpio = String(nombre || '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(png|jpe?g|webp|gif|bmp|heic|avif)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!limpio) return 'Jugada importada';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/** Esquinas por defecto: el borde de la imagen, con un pequeño margen. */
export function esquinasDeBorde(ancho, alto, margen = 0.02) {
  const mx = ancho * margen;
  const my = alto * margen;
  return [
    { x: mx, y: my },
    { x: ancho - mx, y: my },
    { x: ancho - mx, y: alto - my },
    { x: mx, y: alto - my },
  ];
}

/**
 * Vista de referencia para pasar de la imagen enderezada a yardas.
 * Se usa el campo de la jugada, sin zona de anotación (los diagramas suelen
 * mostrar el campo justo), y el mismo tamaño que la imagen deformada.
 */
export function vistaDeCampo(field) {
  return makeView({
    field,
    width: SALIDA_ANCHO,
    height: SALIDA_ALTO,
    padding: 0,
    showEZ: false,
    flipped: false,
  });
}

/** Convierte coordenadas normalizadas (0..1) de la imagen a yardas. */
export function normalizadaAYardas(nx, ny, view) {
  const rect = fieldRectPx(view);
  return pxToField({ x: rect.x + nx * rect.w, y: rect.y + ny * rect.h }, view);
}

/**
 * Analiza una imagen ya cargada y devuelve jugadores y rutas en yardas.
 * @returns {{jugadores:{pos:{x:number,y:number}}[], rutas:{path:{x:number,y:number}[]}[], dataUrl:string}}
 */
export function analizarImagen(img, field, esquinasElegidas) {
  const esquinas =
    Array.isArray(esquinasElegidas) && esquinasElegidas.length === 4
      ? esquinasElegidas
      : esquinasDeBorde(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const deformada = deformarConCanvas(img, esquinas);
  const ctx = deformada.canvas.getContext('2d');
  const pixeles = ctx.getImageData(0, 0, deformada.canvas.width, deformada.canvas.height);
  const imagen = { data: pixeles.data, ancho: deformada.canvas.width, alto: deformada.canvas.height };

  const fichas = detectarFichas(imagen).slice(0, 24);
  const view = vistaDeCampo(field);
  const r2 = (v) => Math.round(v * 2) / 2;

  const jugadores = [];
  for (const f of fichas) {
    const y = normalizadaAYardas(f.x / imagen.ancho, f.y / imagen.alto, view);
    const pos = { x: r2(y.x), y: r2(y.y) };
    // descarta lo que cae fuera del campo (bordes, marcas, ruido)
    if (Math.abs(pos.x) > field.width / 2 + 2) continue;
    if (pos.y < -6 || pos.y > field.depth + field.ez + 2) continue;
    jugadores.push({ pos, original: f, team: 'offense', role: 'wr', label: null });
  }

  // Las rutas se detectan sobre la imagen sin las fichas; luego se asignan al
  // jugador cuya posición detectada queda más cerca del inicio del trazo.
  const trazos = detectarRutas(imagen, fichas).slice(0, 12);
  const rutas = [];
  for (const trazo of trazos) {
    const puntos = trazo.puntos.map((p) => {
      const y = normalizadaAYardas(p.x / imagen.ancho, p.y / imagen.alto, view);
      return { x: r2(y.x), y: r2(y.y) };
    });
    let mejor = -1;
    let mejorDist = 5; // yardas de tolerancia
    jugadores.forEach((j, i) => {
      const d = Math.hypot(j.pos.x - puntos[0].x, j.pos.y - puntos[0].y);
      if (d < mejorDist) {
        mejorDist = d;
        mejor = i;
      }
    });
    if (mejor < 0) continue;
    // Suaviza las esquinas y marca la curva para que el renderer la dibuje suave.
    const curva = trazoARuta(puntos.slice(1), { redondeo: 0.5, suavizado: 1 });
    const path = [jugadores[mejor].pos, ...curva];
    if (path.length < 2) continue;
    rutas.push({ jugador: mejor, path });
  }

  return {
    jugadores: jugadores.map((j) => ({ pos: j.pos, team: j.team, role: j.role, label: j.label, etiqueta: j.etiqueta })),
    rutas,
    dataUrl: deformada.dataUrl,
    ancho: SALIDA_ANCHO,
    alto: SALIDA_ALTO,
  };
}

/**
 * Pide imágenes y crea una jugada por cada una.
 * @param {{store:any, onDone?:Function}} opts
 */
export function importarJugadasDeImagenes({ store, onDone } = {}) {
  const entrada = h('input', {
    type: 'file',
    accept: 'image/*',
    multiple: 'multiple',
    class: 'ti-file',
    'aria-label': 'Elegir imágenes de jugadas',
  });
  entrada.addEventListener('change', async () => {
    const files = [...(entrada.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    await procesar(store, files, onDone);
  });
  document.body.append(entrada);
  entrada.click();
  setTimeout(() => entrada.remove(), 60000);
}

async function procesar(store, files, onDone) {
  const lista = h('div', { class: 'ti-list' });
  const resumen = h('div', { class: 'ti-summary', text: `0 de ${files.length}` });
  const filas = new Map();

  for (const file of files) {
    const fila = h(
      'div',
      { class: 'ti-row' },
      h('span', { class: 'ti-name', text: file.name }),
      h('span', { class: 'ti-state', text: 'En cola…' })
    );
    filas.set(file.name, fila);
    lista.append(fila);
  }

  modal({
    title: 'Importar jugadas desde imágenes',
    subtitle: 'Cada imagen se convierte en una jugada con sus jugadores y rutas.',
    size: 'md',
    body: h('div', { class: 'ti' }, resumen, lista),
    actions: [{ label: 'Cerrar', variant: 'primary' }],
  });

  let ok = 0;
  let fallos = 0;
  let jugadoresTotal = 0;
  let rutasTotal = 0;
  let omitidas = 0;
  let preguntarEsquinas = true; // se puede desactivar para el resto

  for (const file of files) {
    const fila = filas.get(file.name);
    const estado = fila?.querySelector('.ti-state');
    if (estado) {
      estado.textContent = 'Analizando…';
      estado.className = 'ti-state is-working';
    }
    // deja respirar a la interfaz entre imágenes
    await new Promise((r) => setTimeout(r, 16));
    try {
      const { img } = await cargarImagen(file);
      let esquinas = null;
      if (preguntarEsquinas) {
        const eleccion = await pedirEsquinas(img, {
          titulo: `Ajustar el campo · ${file.name}`,
          permitirOmitir: true,
        });
        if (eleccion === null) {
          omitidas += 1;
          if (estado) {
            estado.textContent = 'Omitida';
            estado.className = 'ti-state';
          }
          continue;
        }
        esquinas = eleccion.esquinas;
        // si acepta el borde de la primera, no volvemos a preguntar
        if (eleccion.usarBorde) preguntarEsquinas = false;
      }
      const nombre = nombreDesdeArchivo(file.name);
      const play = store.actions.addPlay('offense', { name: nombre });
      const analisis = analizarImagen(img, play.field, esquinas);

      for (const j of analisis.jugadores) {
        store.actions.addPlayer({
          team: j.team || 'offense',
          role: j.role || 'wr',
          ...(j.label ? { label: j.label } : {}),
          pos: j.pos,
        });
      }
      const creados = store.getPlay()?.players || [];
      for (const ruta of analisis.rutas) {
        const objetivo = creados[creados.length - analisis.jugadores.length + ruta.jugador];
        if (!objetivo) continue;
        store.actions.updatePlayer(objetivo.id, { path: ruta.path, pathType: 'route' });
      }
      // La foto se guarda oculta: sirve para comprobar el resultado.
      store.actions.setTrace({
        dataUrl: analisis.dataUrl,
        ancho: analisis.ancho,
        alto: analisis.alto,
        opacity: 0.35,
        visible: false,
      });

      ok += 1;
      jugadoresTotal += analisis.jugadores.length;
      rutasTotal += analisis.rutas.length;
      if (estado) {
        estado.textContent = `${analisis.jugadores.length} jugadores · ${analisis.rutas.length} rutas`;
        estado.className = 'ti-state is-ok';
      }
    } catch (err) {
      console.error('[importar]', file.name, err);
      fallos += 1;
      if (estado) {
        estado.textContent = 'No se pudo leer';
        estado.className = 'ti-state is-error';
      }
    }
    resumen.textContent = `${ok + fallos} de ${files.length}`;
  }

  resumen.textContent = `${ok} jugada${ok === 1 ? '' : 's'} creada${ok === 1 ? '' : 's'}${
    fallos ? `, ${fallos} con error` : ''
  }${omitidas ? `, ${omitidas} omitida${omitidas === 1 ? '' : 's'}` : ''} · ${jugadoresTotal} jugadores · ${rutasTotal} rutas`;
  toast(
    ok
      ? `${ok} jugada${ok === 1 ? '' : 'es'} importada${ok === 1 ? '' : 's'}`
      : 'No se pudo importar ninguna imagen',
    ok ? 'ok' : 'error',
    3000
  );
  onDone?.();
}

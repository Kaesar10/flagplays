// Idioma de la app: español (por defecto) e inglés.
//
// Estrategia: un diccionario de frases (español -> inglés) y un traductor de
// DOM que recorre los textos y los atributos visibles después de cada pintado.
// Así no hay que tocar cada plantilla y las cadenas generadas en caliente
// (contadores, nombres de menú, avisos) también se traducen.

const KEY = 'flagplays.lang';

export const LANGS = [
  { id: 'es', label: 'Español', short: 'ES' },
  { id: 'en', label: 'English', short: 'EN' },
];

/** Frases de la interfaz. Clave: texto exacto en español. */
const EN = {
  // --- secciones y navegación
  Jugadas: 'Plays',
  Catálogo: 'Catalog',
  Rutas: 'Routes',
  Árbol: 'Tree',
  Muñequeras: 'Wristbands',
  Carpetas: 'Folders',
  Libreta: 'Playbook',
  Plantilla: 'Roster',
  'Nueva jugada': 'New play',
  'Nueva jugada de pase': 'New pass play',
  'Nueva jugada de carrera': 'New run play',
  'Nueva defensa': 'New defense',
  'Duplicar jugada actual': 'Duplicate current play',
  'Importar jugadas desde imágenes…': 'Import plays from images…',
  'Importar libreta…': 'Import playbook…',
  'Restaurar copia de seguridad': 'Restore backup',
  'Quitar el balón de la jugada': 'Remove ball from play',
  'Borrar el recorrido del balón': 'Clear ball path',
  'Términos y condiciones': 'Terms and conditions',
  'Idioma': 'Language',
  'Cambiar idioma': 'Change language',
  'Analizar jugada': 'Analyze play',
  Exportar: 'Export',
  Importar: 'Import',
  Guardar: 'Save',
  Cancelar: 'Cancel',
  Cerrar: 'Close',
  Aceptar: 'OK',
  Continuar: 'Continue',
  Volver: 'Back',
  Eliminar: 'Delete',
  Borrar: 'Delete',
  Renombrar: 'Rename',
  Duplicar: 'Duplicate',
  Editar: 'Edit',
  Abrir: 'Open',
  'Abrir en Jugadas': 'Open in Plays',
  'Añadir jugada': 'Add play',
  'Añadir jugadas': 'Add plays',
  'Añadir a una carpeta': 'Add to a folder',
  'Añadir a la libreta': 'Add to playbook',
  'Añadir a mi libreta': 'Add to my playbook',
  'Añadir y editar': 'Add and edit',
  'A la carpeta': 'To folder',
  'A la muñequera': 'To wristband',
  'Nueva carpeta…': 'New folder…',
  'Quitar de la libreta': 'Remove from playbook',
  'Quitar o borrar…': 'Remove or delete…',
  'Borrar del catálogo': 'Delete from catalog',
  'Borrar jugada': 'Delete play',
  'Quitar sus pases': 'Remove its passes',
  'Borrar todos los pases': 'Delete all passes',
  'Salida del pase…': 'Pass release point…',
  'Lanza a…': 'Throw to…',
  'Recibe de…': 'Receive from…',
  'Lanza a': 'Throw to',
  'Recibe': 'Receive',
  'Da el balón': 'Hand the ball',
  'Pase': 'Pass',
  'Motion': 'Motion',
  'Ruta': 'Route',
  'Mover': 'Move',
  'Balón': 'Ball',
  'Recorrido': 'Ball path',
  'Dibujar ruta': 'Draw route',
  'Seguir dibujando la ruta': 'Keep drawing the route',
  'Dibujar motion': 'Draw motion',
  'Seguir dibujando el motion': 'Keep drawing the motion',
  'Borrar ruta': 'Delete route',
  'Borrar motion': 'Delete motion',
  'Espejar ruta': 'Mirror route',
  'Ruta de la biblioteca…': 'Route from library…',
  'Recorrido del balón': 'Ball path',
  'Dibujar recorrido': 'Draw ball path',
  'Mover balón': 'Move ball',
  'Colocar balón': 'Place ball',
  'Borrar recorrido': 'Clear ball path',
  'Quitar balón': 'Remove ball',
  'Deshacer tramo': 'Undo point',
  'Pase al final': 'Pass to route end',
  'Pase al final ✓': 'Pass to route end ✓',
  'Elegir receptor': 'Choose receiver',
  'Recibe:': 'Receives:',
  'Por tiempo (según el lanzamiento)': 'By time (at release)',
  'Inicio de la ruta': 'Start of the route',
  'Final de la ruta': 'End of the route',
  'Este jugador no tiene ruta dibujada': 'This player has no route drawn',

  // --- libreta
  'Buscar jugadas…': 'Search plays…',
  Todas: 'All',
  Ofensiva: 'Offense',
  Defensiva: 'Defense',
  'Sin carpeta': 'No folder',
  'guardado local': 'saved locally',
  'Libreta vacía': 'Playbook is empty',
  'Sin resultados': 'No results',
  'Nombre de la libreta': 'Playbook name',
  'Cambiar el nombre de la libreta': 'Rename the playbook',
  'Renombrar jugada': 'Rename play',
  'Nombre de la jugada': 'Play name',
  'Ir a la jugada': 'Go to play',
  'Añadir a carpeta…': 'Add to folder…',
  Subir: 'Move up',
  Bajar: 'Move down',
  'Al principio': 'To the top',
  'Al final': 'To the bottom',
  'Exportar PNG': 'Export PNG',
  'Enlace para compartir': 'Share link',

  // --- inspector
  'FORMACIÓN': 'FORMATION',
  Plantilla: 'Preset',
  'Elige formación': 'Choose formation',
  'JUGADORES OFENSIVOS': 'OFFENSIVE PLAYERS',
  'BALÓN': 'BALL',
  Receptor: 'Receiver',
  Lanzamiento: 'Release',
  'Sin lanzamiento': 'No pass',
  '— Sin lanzamiento —': '— No pass —',
  'Etiqueta': 'Label',
  Dorsal: 'Number',
  'Rol': 'Role',
  Color: 'Color',
  'PERSONALIZACIÓN DEL JUGADOR': 'PLAYER CUSTOMIZATION',
  'Forma propia': 'Custom shape',
  'Color de su ruta': 'Route color',
  'Tamaño propio': 'Custom size',
  'Igual que todo el equipo': 'Same as the team',
  'Quitar estilo': 'Remove style',
  'RUTA Y BIBLIOTECA': 'ROUTE AND LIBRARY',
  'Dibujar ruta': 'Draw route',
  Invertir: 'Invert',
  Borrar: 'Clear',
  'JUGADOR': 'PLAYER',
  'Ofensiva': 'Offense',

  // --- catálogo
  'Buscar jugada por nombre, formación, lectura o concepto': 'Search by name, formation, reading or concept',
  'Limpiar filtros': 'Clear filters',
  'Limpiar': 'Clear',
  'Ninguna jugada con esos filtros': 'No plays with those filters',
  'Prueba a quitar algún filtro o a buscar otra cosa.': 'Try removing a filter or searching something else.',
  'TIPO': 'TYPE',
  'DISTANCIA': 'DISTANCE',
  'ZONA QUE ATACA': 'SIDE',
  'CONTRA DEFENSA': 'VS DEFENSE',
  'SITUACIÓN': 'SITUATION',
  'FORMACIÓN': 'FORMATION',
  'CONCEPTO': 'CONCEPT',
  'ORIGEN': 'SOURCE',
  Ejemplo: 'Example',
  Mía: 'Mine',
  'En tu libreta': 'In your playbook',
  'Fuera de la libreta': 'Not in playbook',
  'Marcar las': 'Mark all',
  'Quitar marcas': 'Clear marks',
  marcada: 'selected',
  marcadas: 'selected',

  // --- carpetas
  'Mis carpetas': 'My folders',
  'Carpetas de': 'Folders of',
  'Vaciar carpeta': 'Empty folder',
  'Borrar carpeta': 'Delete folder',
  'Duplicar carpeta': 'Duplicate folder',
  'Renombrar carpeta': 'Rename folder',
  'Haz una carpeta para cada situación.': 'Make one folder per situation.',
  'Exportar carpeta': 'Export folder',

  // --- impresión / muñequeras
  'Imprimir material': 'Print material',
  'TIPO DE SALIDA': 'OUTPUT TYPE',
  'Muñequera': 'Wristband',
  'Hoja de jugadas': 'Play sheet',
  'Call sheet del entrenador': 'Coach call sheet',
  'Tarjetas de bolsillo': 'Pocket cards',
  'PAPEL': 'PAPER',
  'Tamaño de la muñequera': 'Wristband size',
  'Jugadas por celda': 'Plays per cell',
  'Cuadrícula de la hoja': 'Sheet grid',
  Columnas: 'Columns',
  Filas: 'Rows',
  Ancho: 'Width',
  Alto: 'Height',
  'Auto': 'Auto',
  'CONTENIDO': 'CONTENT',
  'Mostrar diagrama': 'Show diagram',
  'Mostrar defensas': 'Show defense',
  'Mostrar nombre': 'Show name',
  'Mostrar número de llamada': 'Show call number',
  'Mostrar notas y consejos': 'Show notes and tips',
  'Líneas de corte': 'Cut lines',
  'Tamaño del dibujo': 'Diagram size',
  'Ajustar al contenido': 'Fit to content',
  'Normal': 'Normal',
  'Grande': 'Large',
  'Muy grande': 'Extra large',
  'NUMERACIÓN': 'NUMBERING',
  'Numerar desde': 'Number from',
  'JUGADAS': 'PLAYS',
  'Vista previa': 'Preview',
  'Imprimir / guardar PDF': 'Print / save PDF',
  'jugadas seleccionadas': 'plays selected',
  'páginas': 'pages',
  'página': 'page',

  // --- diálogos y avisos
  'Aceptar y continuar': 'Accept and continue',
  'Actualizado el': 'Updated on',
  'Copiar este texto': 'Copy this text',
  'Texto copiado al portapapeles': 'Text copied to clipboard',
  'Documentos legales': 'Legal documents',
  'Texto legal': 'Legal text',
  'He leído y acepto los términos y condiciones de uso y la política de privacidad.':
    'I have read and accept the terms of use and the privacy policy.',
  'Términos y condiciones': 'Terms and conditions',
  'Antes de empezar, lee y acepta estas condiciones.': 'Before you start, read and accept these terms.',
  'Marca la casilla para poder continuar': 'Check the box to continue',
  'Guardado': 'Saved',
  'Deshacer': 'Undo',
  'Rehacer': 'Redo',
  'Editor': 'Editor',
  'Animar': 'Animate',
  'Simular': 'Simulate',
  'Analizar': 'Analyze',
  'Jugada nueva': 'New play',
  'Sin pases': 'No passes',
  'Sin nombre': 'Unnamed',
  'Nombre': 'Name',
  'Descripción': 'Description',
  'Notas': 'Notes',
  'Equipo': 'Team',
  'Añadir': 'Add',
  'Quitar': 'Remove',
  'Cerrar sesión': 'Close',
  'Buscar': 'Search',
  'Idioma de la app': 'App language',
  'Español': 'Spanish',
  'English': 'English',
  // --- etiquetas que quedaban sueltas
  Defensa: 'Defense',
  Defensiva: 'Defense',
  Ofensiva: 'Offense',
  Jugada: 'Play',
  Jugadas: 'Plays',
  Formación: 'Formation',
  '— Elegir formación —': '— Choose formation —',
  'Formación base': 'Base formation',
  'Jugadores ofensivos': 'Offensive players',
  'JUGADORES OFENSIVOS': 'OFFENSIVE PLAYERS',
  Nombres: 'Names',
  Zonas: 'Zones',
  Calcar: 'Trace',
  'Calcar desde una foto…': 'Trace from a photo…',
  'Mostrar u ocultar la foto': 'Show or hide the photo',
  'Añadir jugador': 'Add player',
  'Pase corto': 'Short pass',
  'Pase medio': 'Medium pass',
  'Pase profundo': 'Deep pass',
  Carrera: 'Run',
  'Juego de engaño': 'Trick play',
  'Conversión': 'Conversion',
  Zona: 'Zone',
  Hombre: 'Man',
  'Presión': 'Pressure',
  Propiedades: 'Properties',
  'Sección: Árbol de rutas': 'Section: route tree',
  'Configuración del campo': 'Field settings',
  'Analizar la jugada': 'Analyze the play',
  'Exportar / compartir': 'Export / share',
  'Imprimir muñequeras': 'Print wristbands',
  'Animar la jugada': 'Animate the play',
  'Simular la jugada': 'Simulate the play',
  'Información legal': 'Legal information',
  'Ayuda y atajos': 'Help and shortcuts',
  'Cargar jugadas de ejemplo': 'Load example plays',
  'Jugadas de ejemplo cargadas': 'Example plays loaded',
  'No hay presets disponibles': 'No presets available',
  'privacidad y aviso legal': 'privacy and legal notice',
  'Animación': 'Animation',
  'Reproducir': 'Play',
  'Pausa': 'Pause',
  'Velocidad': 'Speed',
  'Jugadores': 'Players',
  'Ocultar': 'Hide',
  'Mostrar': 'Show',
  'Nombre del equipo': 'Team name',
  'Añadir a la libreta': 'Add to playbook',
  'Jugada guardada': 'Play saved',
  'Sin jugada': 'No play',
  'Sin cambios': 'No changes',
  'Jugadas de la libreta': 'Playbook plays',
  'Menú': 'Menu',
  'Cerrar menú': 'Close menu',
  'Buscar jugada…': 'Search play…',
  'Renombrar libreta': 'Rename playbook',
  'Propiedades de la jugada': 'Play properties',
  'Apariencia y colores': 'Appearance and colors',
  'Sección: Catálogo de jugadas': 'Section: play catalog',
  'Sección: Rutas': 'Section: routes',
  'Sección: Árbol de rutas': 'Section: route tree',
  'Borrar todo y empezar de cero': 'Delete everything and start over',
  'Analizar la jugada contra todas tus defensas': 'Analyze the play against all your defenses',
  'Exportar imagen, JSON o enlace': 'Export image, JSON or link',
  'Muñequeras y hojas de jugadas': 'Wristbands and play sheets',
  'Más opciones': 'More options',
  Ayuda: 'Help',
  Ninguna: 'None',
  NUMERACIÓN: 'NUMBERING',
  Numeración: 'Numbering',
  Número: 'Number',
  JUGADAS: 'PLAYS',
  Jugadas: 'Plays',
  Pequeño: 'Small',
  Pequeños: 'Small',
  Pequeña: 'Small',
  Grandes: 'Large',
  'Tamaño de los jugadores': 'Player size',
  'Número de llamada': 'Call number',
  'Texto de la celda': 'Cell text',
  'Nombre de la jugada': 'Play name',
  'Jugadas por celda': 'Plays per cell',
  'Tamaño del nombre de la jugada': 'Play name size',
  'Tamaño de los jugadores': 'Player size',
  'Tamaño del número de llamada': 'Call number size',
  'Pequeños': 'Small',

  'Abrir libreta': 'Open playbook',
  'Abrir propiedades': 'Open properties',
  'Guardar jugada': 'Save play',
  'Cambiar etiqueta…': 'Change label…',
  'Color del jugador…': 'Player color…',
  'Duplicar jugador': 'Duplicate player',
  'Eliminar jugador': 'Delete player',
  'Marcar como QB': 'Mark as QB',
  'Omitir esta imagen': 'Skip this image',
  'Usar el borde tal cual': 'Use the edge as is',
  'Ajustar el campo de la foto': 'Adjust the field in the photo',
  'Guardar PDF': 'Save PDF',
  'Imprimir…': 'Print…',
  'Tamaño de la muñequera': 'Wristband size',
  'Imprimir / Guardar PDF': 'Print / save PDF',
  'La página medirá': 'The page will measure',
  // --- vista 3D
  'Vista 3D': '3D view',
  'Ver la jugada en 3D': 'View the play in 3D',
  'Ver en 3D': 'View in 3D',
  'Arrastra para girar · rueda para acercar': 'Drag to rotate · scroll to zoom',
  Reproducir: 'Play',
  Pausa: 'Pause',
  'Velocidad de reproducción': 'Playback speed',
  'Mostrar las rutas sobre el césped': 'Show routes on the turf',
  'Mostrar las etiquetas de los jugadores': 'Show player labels',
  'Repetir en bucle': 'Loop playback',
  Bucle: 'Loop',
  'Pantalla completa': 'Full screen',
  'Salir de pantalla completa': 'Exit full screen',
  'Cerrar vista 3D': 'Close 3D view',
  'Cerrar (Esc)': 'Close (Esc)',
  Cámara: 'Camera',
  Aérea: 'Aerial',
  Lateral: 'Sideline',
  Etiquetas: 'Labels',
  COMPLETADO: 'COMPLETED',
  CUBIERTO: 'COVERED',
  INCOMPLETO: 'INCOMPLETE',
  SACO: 'SACK',
  'Abre una jugada para verla en 3D': 'Open a play to view it in 3D',
  'Visualización 3D de la jugada': '3D visualization of the play',
  'Vista 3D de la jugada': '3D view of the play',
  'Progreso de la jugada': 'Play progress',
  Grabar: 'Record',
  'Grabando…': 'Recording…',
  'Grabando el vídeo…': 'Recording the video…',
  'Grabar la jugada en vídeo (WebM)': 'Record the play as video (WebM)',
  'Vídeo guardado': 'Video saved',
  'No se pudo grabar el vídeo': 'Could not record the video',
  'No se pudo guardar el vídeo': 'Could not save the video',
  'Este dispositivo no permite grabar vídeo': 'This device cannot record video',
  '4 vistas': '4 views',
  'Multicámara': 'Multi-camera',
  'Ver la jugada en 4 ángulos a la vez': 'Watch the play from 4 angles at once',
  'Grabar vídeo: recorrido por 4 cámaras (TV → QB → Aérea → Lateral)': 'Record video: 4-camera tour (TV → QB → Aerial → Sideline)',
  'Grabar las 4 vistas en un vídeo (WebM)': 'Record the 4 views in one video (WebM)',
  'Ver la jugada en 3D (3)': 'View the play in 3D (3)',
  'Cargando jugadores 3D…': 'Loading 3D players…',
  'Cámara ': 'Camera ',
};




/** Patrones con números: se aplican sobre el texto completo. */
const RULES = [
  [/^(\d+) de (\d+) jugadas$/, (m) => `${m[1]} of ${m[2]} plays`],
  [/^(\d+) de (\d+)$/, (m) => `${m[1]} of ${m[2]}`],
  [/^(\d+) jugadas?$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'play' : 'plays'}`],
  [/^(\d+) jugadas seleccionadas$/, (m) => `${m[1]} plays selected`],
  [/^(\d+) páginas?$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'page' : 'pages'}`],
  [/^(\d+) marcadas?$/, (m) => `${m[1]} selected`],
  [/^(\d+) de (\d+) marcadas$/, (m) => `${m[1]} of ${m[2]} selected`],
  [/^(\d+) jugada(?:s)? · guardado local$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'play' : 'plays'} · saved locally`],
  [/^(\d+) jugadas$/, (m) => `${m[1]} plays`],
  [/^Cámara (.+)$/, (m) => `${EN[m[1]] || m[1]} camera`],
  [/^La página medirá (.+)$/, (m) => `The page will measure ${m[1]}`],
  [/^Una muñequera por página · (.+)$/, (m) => `One wristband per page · ${m[1]}`],
  [/^Tamaño de la muñequera · (.+)$/, (m) => `Wristband size · ${m[1]}`],
  [/^(\d+) por hoja · (.+)$/, (m) => `${m[1]} per sheet · ${m[2]}`],
  [/^Formación de (.+) (\d+v\d+)$/, (m) => `${EN[m[1]] || m[1]} formation ${m[2]}`],
];

let lang = 'es';
const listeners = new Set();
let observer = null;
let applying = false;

/** Idioma actual. */
export function getLang() {
  return lang;
}

/** ¿Está en inglés? */
export function isEnglish() {
  return lang === 'en';
}

/** Texto traducido de una frase en español. */
export function t(es, vars = null) {
  const base = String(es ?? '');
  if (lang !== 'en') return base;
  let out = EN[base] ?? traducirPatrones(base);
  if (vars && typeof vars === 'object') {
    out = out.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  }
  return out;
}

function traducirPatrones(texto) {
  for (const [re, fn] of RULES) {
    const m = texto.match(re);
    if (m) return fn(m);
  }
  return texto;
}

/** Carga el idioma guardado (o el del sistema la primera vez). */
export function loadLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') {
      lang = saved;
      return lang;
    }
    const nav = String(navigator?.language || 'es').slice(0, 2).toLowerCase();
    lang = nav === 'en' ? 'en' : 'es';
  } catch {
    lang = 'es';
  }
  return lang;
}

/** Cambia el idioma, lo guarda y avisa a quien escuche. */
export function setLang(next) {
  if (next !== 'es' && next !== 'en') return lang;
  if (lang === next) return lang;
  lang = next;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* sin almacenamiento: se queda solo en memoria */
  }
  if (typeof document !== 'undefined') {
    document.documentElement?.setAttribute('lang', lang);
    document.documentElement?.setAttribute('data-lang', lang);
  }
  for (const fn of listeners) {
    try {
      fn(lang);
    } catch {
      /* un oyente roto no debe impedir el cambio */
    }
  }
  if (typeof document !== 'undefined') translateDom();
  return lang;
}

/** Alterna español/inglés. */
export function toggleLang() {
  return setLang(lang === 'en' ? 'es' : 'en');
}

/** Se llama cada vez que cambia el idioma. */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE']);
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];

function traducirTexto(texto) {
  const limpio = texto.trim();
  if (!limpio) return null;
  const directo = EN[limpio];
  if (directo) return { tipo: 'exacto', valor: directo };
  const patron = traducirPatrones(limpio);
  if (patron !== limpio) return { tipo: 'patron', valor: patron };
  return null;
}

/**
 * Traduce los textos y atributos visibles dentro de `root`.
 * Al volver al español se restauran los originales guardados.
 */
export function translateDom(root = typeof document !== 'undefined' ? document.body : null) {
  if (!root || typeof document === 'undefined' || applying) return;
  applying = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent || SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-no-i18n]')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodos = [];
    while (walker.nextNode()) nodos.push(walker.currentNode);
    for (const nodo of nodos) {
      const original = nodo.__i18nEs ?? nodo.nodeValue;
      const texto = nodo.nodeValue;
      if (lang === 'en') {
        const cambio = traducirTexto(texto);
        if (cambio) {
          if (nodo.__i18nEs === undefined) nodo.__i18nEs = original;
          const lead = texto.match(/^\s*/)[0];
          const trail = texto.match(/\s*$/)[0];
          nodo.nodeValue = lead + cambio.valor + trail;
        }
      } else if (nodo.__i18nEs !== undefined) {
        nodo.nodeValue = nodo.__i18nEs;
        delete nodo.__i18nEs;
      }
    }
    const elementos = root.querySelectorAll('*');
    for (const el of elementos) {
      if (SKIP_TAGS.has(el.tagName)) continue;
      for (const attr of ATTRS) {
        const actual = el.getAttribute(attr);
        if (!actual) continue;
        const clave = `i18n:${attr}`;
        const guardado = el.dataset[`${attr.replace(/-/g, '')}Es`];
        if (lang === 'en') {
          const cambio = traducirTexto(actual);
          if (cambio) {
            if (guardado === undefined) el.dataset[`${attr.replace(/-/g, '')}Es`] = actual;
            el.setAttribute(attr, cambio.valor);
          }
        } else if (guardado !== undefined) {
          el.setAttribute(attr, guardado);
          delete el.dataset[`${attr.replace(/-/g, '')}Es`];
        }
        void clave;
      }
    }
  } finally {
    applying = false;
  }
}

/** Re-traduce cuando la app repinta (menos de 80 ms después del último cambio). */
let pending = 0;
function scheduleTranslate() {
  clearTimeout(pending);
  pending = setTimeout(() => {
    if (lang === 'en') translateDom();
  }, 80);
}

/** Arranca el idioma y el observador de cambios del DOM. */
export function initI18n() {
  loadLang();
  if (typeof document !== 'undefined') {
    document.documentElement?.setAttribute('lang', lang);
    document.documentElement?.setAttribute('data-lang', lang);
    if (lang === 'en') translateDom();
  }
  if (typeof document !== 'undefined' && typeof MutationObserver === 'function' && !observer) {
    observer = new MutationObserver(scheduleTranslate);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  return lang;
}

/** Texto del botón: idioma al que se cambiaría. */
export function languageButtonLabel() {
  return lang === 'en' ? 'Español' : 'English';
}

// Idioma: diccionario, patrones con números y cambio persistente.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { t, getLang, setLang, toggleLang, loadLang, onLangChange, LANGS, languageButtonLabel } = await import('../src/i18n.js');

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
  console.log('  ok', msg);
};

ok(LANGS.map((l) => l.id).join(',') === 'es,en', 'hay español e inglés');
ok(getLang() === 'es', 'arranca en español');

ok(t('Jugadas') === 'Jugadas', 'en español no cambia el texto');
ok(t('Jugadas', null) === 'Jugadas', 'sin idioma inglés devuelve el original');

setLang('en');
ok(getLang() === 'en', 'cambia a inglés');
ok(t('Jugadas') === 'Plays', 'traduce una etiqueta');
ok(t('Formación base') === 'Base formation', 'traduce la formación base');
ok(t('Jugadores ofensivos') === 'Offensive players', 'traduce etiquetas del inspector');
ok(t('Añadir a mi libreta') === 'Add to my playbook', 'traduce botones del catálogo');
ok(t('3 jugadas') === '3 plays', 'traduce contadores');
ok(t('1 jugada') === '1 play', 'singular y plural');
ok(t('2 de 104 jugadas') === '2 of 104 plays', 'traduce «X de Y jugadas»');
ok(t('Formación de Conversión 5v5') === 'Conversion formation 5v5', 'traduce la formación con nombre');
ok(t('texto que no existe') === 'texto que no existe', 'lo desconocido se queda igual');

ok(store.get('flagplays.lang') === 'en', 'el idioma se guarda');
ok(languageButtonLabel() === 'Español', 'el botón ofrece el otro idioma');

let avisos = 0;
const off = onLangChange(() => {
  avisos += 1;
});
setLang('es');
ok(avisos === 1, 'avisa del cambio de idioma');
off();
setLang('en');
ok(avisos === 1, 'deja de avisar al desuscribirse');

toggleLang();
ok(getLang() === 'es', 'alterna entre los dos idiomas');

store.set('flagplays.lang', 'en');
ok(loadLang() === 'en', 'recupera el idioma guardado');

console.log(`\nIdioma: ${n} comprobaciones en verde.`);

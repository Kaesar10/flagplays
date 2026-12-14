// Genera las páginas web de los textos legales (español e inglés) y un JSON
// para el documento de Drive, a partir de src/legal-texts.js y
// src/legal-texts-en.js. Uso: node tools/build-legal-docs.mjs
import fs from 'node:fs';
import path from 'node:path';
import {
  LEGAL_DOCS,
  LEGAL_TITULAR,
  LEGAL_UPDATED,
  legalUpdated,
  legalDocsFor,
  legalDocToText,
} from '../src/legal-texts.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const salida = path.join(ROOT, 'docs');
const salidaEn = path.join(salida, 'en');

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Nombre de fichero en inglés para cada documento. */
const SLUG_EN = {
  privacidad: 'privacy',
  terminos: 'terms',
  'aviso-legal': 'legal-notice',
  licencia: 'license',
  'datos-play': 'data-safety',
};

const TEXTOS = {
  es: {
    lang: 'es',
    updatedLabel: 'FlagPlays · actualizado el',
    home: 'Inicio',
    project: 'Proyecto',
    summary: 'Resumen:',
    navLabel: 'Otros documentos',
    switchTo: 'English version',
    switchHref: (id) => `en/${SLUG_EN[id] || id}.html`,
    indexTitle: 'Información legal de FlagPlays',
    indexSub: 'Textos legales de la aplicación',
  },
  en: {
    lang: 'en',
    updatedLabel: 'FlagPlays · updated on',
    home: 'Home',
    project: 'Project',
    summary: 'Summary:',
    navLabel: 'Other documents',
    switchTo: 'Versión en español',
    switchHref: (id) => `../${id}.html`,
    indexTitle: 'FlagPlays legal information',
    indexSub: 'Legal texts of the application',
  },
};

function bloqueHTML(block, dict) {
  if (block.t === 'h') return `<h2>${esc(block.text)}</h2>`;
  if (block.t === 'p') return `<p>${esc(block.text)}</p>`;
  if (block.t === 'note') {
    const limpio = String(block.text).replace(/^(Resumen|Summary):\s*/i, '');
    return `<div class="box"><strong>${dict.summary}</strong> ${esc(limpio)}</div>`;
  }
  if (block.t === 'ul') return `<ul>${block.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
  return '';
}

function pagina(doc, lang) {
  const dict = TEXTOS[lang];
  const docs = legalDocsFor(lang);
  const nav = docs
    .filter((d) => d.id !== doc.id)
    .map((d) => {
      const href = lang === 'en' ? `${SLUG_EN[d.id] || d.id}.html` : `${d.id}.html`;
      return `<a href="${href}">${esc(d.title)}</a>`;
    })
    .join(' · ');
  return `<!doctype html>
<html lang="${dict.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(doc.title)} · FlagPlays</title>
    <style>
      :root { color-scheme: light dark; }
      body { margin: 0; padding: 32px 20px 64px; font-family: -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.65; background: #0b1114; color: #dbe7e2; }
      main { max-width: 760px; margin: 0 auto; }
      h1 { font-size: 1.85rem; margin: 0 0 4px; }
      .sub { color: #94a8a0; margin: 0 0 28px; font-size: 0.95rem; }
      h2 { font-size: 1.1rem; margin: 30px 0 8px; color: #9ae63f; }
      p, li { font-size: 1rem; }
      ul { padding-left: 22px; }
      code { background: #16212a; padding: 1px 6px; border-radius: 4px; font-size: 0.92em; }
      .box { margin: 22px 0; padding: 15px 18px; background: #101a21; border: 1px solid #22333c; border-left: 3px solid #9ae63f; border-radius: 8px; }
      a { color: #9ae63f; }
      .nav { margin-top: 44px; padding-top: 18px; border-top: 1px solid #22333c; font-size: 0.9rem; color: #7d8f88; }
      .lang { float: right; font-size: 0.85rem; }
    </style>
  </head>
  <body>
    <main>
      <span class="lang"><a href="${dict.switchHref(doc.id)}">${dict.switchTo}</a></span>
      <h1>${esc(doc.title)}</h1>
      <p class="sub">${dict.updatedLabel} ${esc(legalUpdated(lang))}</p>
      ${doc.blocks.map((b) => bloqueHTML(b, dict)).join('\n      ')}
      <div class="nav">
        ${nav} · <a href="${lang === 'en' ? 'index.html' : 'legal.html'}">${dict.home}</a><br /><br />
        ${dict.project}: <a href="${esc(LEGAL_TITULAR.repo)}">${esc(LEGAL_TITULAR.repo)}</a>
      </div>
    </main>
  </body>
</html>
`;
}

// --- Español -----------------------------------------------------------------
let escritos = 0;
for (const doc of LEGAL_DOCS) {
  const file = path.join(salida, `${doc.id}.html`);
  fs.writeFileSync(file, pagina(doc, 'es'), 'utf8');
  escritos += 1;
}
// La política de privacidad se sirve también en la URL corta que ya usa Play.
fs.writeFileSync(
  path.join(salida, 'privacidad.html'),
  pagina(LEGAL_DOCS.find((d) => d.id === 'privacidad'), 'es'),
  'utf8'
);

const indice = `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Información legal · FlagPlays</title>
<style>body{margin:0;padding:32px 20px 64px;font-family:-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.65;background:#0b1114;color:#dbe7e2}a{color:#9ae63f}h1{font-size:1.8rem}h2{font-size:1.1rem;margin:26px 0 4px}p{color:#a9bcb4;margin:0}</style>
</head><body><main>
<h1>Información legal de FlagPlays</h1>
<p><a href="en/legal.html">English version</a></p>
${LEGAL_DOCS.map((d) => `<h2><a href="${d.id}.html">${esc(d.title)}</a></h2><p>${esc(d.summary)}</p>`).join('\n')}
<p style="margin-top:32px">Proyecto: <a href="${esc(LEGAL_TITULAR.repo)}">${esc(LEGAL_TITULAR.repo)}</a> · <a href="./">Inicio</a></p>
</main></body></html>
`;
fs.writeFileSync(path.join(salida, 'legal.html'), indice, 'utf8');

// --- Inglés ------------------------------------------------------------------
fs.mkdirSync(salidaEn, { recursive: true });
const docsEn = legalDocsFor('en');
for (const doc of docsEn) {
  const file = path.join(salidaEn, `${SLUG_EN[doc.id] || doc.id}.html`);
  fs.writeFileSync(file, pagina(doc, 'en'), 'utf8');
  escritos += 1;
}
// Alias corto de privacidad en inglés (por si se enlaza desde la ficha de Play).
fs.writeFileSync(
  path.join(salidaEn, 'privacy.html'),
  pagina(docsEn.find((d) => d.id === 'privacidad'), 'en'),
  'utf8'
);

const indiceEn = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Legal information · FlagPlays</title>
<style>body{margin:0;padding:32px 20px 64px;font-family:-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.65;background:#0b1114;color:#dbe7e2}a{color:#9ae63f}h1{font-size:1.8rem}h2{font-size:1.1rem;margin:26px 0 4px}p{color:#a9bcb4;margin:0}</style>
</head><body><main>
<h1>${TEXTOS.en.indexTitle}</h1>
<p><a href="../legal.html">Versión en español</a></p>
${docsEn.map((d) => `<h2><a href="${SLUG_EN[d.id] || d.id}.html">${esc(d.title)}</a></h2><p>${esc(d.summary)}</p>`).join('\n')}
<p style="margin-top:32px">${TEXTOS.en.project}: <a href="${esc(LEGAL_TITULAR.repo)}">${esc(LEGAL_TITULAR.repo)}</a> · <a href="../">${TEXTOS.en.home}</a></p>
</main></body></html>
`;
fs.writeFileSync(path.join(salidaEn, 'legal.html'), indiceEn, 'utf8');
fs.writeFileSync(path.join(salidaEn, 'index.html'), indiceEn, 'utf8');

// --- JSON --------------------------------------------------------------------
const json = {
  app: LEGAL_TITULAR.app,
  titular: LEGAL_TITULAR,
  updated: LEGAL_UPDATED,
  updatedEn: legalUpdated('en'),
  docs: LEGAL_DOCS.map((d) => ({ id: d.id, title: d.title, summary: d.summary, text: legalDocToText(d) })),
  docsEn: docsEn.map((d) => ({
    id: d.id,
    slug: SLUG_EN[d.id] || d.id,
    title: d.title,
    summary: d.summary,
    text: legalDocToText(d),
  })),
};
fs.writeFileSync(path.join(salida, 'legal.json'), JSON.stringify(json, null, 2), 'utf8');

console.log(`Páginas generadas: ${escritos} documentos + 2 índices (docs/ y docs/en/)`);
console.log(`JSON: docs/legal.json (${LEGAL_DOCS.length} documentos en cada idioma)`);

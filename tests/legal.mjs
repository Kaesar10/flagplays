// Tests de los textos legales: estructura, contenido obligatorio y generación.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LEGAL_DOCS,
  LEGAL_TITULAR,
  LEGAL_UPDATED,
  getLegalDoc,
  legalDocToText,
  legalDocsFor,
  legalUpdated,
} from '../src/legal-texts.js';

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  n++;
};

const root = path.resolve(import.meta.dirname, '..');

// ---------- estructura ----------
ok(LEGAL_DOCS.length === 5, 'hay cinco documentos legales');
ok(
  LEGAL_DOCS.map((d) => d.id).join(',') === 'privacidad,terminos,aviso-legal,licencia,datos-play',
  'los identificadores son los esperados'
);
ok(!LEGAL_TITULAR.email, 'no se publica un correo personal');
ok(/^https:\/\//.test(LEGAL_TITULAR.repo), 'el proyecto publica su repositorio');
ok(LEGAL_UPDATED.length > 5, 'los documentos llevan fecha de actualización');

for (const doc of LEGAL_DOCS) {
  ok(!!doc.title && doc.title.length > 5, `${doc.id}: título`);
  ok(!!doc.summary && doc.summary.length > 10, `${doc.id}: resumen`);
  ok(Array.isArray(doc.blocks) && doc.blocks.length >= 4, `${doc.id}: al menos cuatro bloques`);
  ok(
    doc.blocks.every((b) => ['h', 'p', 'ul', 'note'].includes(b.t)),
    `${doc.id}: tipos de bloque válidos`
  );
  ok(
    doc.blocks.every((b) => (b.t === 'ul' ? Array.isArray(b.items) && b.items.length > 0 : typeof b.text === 'string' && b.text.length > 0)),
    `${doc.id}: bloques con contenido`
  );
  const texto = legalDocToText(doc);
  ok(texto.length > 400, `${doc.id}: el texto tiene entidad (${texto.length} caracteres)`);
  ok(!/undefined|NaN/.test(texto), `${doc.id}: el texto no tiene huecos`);
}

// ---------- contenido obligatorio ----------
const privacidad = getLegalDoc('privacidad');
const textoPriv = legalDocToText(privacidad).toLowerCase();
ok(textoPriv.includes('no recoge') || textoPriv.includes('ninguno'), 'la privacidad dice que no se recogen datos');
ok(!/@[a-z0-9.-]+\.[a-z]{2,}/i.test(textoPriv), 'la privacidad no expone ningún correo');
ok(textoPriv.includes('rgpd'), 'la privacidad menciona el RGPD');

const terminos = legalDocToText(getLegalDoc('terminos')).toLowerCase();
const terminosSinEnlaces = terminos.replace(/https?:\/\/\S+/g, '');
ok(!/césar|caesar|kaesar|harriers|linces|sailors|federación andaluza/i.test(terminosSinEnlaces), 'los términos no citan personas ni clubes');
ok(terminos.includes('sin limitación territorial'), 'la licencia no restringe por territorio ni federación');
ok(terminos.includes('software libre') || terminos.includes('código abierto'), 'los términos recogen el software libre');

ok(!/gratuit|gratis/i.test(terminos), 'los términos no afirman que la app sea gratis');
ok(terminos.includes('precio') && terminos.includes('canal de distribución'), 'los términos explican dónde se consulta el precio');

const aviso = legalDocToText(getLegalDoc('aviso-legal')).toLowerCase();
ok(aviso.includes('lssi'), 'el aviso legal cita la LSSI');
ok(!/gratuit|gratis/i.test(aviso), 'el aviso legal no habla de gratuidad');

// ---------- páginas publicadas ----------
for (const doc of LEGAL_DOCS) {
  const file = path.join(root, 'docs', `${doc.id}.html`);
  ok(fs.existsSync(file), `página publicada: docs/${doc.id}.html`);
  const html = fs.readFileSync(file, 'utf8');
  ok(html.includes(doc.title), `${doc.id}.html contiene el título`);
  ok(html.includes('<!doctype html>'), `${doc.id}.html es un documento HTML`);
}
ok(fs.existsSync(path.join(root, 'docs', 'legal.html')), 'hay índice legal publicado');
ok(fs.existsSync(path.join(root, 'docs', 'privacidad.html')), 'la política de privacidad tiene URL propia');

// ---------- JSON para el documento de Drive ----------
const jsonFile = path.join(root, 'docs', 'legal.json');
ok(fs.existsSync(jsonFile), 'existe docs/legal.json');
const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
ok(data.docs.length === LEGAL_DOCS.length, 'el JSON trae todos los documentos');
ok(data.titular.app === LEGAL_TITULAR.app, 'el JSON lleva los datos del proyecto');
ok(data.docs.every((d) => d.text && d.text.length > 400), 'cada documento del JSON tiene su texto');


// ---------- versión en inglés ----------
const docsEn = legalDocsFor('en');
ok(docsEn.length === LEGAL_DOCS.length, 'hay los mismos documentos en inglés');
ok(docsEn.map((d) => d.id).join(',') === LEGAL_DOCS.map((d) => d.id).join(','), 'mismos identificadores en inglés');
ok(legalUpdated('en').length > 5 && legalUpdated('en') !== LEGAL_UPDATED, 'fecha inglesa propia');

for (const doc of docsEn) {
  const es = LEGAL_DOCS.find((d) => d.id === doc.id);
  ok(!!doc.title && doc.title.length > 5, `${doc.id} (en): título`);
  ok(!!doc.summary && doc.summary.length > 10, `${doc.id} (en): resumen`);
  ok(doc.blocks.length === es.blocks.length, `${doc.id} (en): mismo número de bloques que en español`);
  ok(
    doc.blocks.every((b, i) => b.t === es.blocks[i].t),
    `${doc.id} (en): mismo orden de bloques`
  );
  const texto = legalDocToText(doc);
  ok(texto.length > 400, `${doc.id} (en): el texto tiene entidad`);
  ok(!/undefined|NaN/.test(texto), `${doc.id} (en): sin huecos`);
  const prosa = texto.replace(/https?:\/\/\S+/g, '').replace(/\b(Play|Google Play)\b/g, '');
  ok(
    !/[ñáíóú¿¡]|\b(la|el|los|las|de|que|para|con|del)\b/i.test(prosa),
    `${doc.id} (en): no quedan restos en español`
  );
}

ok(getLegalDoc('terminos', 'en').title === 'Terms and conditions of use', 'getLegalDoc acepta idioma');
ok(legalDocToText(getLegalDoc('privacidad', 'en')).includes('GDPR'), 'la privacidad inglesa cita el GDPR');

// ---------- páginas publicadas en inglés ----------
const SLUG = { privacidad: 'privacy', terminos: 'terms', 'aviso-legal': 'legal-notice', licencia: 'license', 'datos-play': 'data-safety' };
for (const doc of docsEn) {
  const file = path.join(root, 'docs', 'en', `${SLUG[doc.id]}.html`);
  ok(fs.existsSync(file), `página inglesa publicada: docs/en/${SLUG[doc.id]}.html`);
  const html = fs.readFileSync(file, 'utf8');
  ok(html.includes(doc.title), `${SLUG[doc.id]}.html contiene el título`);
  ok(html.includes('lang="en"'), `${SLUG[doc.id]}.html declara inglés`);
  ok(html.includes(`../${doc.id}.html`), `${SLUG[doc.id]}.html enlaza a su versión española`);
}
ok(fs.existsSync(path.join(root, 'docs', 'en', 'legal.html')), 'hay índice legal en inglés');

const datos = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'legal.json'), 'utf8'));
ok(Array.isArray(datos.docsEn) && datos.docsEn.length === LEGAL_DOCS.length, 'el JSON trae los documentos en inglés');
ok(datos.docsEn.every((d) => d.slug && d.text && d.text.length > 400), 'cada documento inglés del JSON tiene texto y slug');

// ---------- términos del primer arranque ----------
const terminosMod = await import('../src/terms.js');
const esT = terminosMod.termsFor('es');
const enT = terminosMod.termsFor('en');
ok(esT.paragraphs.length === enT.paragraphs.length, 'los términos tienen los mismos párrafos en ambos idiomas');
ok(enT.paragraphs.every((p) => p.length > 40), 'los párrafos ingleses tienen contenido');
ok(/accept/i.test(enT.acceptance), 'la aceptación inglesa es explícita');
ok(/acepto/i.test(esT.acceptance), 'la aceptación española se mantiene');

console.log(`OK: ${n} comprobaciones de los textos legales (tests/legal.mjs).`);
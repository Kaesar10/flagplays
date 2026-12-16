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
const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const root = path.resolve(import.meta.dirname, '..');

// ---------- estructura e identidad del vendedor ----------
ok(LEGAL_DOCS.length === 5, 'hay cinco documentos legales');
ok(
  LEGAL_DOCS.map((d) => d.id).join(',') === 'privacidad,terminos,aviso-legal,licencia,datos-play',
  'los identificadores son los esperados'
);
ok(LEGAL_TITULAR.titular === 'César Enrique Frías Ramos', 'el titular tiene nombre y apellidos');
ok(LEGAL_TITULAR.nif === '79203555L', 'el aviso legal publica el NIF del titular');
ok(/^C\/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor \(Sevilla\), España$/.test(LEGAL_TITULAR.direccion), 'se publica el domicilio completo');
ok(LEGAL_TITULAR.email === 'kaesar10@gmail.com', 'se publica un correo de contacto');
ok(/^https:\/\//.test(LEGAL_TITULAR.repo), 'el proyecto publica su repositorio');
ok(/^https:\/\//.test(LEGAL_TITULAR.web), 'el proyecto publica su web');
ok(LEGAL_UPDATED.length > 5, 'los documentos llevan fecha de actualización');
ok(LEGAL_TITULAR.web === 'https://flagplays.onrender.com', 'la web legal es la tienda publicada');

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
  // La app ya no es gratuita ni se presenta como software libre: se vende una licencia.
  ok(!/\b(gratis|gratuit[oa]s?|software libre|c[oó]digo abierto)\b/i.test(texto), `${doc.id}: no queda lenguaje de gratuidad o software libre`);
}

// ---------- contenido obligatorio: privacidad ----------
const privacidad = getLegalDoc('privacidad');
const textoPriv = sinAcentos(legalDocToText(privacidad));
ok(textoPriv.includes('stripe'), 'la privacidad menciona a Stripe');
ok(textoPriv.includes('render services'), 'la privacidad menciona al proveedor de alojamiento');
ok(textoPriv.includes('rgpd'), 'la privacidad menciona el RGPD');
ok(textoPriv.includes('kaesar10@gmail.com'), 'la privacidad da un correo para ejercer derechos');
ok(textoPriv.includes('nif 79203555l'), 'la privacidad identifica al responsable con su NIF');
ok(textoPriv.includes('no recibimos ni almacenamos'), 'la privacidad aclara que no se guardan datos de tarjeta');
ok(textoPriv.includes('aepd'), 'la privacidad explica cómo reclamar ante la AEPD');
ok(textoPriv.includes('datos de la compra'), 'la privacidad describe los datos de compra');

// ---------- contenido obligatorio: términos y condiciones ----------
const terminos = sinAcentos(legalDocToText(getLegalDoc('terminos')));
ok(terminos.includes('29,00 euros'), 'los términos indican el precio de 29,00 euros');
ok(terminos.includes('stripe'), 'los términos explican que se paga por Stripe');
ok(terminos.includes('desistimiento'), 'los términos regulan el derecho de desistimiento');
ok(terminos.includes('14 dias'), 'los términos citan los 14 días naturales');
ok(terminos.includes('103.m'), 'los términos citan el artículo 103.m TRLGDCU');
ok(terminos.includes('suministro inmediato'), 'los términos recogen la solicitud de suministro inmediato');
ok(terminos.includes('falta de conformidad'), 'los términos mantienen la garantía por falta de conformidad');
ok(terminos.includes('cesar enrique frias ramos'), 'los términos identifican al titular');
ok(terminos.includes('79203555l'), 'los términos incluyen el NIF');
ok(terminos.includes('kaesar10@gmail.com'), 'los términos incluyen el correo de contacto');
ok(!terminos.includes('canal de distribucion'), 'ya no se remite a un canal de distribución genérico');
ok(!terminos.includes('se distribuye como software libre'), 'los términos ya no afirman que sea software libre');

// ---------- aviso legal ----------
const aviso = sinAcentos(legalDocToText(getLegalDoc('aviso-legal')));
ok(aviso.includes('lssi'), 'el aviso legal cita la LSSI');
ok(aviso.includes('nif 79203555l'), 'el aviso legal identifica al titular con su NIF');
ok(aviso.includes('c/ picador jose morales chocolate 25'), 'el aviso legal incluye el domicilio');
ok(aviso.includes('kaesar10@gmail.com'), 'el aviso legal da el correo de contacto');
ok(aviso.includes('29,00 euros'), 'el aviso legal indica el precio');

// ---------- licencia ----------
const licencia = sinAcentos(legalDocToText(getLegalDoc('licencia')));
ok(licencia.includes('licencia'), 'la licencia define el alcance');
ok(licencia.includes('codigo fuente'), 'la licencia habla del código fuente sin llamarlo software libre');
ok(!licencia.includes('software libre'), 'la licencia ya no afirma que sea software libre');

// ---------- páginas publicadas ----------
for (const doc of LEGAL_DOCS) {
  const file = path.join(root, 'docs', `${doc.id}.html`);
  ok(fs.existsSync(file), `página publicada: docs/${doc.id}.html`);
  const html = fs.readFileSync(file, 'utf8');
  ok(html.includes(doc.title), `${doc.id}.html contiene el título`);
  ok(html.includes('<!doctype html>'), `${doc.id}.html es un documento HTML`);
  if (!['datos-play', 'licencia'].includes(doc.id)) {
    ok(html.includes(LEGAL_TITULAR.email), `${doc.id}.html incluye el contacto del titular`);
    ok(html.includes(LEGAL_TITULAR.titular), `${doc.id}.html incluye el nombre del titular`);
  }
}
ok(fs.existsSync(path.join(root, 'docs', 'legal.html')), 'hay índice legal publicado');
ok(fs.existsSync(path.join(root, 'docs', 'privacidad.html')), 'la política de privacidad tiene URL propia');
ok(fs.readFileSync(path.join(root, 'docs', 'terminos.html'), 'utf8').includes('Stripe'), 'la página de términos publicada menciona Stripe');

// ---------- JSON para el documento de Drive ----------
const jsonFile = path.join(root, 'docs', 'legal.json');
ok(fs.existsSync(jsonFile), 'existe docs/legal.json');
const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
ok(data.docs.length === LEGAL_DOCS.length, 'el JSON trae todos los documentos');
ok(data.titular.app === LEGAL_TITULAR.app, 'el JSON lleva los datos del proyecto');
ok(data.titular.email === LEGAL_TITULAR.email && data.titular.nif === LEGAL_TITULAR.nif, 'el JSON lleva los datos del titular');
ok(data.docs.every((d) => d.text && d.text.length > 400), 'cada documento del JSON tiene su texto');

// ---------- versión en inglés ----------
const docsEn = legalDocsFor('en');
ok(docsEn.length === LEGAL_DOCS.length, 'hay los mismos documentos en inglés');
ok(docsEn.map((d) => d.id).join(',') === LEGAL_DOCS.map((d) => d.id).join(','), 'mismos identificadores en inglés');
ok(legalUpdated('en').length > 5 && legalUpdated('en') !== LEGAL_UPDATED, 'fecha inglesa propia');

const identidadEn = [
  'César Enrique Frías Ramos',
  'C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Seville), Spain',
  'kaesar10@gmail.com',
  'Actualizado:',
];
for (const doc of docsEn) {
  const es = LEGAL_DOCS.find((d) => d.id === doc.id);
  ok(!!doc.title && doc.title.length > 5, `${doc.id} (en): título`);
  ok(!!doc.summary && doc.summary.length > 10, `${doc.id} (en): resumen`);
  ok(doc.blocks.length === es.blocks.length, `${doc.id} (en): mismo número de bloques que en español`);
  ok(
    doc.blocks.every((b, i) => b.t === es.blocks[i].t),
    `${doc.id} (en): mismo orden de bloques`
  );
  ok(
    doc.blocks.every((b, i) => (b.t === 'ul' ? b.items.length === es.blocks[i].items.length : true)),
    `${doc.id} (en): mismo número de elementos en las listas`
  );
  const texto = legalDocToText(doc);
  ok(texto.length > 400, `${doc.id} (en): el texto tiene entidad`);
  ok(!/undefined|NaN/.test(texto), `${doc.id} (en): sin huecos`);
  if (!['datos-play', 'licencia'].includes(doc.id)) {
    ok(texto.includes('César Enrique Frías Ramos'), `${doc.id} (en): incluye el nombre del titular`);
    ok(texto.includes('kaesar10@gmail.com'), `${doc.id} (en): incluye el correo de contacto`);
  }
  let prosa = texto.replace(/https?:\/\/\S+/g, '');
  for (const s of identidadEn) prosa = prosa.split(s).join('');
  prosa = prosa.replace(/\b(Play|Google Play)\b/g, '');
  ok(
    !/[ñáíóú¿¡]|\b(la|el|los|las|de|que|para|con|del)\b/i.test(prosa),
    `${doc.id} (en): no quedan restos en español`
  );
  ok(!/\b(free of charge|freeware|open.source)\b/i.test(texto), `${doc.id} (en): sin lenguaje de gratuidad o software libre`);
}
ok(getLegalDoc('terminos', 'en').title === 'Terms and conditions of use', 'getLegalDoc acepta idioma');
ok(sinAcentos(legalDocToText(getLegalDoc('privacidad', 'en'))).includes('gdpr'), 'la privacidad inglesa cita el GDPR');
ok(legalDocToText(getLegalDoc('terminos', 'en')).includes('EUR 29.00'), 'los términos ingleses indican el precio');
ok(/withdrawal/i.test(legalDocToText(getLegalDoc('terminos', 'en'))), 'los términos ingleses regulan el desistimiento');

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
ok(terminosMod.TERMS_VERSION >= 4, 'la versión de términos sube para volver a pedir aceptación');
ok(esT.paragraphs.length === enT.paragraphs.length, 'los términos tienen los mismos párrafos en ambos idiomas');
ok(enT.paragraphs.every((p) => p.length > 40), 'los párrafos ingleses tienen contenido');
ok(/accept/i.test(enT.acceptance), 'la aceptación inglesa es explícita');
ok(/acepto/i.test(esT.acceptance), 'la aceptación española se mantiene');
ok(esT.paragraphs.some((p) => p.includes('29,00 euros')), 'los términos de la app indican el precio');
ok(enT.paragraphs.some((p) => p.includes('EUR 29.00')), 'los términos ingleses de la app indican el precio');
ok(esT.paragraphs.some((p) => p.includes('desistimiento')), 'los términos de la app regulan el desistimiento');
ok(esT.paragraphs.some((p) => p.includes('NIF 79203555L')), 'los términos de la app identifican al titular');
ok(esT.paragraphs.every((p) => !/software libre|código abierto/i.test(p)), 'los términos de la app ya no dicen software libre');

console.log(`OK: ${n} comprobaciones de los textos legales (tests/legal.mjs).`);

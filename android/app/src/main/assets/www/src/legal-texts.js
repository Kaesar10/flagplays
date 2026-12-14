// Textos legales de FlagPlays. Única fuente de verdad: de aquí se generan la
// sección «Información legal» de la app y las páginas web (docs/).
// Ejecuta `node tools/build-legal-docs.mjs` tras editar algo.
//
// Estructura de cada documento:
//   { id, title, summary, updated, blocks: [{ t: 'h'|'p'|'ul'|'note', text | items }] }

import { LEGAL_DOCS_EN, LEGAL_UPDATED_EN } from './legal-texts-en.js';

export const LEGAL_UPDATED = '10 de diciembre de 2026';

/**
 * Datos públicos del proyecto. No se indica ningún dato personal: FlagPlays se
 * distribuye como aplicación y software libre, sin actividad
 * comercial ni prestación de servicios remunerados.
 */
export const LEGAL_TITULAR = {
  app: 'FlagPlays',
  web: 'https://kaesar10.github.io/flagplays/',
  repo: 'https://github.com/Kaesar10/flagplays',
  support: 'el canal de soporte de la ficha oficial de FlagPlays en Google Play',
};

export const LEGAL_DOCS = [
  {
    id: 'privacidad',
    title: 'Política de privacidad',
    summary: 'Qué datos trata FlagPlays. En resumen: ninguno sale de tu dispositivo.',
    updated: LEGAL_UPDATED,
    blocks: [
      {
        t: 'note',
        text: 'Resumen: FlagPlays no recopila, no transmite y no comparte datos personales. Toda la información que creas se guarda únicamente en tu dispositivo.',
      },
      { t: 'h', text: '1. Responsable del tratamiento' },
      {
        t: 'p',
        text: 'FlagPlays es una aplicación de código abierto para el diseño de jugadas de flag football. No se crean cuentas de usuario y la aplicación no trata datos de pago: la adquisición, si procede, se tramita íntegramente en la plataforma de distribución correspondiente. Para cualquier consulta sobre privacidad puedes utilizar ' +
          LEGAL_TITULAR.support + '.',
      },
      { t: 'h', text: '2. Datos que se recogen' },
      {
        t: 'p',
        text: 'Ninguno. La aplicación no recoge datos personales, no crea cuentas y no exige registro. En particular:',
      },
      {
        t: 'ul',
        items: [
          'No hay analítica, publicidad ni identificadores de seguimiento.',
          'No se envía información a servidores propios ni de terceros: la aplicación funciona sin conexión.',
          'No se accede a contactos, cámara, micrófono, ubicación ni archivos ajenos a los que el usuario elige expresamente.',
        ],
      },
      { t: 'h', text: '3. Dónde se guardan los datos' },
      {
        t: 'p',
        text: 'Jugadas, formaciones, rutas, árboles de rutas, carpetas y preferencias se guardan solo en el almacenamiento local de tu dispositivo. No existe copia en la nube ni sincronización con servidores.',
      },
      {
        t: 'p',
        text: 'Si desinstalas la aplicación o borras sus datos, esa información se elimina y no puede recuperarse, salvo que previamente hayas exportado una copia (PDF, PNG o la libreta en JSON).',
      },
      { t: 'h', text: '4. Permisos' },
      {
        t: 'ul',
        items: [
          'Almacenamiento (solo en versiones antiguas de Android): para guardar los archivos que exportas.',
          'Selección de imágenes y vídeos: solo cuando pides importar o calcar una jugada desde una foto; el archivo se procesa en el dispositivo.',
          'Vibración: aviso táctil opcional al guardar.',
        ],
      },
      {
        t: 'p',
        text: 'La aplicación no solicita acceso a Internet en la versión de Android y, en la versión de escritorio, el tráfico de red está bloqueado por diseño.',
      },
      { t: 'h', text: '5. Exportaciones y uso compartido' },
      {
        t: 'p',
        text: 'Las exportaciones (PDF, PNG, JSON, enlaces o impresión) se generan en el propio dispositivo. Solo salen de él si tú decides compartirlas o guardarlas en otro servicio. En ese momento se aplican las condiciones de privacidad de ese servicio, ajenas a FlagPlays.',
      },
      { t: 'h', text: '6. Menores' },
      {
        t: 'p',
        text: 'La aplicación puede usarse en el ámbito deportivo y educativo con menores bajo la supervisión de sus entrenadores o responsables. Al no recogerse dato alguno, no se trata información personal de menores.',
      },
      { t: 'h', text: '7. Derechos' },
      {
        t: 'p',
        text: 'Al no tratarse datos personales en servidores, los derechos de acceso, rectificación, supresión y portabilidad se ejercen directamente sobre el dispositivo: puedes consultar, exportar o eliminar toda la información desde la propia aplicación y desde los ajustes del sistema.',
      },
      {
        t: 'p',
        text: 'Esta política se ha redactado conforme al Reglamento (UE) 2016/679 (RGPD) y a la Ley Orgánica 3/2018 (LOPDGDD). Si en el futuro se incorporara cualquier tratamiento de datos, se informaría previamente y se atenderían los derechos reconocidos en dichas normas.',
      },
      { t: 'h', text: '8. Cambios' },
      {
        t: 'p',
        text: 'Si la aplicación incorporara en el futuro alguna función que trate datos, esta política se actualizaría antes de su puesta en marcha y se pediría el consentimiento que corresponda.',
      },
    ],
  },
  {
    id: 'terminos',
    title: 'Términos y condiciones de uso',
    summary: 'Condiciones generales de uso de la aplicación y licencia de uso.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Objeto y aceptación' },
      {
        t: 'p',
        text: 'Estos términos regulan el uso de FlagPlays, aplicación para diseñar, guardar y exportar jugadas de flag football. La instalación, el acceso o el uso de la aplicación implican la aceptación de estas condiciones en la versión vigente. Si no las aceptas, no uses la aplicación.',
      },
      { t: 'h', text: '2. Licencia de uso' },
      {
        t: 'p',
        text: 'Se concede una licencia de uso, personal, no exclusiva e intransferible para utilizar FlagPlays con fines deportivos, formativos o de entrenamiento, en cualquier equipo, club, escuela o usuario particular, sin limitación territorial.',
      },
      {
        t: 'p',
        text: 'La aplicación se distribuye también como software libre. El código fuente está disponible en ' +
          LEGAL_TITULAR.repo +
          ' y puede consultarse, modificarse y reutilizarse conforme a la licencia publicada en ese repositorio.',
      },
      { t: 'h', text: '3. Condiciones de uso' },
      {
        t: 'ul',
        items: [
          'Usar la aplicación de forma lícita y conforme a estas condiciones.',
          'No utilizarla para actividades ilícitas ni para dañar a terceros.',
          'No presentar la aplicación como un producto propio ni redistribuirla con fines comerciales.',
          'No retirar los avisos de autoría, licencia o marca del proyecto.',
        ],
      },
      { t: 'h', text: '4. Adquisición y precio' },
      {
        t: 'p',
        text: 'La aplicación se distribuye a través de sus canales oficiales. El precio, la forma de pago y las condiciones de compra, si procede, son las que se muestren en el canal de distribución correspondiente en el momento de la adquisición. La compra se tramita íntegramente en esa plataforma y se rige por sus propias condiciones.',
      },
      { t: 'h', text: '5. Versión en desarrollo' },
      {
        t: 'p',
        text: 'La aplicación se encuentra en fase de desarrollo activo. Puede contener errores, cambiar funciones o incorporar mejoras sin previo aviso. No se garantiza que todas las funciones estén disponibles de forma permanente ni que el formato de los archivos exportados se mantenga invariable.',
      },
      { t: 'h', text: '6. Contenido creado por el usuario' },
      {
        t: 'p',
        text: 'Las jugadas, formaciones, rutas, notas y cualquier otro contenido que crees son tuyos. No se reclama ningún derecho sobre ellos y permanecen únicamente en tu dispositivo. Eres responsable de su uso y de las copias de seguridad que decidas guardar.',
      },
      { t: 'h', text: '7. Propiedad intelectual' },
      {
        t: 'p',
        text: 'El nombre de la aplicación, su diseño, sus textos, sus iconos y el código fuente de este proyecto pertenecen al proyecto FlagPlays. Las marcas y contenidos de terceros citados (por ejemplo, denominaciones de sistemas de juego o de organizaciones deportivas) pertenecen a sus respectivos titulares. Esta aplicación no está afiliada, patrocinada ni respaldada por ninguna de esas organizaciones.',
      },
      { t: 'h', text: '8. Garantías y responsabilidad' },
      {
        t: 'p',
        text: 'La aplicación se ofrece «tal cual» y «según disponibilidad», sin garantía de funcionamiento ininterrumpido ni de ausencia de errores. En la medida permitida por la ley, no se responde de daños indirectos, pérdida de datos derivada de un borrado o de un fallo del dispositivo, ni de las decisiones deportivas tomadas a partir de las jugadas diseñadas con la aplicación.',
      },
      {
        t: 'p',
        text: 'El usuario es responsable de mantener copias de seguridad de su libreta mediante las exportaciones disponibles.',
      },
      { t: 'h', text: '9. Actualizaciones y modificaciones' },
      {
        t: 'p',
        text: 'Estos términos pueden actualizarse para reflejar cambios en la aplicación o en la normativa aplicable. La versión vigente será siempre la que muestre la aplicación y, si la modificación es sustancial, se volverá a solicitar su aceptación.',
      },
      { t: 'h', text: '10. Legislación aplicable y resolución de conflictos' },
      {
        t: 'p',
        text: 'Estas condiciones se rigen por la legislación española. Cualquier controversia derivada del uso de la aplicación se someterá a los juzgados y tribunales competentes conforme a la normativa aplicable, respetando en todo caso los derechos que la ley reconoce al consumidor.',
      },
      { t: 'h', text: '11. Aceptación' },
      {
        t: 'p',
        text: 'Para utilizar FlagPlays debes leer y aceptar estos términos y la política de privacidad.',
      },
    ],
  },
  {
    id: 'aviso-legal',
    title: 'Aviso legal',
    summary: 'Titularidad, condiciones de acceso y propiedad intelectual.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Identificación' },
      {
        t: 'p',
        text: 'FlagPlays es un proyecto de software y de código abierto destinado al diseño de jugadas de flag football. La aplicación se distribuye a través de sus canales oficiales y no incluye publicidad.',
      },
      { t: 'h', text: '2. Objeto' },
      {
        t: 'p',
        text: 'La aplicación permite dibujar, guardar, imprimir y compartir jugadas de flag football, así como gestionar un catálogo de jugadas y muñequeras de consulta. Su finalidad es exclusivamente deportiva, formativa y de entrenamiento.',
      },
      { t: 'h', text: '3. Condiciones de acceso y uso' },
      {
        t: 'p',
        text: 'En cumplimiento de la Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se informa de que la aplicación se distribuye a través de plataformas de terceros y de este sitio. Las condiciones y el precio de adquisición, si procede, son las que se muestren en el canal de distribución correspondiente.',
      },
      {
        t: 'p',
        text: 'El acceso a la aplicación es no requiere registro. El usuario se compromete a hacer un uso diligente y lícito de la aplicación y de los materiales que genere con ella, conforme a los términos y condiciones de uso.',
      },
      { t: 'h', text: '4. Propiedad intelectual e industrial' },
      {
        t: 'p',
        text: 'El diseño de la aplicación, su código fuente, los textos, los iconos y el resto de elementos propios están protegidos por la normativa de propiedad intelectual e industrial. Se permite su consulta y reutilización conforme a la licencia del repositorio del proyecto.',
      },
      {
        t: 'p',
        text: 'Queda prohibida la reproducción, distribución o transformación de los elementos del proyecto para su explotación comercial sin autorización expresa.',
      },
      { t: 'h', text: '5. Exclusión de responsabilidad' },
      {
        t: 'p',
        text: 'No se garantiza la disponibilidad ininterrumpida de la aplicación ni la ausencia de errores. Tampoco se garantiza la exactitud de las jugadas que el usuario cree ni su idoneidad para una competición concreta. El uso de la aplicación no sustituye el criterio técnico del entrenador.',
      },
      { t: 'h', text: '6. Enlaces' },
      {
        t: 'p',
        text: 'La aplicación no incluye enlaces que recojan datos personales. Cualquier enlace externo que aparezca se ofrece a título informativo y no implica relación con el sitio enlazado.',
      },
      { t: 'h', text: '7. Legislación aplicable y jurisdicción' },
      {
        t: 'p',
        text: 'Estas condiciones se rigen por la legislación española. Para cualquier controversia serán competentes los juzgados y tribunales que correspondan conforme a la normativa aplicable.',
      },
    ],
  },
  {
    id: 'licencia',
    title: 'Licencia de uso y créditos',
    summary: 'Qué puedes hacer con la aplicación, qué no, y de dónde salen sus contenidos.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Licencia de uso' },
      {
        t: 'p',
        text: 'Se concede una licencia de uso, personal, no exclusiva e intransferible para usar FlagPlays con fines deportivos, formativos o de entrenamiento. La licencia no comprende la explotación comercial de la aplicación por parte del usuario.',
      },
      { t: 'h', text: '2. Código abierto' },
      {
        t: 'p',
        text: 'El código fuente está publicado en ' +
          LEGAL_TITULAR.repo +
          '. Puede consultarse, modificarse y reutilizarse conforme a la licencia que figure en ese repositorio, conservando los avisos de autoría y licencia.',
      },
      { t: 'h', text: '3. Qué no está permitido' },
      {
        t: 'ul',
        items: [
          'Redistribuir la aplicación o comercializarla fuera de los canales oficiales.',
          'Retirar los avisos de autoría o de licencia.',
          'Presentar el proyecto como un producto propio.',
        ],
      },
      { t: 'h', text: '4. Créditos y contenidos de terceros' },
      {
        t: 'ul',
        items: [
          'Las métricas tipográficas usadas al generar los PDF provienen de las métricas AFM públicas de Adobe.',
          'Los iconos y gráficos son propios, generados para la aplicación.',
          'Las denominaciones de sistemas de juego y de organizaciones deportivas que puedan citarse pertenecen a sus titulares y se usan con finalidad descriptiva.',
        ],
      },
      { t: 'h', text: '5. Soporte' },
      {
        t: 'p',
        text: 'Las dudas, incidencias y sugerencias se atienden a través de ' + LEGAL_TITULAR.support + '.',
      },
    ],
  },
  {
    id: 'datos-play',
    title: 'Seguridad de los datos (Google Play)',
    summary: 'Declaración de datos que se corresponde con lo que se publica en la ficha de Play.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: 'Resumen para la ficha de Play' },
      {
        t: 'ul',
        items: [
          'No se recogen datos personales.',
          'No se comparten datos con terceros.',
          'Todos los datos se guardan en el dispositivo.',
          'No se solicita acceso a Internet en Android.',
        ],
      },
      { t: 'h', text: 'Datos a los que accede' },
      {
        t: 'p',
        text: 'Solo se accede a los archivos que el usuario elige expresamente (imágenes para calcar una jugada) y se procesan en el dispositivo. No se envía nada fuera de él.',
      },
      { t: 'h', text: 'Seguridad' },
      {
        t: 'p',
        text: 'La información se guarda en el almacenamiento local de la aplicación. Al desinstalarla o borrar sus datos, se elimina definitivamente del dispositivo.',
      },
      { t: 'h', text: 'Eliminación de datos' },
      {
        t: 'p',
        text: 'El usuario puede eliminar cualquier jugada desde la propia aplicación y todos los datos desinstalando la aplicación o borrando su almacenamiento desde los ajustes del sistema.',
      },
    ],
  },
];

export const LEGAL_LANGS = ['es', 'en'];

/** Fecha de actualización en el idioma pedido. */
export function legalUpdated(lang = 'es') {
  return lang === 'en' ? LEGAL_UPDATED_EN : LEGAL_UPDATED;
}

/** Documentos legales en el idioma pedido (español por defecto). */
export function legalDocsFor(lang = 'es') {
  return lang === 'en' ? LEGAL_DOCS_EN : LEGAL_DOCS;
}

/** Un documento por identificador, en el idioma pedido. */
export function getLegalDoc(id, lang = 'es') {
  return legalDocsFor(lang).find((doc) => doc.id === id) || null;
}

/** Texto plano de un documento (para compartir, imprimir o generar la web). */
export function legalDocToText(doc) {
  if (!doc) return '';
  const partes = [doc.title];
  if (doc.updated) partes.push(`Actualizado: ${doc.updated}`);
  if (doc.summary) partes.push(doc.summary);
  for (const block of doc.blocks || []) {
    if (block.t === 'ul') {
      partes.push((block.items || []).map((item) => `- ${item}`).join('\n'));
    } else if (block.t === 'h') {
      partes.push(`\n${block.text}`);
    } else {
      partes.push(block.text);
    }
  }
  return partes.join('\n\n');
}

// Textos legales de FlagPlays. Única fuente de verdad: de aquí se generan la
// sección «Información legal» de la app y las páginas web (docs/).
// Ejecuta `node tools/build-legal-docs.mjs` tras editar algo.
//
// Estructura de cada documento:
//   { id, title, summary, updated, blocks: [{ t: 'h'|'p'|'ul'|'note', text | items }] }
//
// La versión inglesa (legal-texts-en.js) debe tener exactamente los mismos
// documentos, en el mismo orden y con los mismos tipos de bloque.

import { LEGAL_DOCS_EN, LEGAL_UPDATED_EN } from './legal-texts-en.js';

export const LEGAL_UPDATED = '22 de diciembre de 2026';

/** Datos públicos del titular que aparecen en el aviso legal y en la política de privacidad. */
export const LEGAL_TITULAR = {
  app: 'FlagPlays',
  titular: 'César Enrique Frías Ramos',
  nif: '79203555L',
  direccion: 'C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Sevilla), España',
  email: 'kaesar10@gmail.com',
  web: 'https://flagplays.onrender.com',
  repo: 'https://github.com/Kaesar10/flagplays',
  support: 'kaesar10@gmail.com',
};

const T = LEGAL_TITULAR;

export const LEGAL_DOCS = [
  {
    id: 'privacidad',
    title: 'Política de privacidad',
    summary: 'Qué datos trata FlagPlays al usar la app y al comprar la licencia en la web.',
    updated: LEGAL_UPDATED,
    blocks: [
      {
        t: 'note',
        text: 'Resumen: la aplicación funciona en tu dispositivo y no envía tus jugadas. En la web de venta tratamos, junto con Stripe y nuestro proveedor de alojamiento, los datos necesarios para cobrar y darte acceso a las descargas.',
      },
      { t: 'h', text: '1. Responsable del tratamiento' },
      {
        t: 'p',
        text:
          'El responsable del tratamiento es ' + T.titular + ', con NIF ' + T.nif + ' y domicilio en ' + T.direccion +
          '. Para cualquier cuestión sobre privacidad puedes escribir a ' + T.email + '.',
      },
      { t: 'h', text: '2. La aplicación: tus jugadas se quedan en tu dispositivo' },
      {
        t: 'p',
        text: 'La aplicación no crea cuentas ni requiere registro. Las jugadas, formaciones, rutas, árboles, carpetas y preferencias se guardan solo en tu dispositivo. La aplicación no incorpora analítica, publicidad ni identificadores de seguimiento, y no se envía tu contenido a servidores nuestros ni de terceros. La versión de Android no solicita acceso a Internet y la de escritorio bloquea el tráfico de red por diseño.',
      },
      { t: 'h', text: '3. La web de venta: qué datos tratamos' },
      {
        t: 'p',
        text: 'Cuando compras una licencia en ' + T.web + ' tratamos la dirección de correo electrónico asociada al pago, el identificador de la sesión de Stripe, el importe, la moneda, el estado y la fecha del pago, y los datos técnicos necesarios para servir la web (como la dirección IP o los datos de la petición en los registros del servidor). Podemos usar ese correo para enviarte la confirmación de compra y el enlace a las descargas, y para poder recuperar tu acceso si lo pierdes. No recibimos ni almacenamos el número completo de tu tarjeta ni tus credenciales bancarias: esos datos se introducen en Stripe. Si aceptas el suministro inmediato, dejamos constancia de esa aceptación y de su fecha en la sesión de pago.',
      },
      { t: 'h', text: '4. Para qué y con qué base jurídica' },
      {
        t: 'ul',
        items: [
          'Gestionar la compra, verificar el pago y darte acceso a las descargas: ejecución del contrato (art. 6.1.b RGPD).',
          'Enviar la confirmación de compra y el enlace de descarga, y permitir la recuperación del acceso: ejecución del contrato (art. 6.1.b RGPD).',
          'Atender incidencias, devoluciones y solicitudes de derechos: ejecución del contrato y cumplimiento de obligaciones legales (art. 6.1.b y 6.1.c RGPD).',
          'Conservar facturas y registros de la transacción: obligaciones legales contables y fiscales (art. 6.1.c RGPD).',
          'Mantener la seguridad de la web y prevenir el fraude: interés legítimo (art. 6.1.f RGPD).',
          'Medir el uso de la web con Google Analytics 4: consentimiento (art. 6.1.a RGPD), que puedes retirar en cualquier momento desde «Preferencias de cookies».',
          'No hacemos marketing ni elaboramos perfiles con tus datos.',
        ],
      },
      { t: 'h', text: '5. Proveedores y destinatarios' },
      {
        t: 'p',
        text: 'Usamos Stripe Payments Europe, Ltd. para procesar el pago y Render Services, Inc. como proveedor de alojamiento. Ambos tratan los datos por cuenta nuestra como encargados, salvo los tratamientos que realicen por obligaciones propias. Para el correo de compra podemos usar Brevo (Sendinblue GmbH, Alemania) o Resend (Plus Five Five, Inc., Estados Unidos) como encargados del envío. Si aceptas la analítica, Google Ireland Limited trata los datos de uso de la web como encargado. También podemos comunicar datos a administraciones públicas, juzgados o fuerzas de seguridad cuando exista una obligación legal. Alguno de estos proveedores puede tratar datos fuera del Espacio Económico Europeo con garantías como las cláusulas contractuales tipo de la Comisión Europea o un marco de protección equivalente.',
      },
      { t: 'h', text: '6. Cuánto tiempo los conservamos' },
      {
        t: 'p',
        text: 'Los datos de la compra se conservan mientras dure la relación y, después, durante los plazos legales de prescripción y las obligaciones contables y fiscales (con carácter general, seis años). Los registros técnicos del servidor se conservan solo durante el tiempo necesario para la seguridad y el mantenimiento, según el proveedor de alojamiento. Cuando dejan de ser necesarios se suprimen o anonimizan.',
      },
      { t: 'h', text: '7. Tus derechos' },
      {
        t: 'p',
        text: 'Puedes ejercer los derechos de acceso, rectificación, supresión, limitación del tratamiento, portabilidad y oposición escribiendo a ' + T.email + ' desde la dirección con la que compraste e indicando tu solicitud. Si consideras que no hemos atendido correctamente tu solicitud, puedes presentar una reclamación ante la Agencia Española de Protección de Datos (www.aepd.es).',
      },
      { t: 'h', text: '8. Menores y cambios' },
      {
        t: 'p',
        text: 'La contratación en la web está dirigida a personas mayores de 18 años. La aplicación puede usarse en entornos deportivos y educativos con menores bajo la supervisión de sus entrenadores o responsables. Si cambiamos la forma de tratar los datos, actualizaremos esta política antes de aplicar el cambio y, cuando corresponda, pediremos el consentimiento.',
      },
      { t: 'h', text: '9. Cookies' },
      {
        t: 'p',
        text: 'La web usa almacenamiento técnico propio para recordar tus preferencias de privacidad e interfaz, que no sirve para identificarte. Si aceptas el aviso de cookies, cargamos Google Analytics 4 para medir visitas y el uso de botones; si lo rechazas, no se carga ninguna herramienta de analítica. Puedes cambiar tu elección en cualquier momento desde «Preferencias de cookies» en el pie de la web. El proceso de pago se completa en el dominio de Stripe, que puede utilizar cookies técnicas o antifraude propias conforme a su política de privacidad. La aplicación que se instala no usa cookies ni analítica.',
      },
    ],
  },
  {
    id: 'terminos',
    title: 'Términos y condiciones de uso',
    summary: 'Condiciones de uso, compra de la licencia, pago, entrega inmediata y garantías.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Objeto y aceptación' },
      {
        t: 'p',
        text: 'Estos términos regulan el uso de FlagPlays, aplicación para diseñar, guardar y exportar jugadas de flag football, y la compra de su licencia en la web ' + T.web + '. Al usar la aplicación o completar una compra aceptas estos términos en su versión vigente. Si no estás de acuerdo, no uses la aplicación ni realices la compra.',
      },
      { t: 'h', text: '2. Titular y contacto' },
      {
        t: 'p',
        text: 'El titular de FlagPlays es ' + T.titular + ', NIF ' + T.nif + ', con domicilio en ' + T.direccion + '. Correo de contacto y soporte: ' + T.email + '.',
      },
      { t: 'h', text: '3. Licencia de uso' },
      {
        t: 'p',
        text: 'La compra otorga una licencia personal, no exclusiva e intransferible para usar FlagPlays con fines deportivos, formativos o de entrenamiento, en cualquier equipo, club, escuela o usuario particular, sin limitación territorial. Puedes instalar y usar la aplicación en los dispositivos de la misma persona o equipo. La licencia no comprende la reventa, redistribución, cesión a terceros fuera de tu equipo ni explotación comercial de la aplicación.',
      },
      {
        t: 'p',
        text: 'El código fuente se publica en ' + T.repo + ' a efectos de transparencia. Salvo que el repositorio incluya una licencia expresa que indique otra cosa, esa publicación no concede derechos de uso, modificación ni redistribución distintos de los necesarios para usar la aplicación conforme a estos términos.',
      },
      { t: 'h', text: '4. Compra, precio y pago' },
      {
        t: 'ul',
        items: [
          'La licencia de FlagPlays cuesta 29,00 euros, en un único pago y sin suscripción. El importe total y los impuestos aplicables, si los hubiera, se muestran antes de confirmar el pago.',
          'El pago se tramita en la pasarela Stripe. Al confirmar, aceptas también las condiciones que Stripe muestra en el proceso de pago.',
          'La compra queda formalizada cuando Stripe confirma el pago. Después te llevamos a la página desde la que puedes descargar las versiones para Windows y Android y la carpeta portable. También podemos enviar el enlace de descargas al correo con el que pagaste y puedes recuperarlo desde la web indicando ese correo.',
          'La licencia no se renueva automáticamente ni genera cargos periódicos.',
        ],
      },
      { t: 'h', text: '5. Entrega inmediata y derecho de desistimiento' },
      {
        t: 'p',
        text: 'FlagPlays es contenido digital y se suministra de forma inmediata mediante descarga. Antes de pagar tienes que marcar expresamente una casilla separada en la que solicitas el suministro inmediato y reconoces que, una vez iniciada la descarga, pierdes tu derecho de desistimiento de 14 días naturales (artículo 103.m del Real Decreto Legislativo 1/2007, de 16 de noviembre, por el que se aprueba el texto refundido de la Ley General para la Defensa de los Consumidores y Usuarios, TRLGDCU). Sin ese consentimiento no se completa la compra.',
      },
      {
        t: 'p',
        text: 'Si todavía no has iniciado la descarga y quieres desistir, escríbenos a ' + T.email + ' indicando el correo con el que compraste y la fecha. La renuncia al desistimiento después de iniciar la descarga no afecta a tus derechos por falta de conformidad ni a los derechos que la ley te reconozca de forma imperativa.',
      },
      { t: 'h', text: '6. Garantías, falta de conformidad y responsabilidad' },
      {
        t: 'p',
        text: 'La aplicación se ofrece con la garantía legal de conformidad que corresponda a los consumidores. Si el producto no se ajusta a lo pactado, puedes solicitar su puesta en conformidad, una reducción del precio o la resolución del contrato conforme a la normativa. En lo no cubierto por normas imperativas, la aplicación se ofrece «tal cual» y no respondemos de daños indirectos, de la pérdida de datos derivada de un borrado o de un fallo del dispositivo, ni de las decisiones deportivas tomadas a partir de las jugadas diseñadas con la aplicación.',
      },
      {
        t: 'p',
        text: 'El usuario es responsable de mantener copias de seguridad de su libreta mediante las exportaciones disponibles.',
      },
      { t: 'h', text: '7. Contenido creado por el usuario' },
      {
        t: 'p',
        text: 'Las jugadas, formaciones, rutas, notas y cualquier otro contenido que crees son tuyos. No se reclama ningún derecho sobre ellos y permanecen únicamente en tu dispositivo. Eres responsable de su uso y de las copias de seguridad que decidas guardar.',
      },
      { t: 'h', text: '8. Propiedad intelectual' },
      {
        t: 'p',
        text: 'El nombre FlagPlays, su diseño, sus textos, sus iconos, su código fuente y el resto de elementos propios pertenecen a su titular o se usan con autorización. Las marcas y contenidos de terceros citados pertenecen a sus respectivos titulares; esta aplicación no está afiliada, patrocinada ni respaldada por ninguna federación ni organización deportiva. No se permite retirar los avisos de autoría, licencia o marca.',
      },
      { t: 'h', text: '9. Versión en desarrollo y actualizaciones' },
      {
        t: 'p',
        text: 'La aplicación está en evolución: puede contener errores, cambiar funciones o incorporar mejoras. La licencia es perpetua para usar la versión adquirida y las actualizaciones que se publiquen. No se garantiza la disponibilidad ininterrumpida de servicios en línea ajenos a la aplicación ni que el formato de los archivos exportados se mantenga invariable.',
      },
      { t: 'h', text: '10. Modificaciones, legislación aplicable y conflictos' },
      {
        t: 'p',
        text: 'Podemos actualizar estos términos para reflejar cambios en la aplicación o en la normativa. La versión vigente es la publicada en la web y en la aplicación; si la modificación afecta a un contrato ya celebrado, no se aplicará retroactivamente en perjuicio del consumidor. Estos términos se rigen por la legislación española. Para cualquier controversia con consumidores serán competentes los juzgados y tribunales que determine la ley, respetando en todo caso los derechos que la normativa reconoce al consumidor.',
      },
      { t: 'h', text: '11. Aceptación' },
      {
        t: 'p',
        text: 'Al completar la compra declaras haber leído y aceptado estos términos, la política de privacidad y el aviso legal. La aceptación expresa del suministro inmediato y de la pérdida del derecho de desistimiento se recoge en una casilla separada antes del pago.',
      },
    ],
  },
  {
    id: 'aviso-legal',
    title: 'Aviso legal',
    summary: 'Titularidad del sitio, datos del vendedor, condiciones de acceso y propiedad intelectual.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Identificación del titular' },
      {
        t: 'p',
        text: 'Titular del sitio web y de la aplicación FlagPlays: ' + T.titular + ', persona física (autónomo), NIF ' + T.nif + ', con domicilio en ' + T.direccion + '. Correo electrónico: ' + T.email + '. Nombre comercial: FlagPlays.',
      },
      { t: 'h', text: '2. Objeto' },
      {
        t: 'p',
        text: 'Este sitio ofrece información sobre FlagPlays, permite probar la aplicación y comprar la licencia de uso. La aplicación está destinada al diseño de jugadas de flag football con finalidad deportiva, formativa y de entrenamiento.',
      },
      { t: 'h', text: '3. Condiciones de acceso y uso (LSSI)' },
      {
        t: 'p',
        text: 'En cumplimiento de la Ley 34/2002, de 11 de julio, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se informa de que este sitio es titularidad del titular indicado. El acceso a la web es libre y no requiere registro. El uso de la web y de la aplicación se rige por los términos y condiciones de uso.',
      },
      {
        t: 'p',
        text: 'El usuario se compromete a hacer un uso diligente y lícito de la web y de los materiales que genere con la aplicación, y a no realizar acciones que dañen el sitio o impidan su funcionamiento normal.',
      },
      { t: 'h', text: '4. Precio, pago y compra' },
      {
        t: 'p',
        text: 'La licencia de FlagPlays se ofrece por 29,00 euros, pago único, a través de la pasarela Stripe. Las condiciones de compra, entrega inmediata y desistimiento están en los términos y condiciones. El titular puede modificar el precio para futuras compras; el precio aplicable es el mostrado antes de confirmar el pago.',
      },
      { t: 'h', text: '5. Propiedad intelectual e industrial' },
      {
        t: 'p',
        text: 'El diseño de la web y de la aplicación, su código fuente, textos, iconos, gráficos y demás elementos propios están protegidos por la normativa de propiedad intelectual e industrial y pertenecen a su titular. El código fuente se publica en un repositorio público de GitHub; esa publicación no implica, salvo que se indique expresamente una licencia, cesión o autorización de explotación comercial. Las marcas y contenidos de terceros citados pertenecen a sus respectivos titulares.',
      },
      {
        t: 'p',
        text: 'Queda prohibida la reproducción, distribución, comunicación pública o transformación no autorizada de esos contenidos.',
      },
      { t: 'h', text: '6. Exclusión de responsabilidad' },
      {
        t: 'p',
        text: 'No se garantiza la disponibilidad ininterrumpida de la web ni la ausencia de errores. Tampoco se garantiza la exactitud de las jugadas que cree el usuario ni su idoneidad para una competición concreta. El uso de la aplicación no sustituye el criterio técnico del entrenador.',
      },
      { t: 'h', text: '7. Enlaces externos' },
      {
        t: 'p',
        text: 'El sitio puede incluir enlaces a servicios de terceros (por ejemplo, Stripe o GitHub). No nos hacemos responsables de sus contenidos o políticas de privacidad. La compra se rige además por las condiciones que Stripe muestra en su pasarela.',
      },
      { t: 'h', text: '8. Legislación aplicable y jurisdicción' },
      {
        t: 'p',
        text: 'Estas condiciones se rigen por la legislación española. Para cualquier controversia con consumidores serán competentes los juzgados y tribunales que la ley determine; cuando el usuario sea consumidor, no se le priva de la protección que le otorgan las normas imperativas de su país de residencia.',
      },
    ],
  },
  {
    id: 'licencia',
    title: 'Licencia de uso y créditos',
    summary: 'Alcance de la licencia de FlagPlays, usos permitidos y créditos de contenidos.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: '1. Licencia de uso' },
      {
        t: 'p',
        text: 'La compra de FlagPlays otorga al comprador una licencia personal, no exclusiva e intransferible para usar la aplicación con fines deportivos, formativos o de entrenamiento, sin limitación territorial. La licencia es perpetua para la versión adquirida y las actualizaciones que se publiquen, no tiene suscripción y no da derecho a reembolso una vez iniciada la descarga, sin perjuicio de los derechos por falta de conformidad y de lo previsto en los términos y condiciones.',
      },
      { t: 'h', text: '2. Uso permitido' },
      {
        t: 'p',
        text: 'Puedes instalar y usar la aplicación en tus dispositivos y en los del equipo o club para el que trabajas, y exportar las jugadas para tu uso deportivo o formativo. Puedes hacer copias de seguridad de tus datos.',
      },
      { t: 'h', text: '3. Qué no está permitido' },
      {
        t: 'ul',
        items: [
          'Vender, alquilar, ceder o redistribuir la aplicación o las licencias a terceros fuera de tu equipo.',
          'Publicar la aplicación como un producto propio o retirar los avisos de autoría, licencia o marca.',
          'Usar la aplicación para actividades ilícitas o explotarla comercialmente sin autorización escrita del titular.',
          'Eludir los límites técnicos o los controles de acceso de la web de venta.',
        ],
      },
      { t: 'h', text: '4. Código fuente' },
      {
        t: 'p',
        text: 'El código fuente se publica en ' + T.repo + ' a efectos de transparencia. Salvo que el repositorio contenga una licencia expresa que indique otra cosa, esa publicación no concede derechos de uso, modificación ni redistribución distintos de los necesarios para usar la aplicación conforme a estos términos.',
      },
      { t: 'h', text: '5. Créditos y contenidos de terceros' },
      {
        t: 'ul',
        items: [
          'Las métricas tipográficas usadas al generar los PDF provienen de las métricas AFM públicas de Adobe.',
          'Los iconos y gráficos son propios, generados para la aplicación.',
          'Las denominaciones de sistemas de juego y de organizaciones deportivas que puedan citarse pertenecen a sus titulares y se usan con finalidad descriptiva.',
          'Las fotografías de la landing son obras de terceros usadas con su crédito visible: «Miho on an American football field», de nickgraywfu (Flickr, CC BY-SA 2.0); «Huntington Bank Stadium Aerial», de Lectrician2 (Wikimedia Commons, CC BY-SA 4.0); y «Flag football champs crowned», de USAG-Humphreys (Flickr, CC BY 2.0). Se muestran redimensionadas, recortadas y con ajustes de color; los enlaces a las fuentes y licencias están en el pie de la web.',
        ],
      },
      { t: 'h', text: '6. Soporte' },
      {
        t: 'p',
        text: 'Las dudas, incidencias y sugerencias se atienden en ' + T.email + '. El soporte procura responder en un plazo razonable dentro de los días hábiles.',
      },
    ],
  },
  {
    id: 'datos-play',
    title: 'Seguridad de los datos (Google Play)',
    summary: 'Declaración de datos de la aplicación Android que se corresponde con lo publicado en la ficha de Play.',
    updated: LEGAL_UPDATED,
    blocks: [
      { t: 'h', text: 'Resumen para la ficha de Play' },
      {
        t: 'ul',
        items: [
          'La aplicación no recoge datos personales.',
          'La aplicación no comparte datos con terceros.',
          'Todos los datos de la aplicación se guardan en el dispositivo.',
          'La aplicación Android no solicita acceso a Internet.',
        ],
      },
      {
        t: 'note',
        text: 'Alcance: esta declaración se refiere únicamente a la aplicación para Android distribuida en Google Play. La compra de la licencia en la web y el tratamiento de datos asociado se describen en la política de privacidad; la aplicación no realiza esas compras ni accede a esos datos.',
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

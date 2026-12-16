// Términos y condiciones de FlagPlays.
// Se muestran obligatoriamente la primera vez que se abre la app (en cualquier
// plataforma: navegador, Windows y Android) y después solo desde el menú.
import { h, modal, escapeHTML, toast } from './ui.js';
import { icon } from './icons.js';
import { getLang } from './i18n.js';

/** Si cambias los términos, sube este número: volverá a pedir la aceptación. */
export const TERMS_VERSION = 4;

const STORAGE_KEY = 'flagplays.terms.v1';

/**
 * Texto de los términos que se muestran al abrir la app por primera vez.
 * Redactado en tono formal, sin datos personales ni referencias a clubes.
 */
export const TERMS_PARAGRAPHS = [
  'FlagPlays es una aplicación para diseñar, guardar y exportar jugadas de flag football. La instalación, el acceso o el uso de la aplicación implican la aceptación de estos términos en su versión vigente. Si no estás de acuerdo con ellos, no uses la aplicación.',
  'El titular de FlagPlays es César Enrique Frías Ramos, NIF 79203555L, con domicilio en C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Sevilla), España. Correo de contacto y soporte: kaesar10@gmail.com.',
  'La compra otorga una licencia personal, no exclusiva e intransferible para utilizar la aplicación con fines deportivos, formativos o de entrenamiento, sin limitación territorial. La licencia no comprende la reventa, redistribución ni explotación comercial. El código fuente se publica en GitHub a efectos de transparencia; salvo licencia expresa, esa publicación no concede derechos distintos de los necesarios para usar la aplicación conforme a estos términos.',
  'La licencia cuesta 29,00 euros, en un único pago y sin suscripción. El importe total y los impuestos aplicables se muestran antes de confirmar el pago, que se tramita en Stripe. La compra queda formalizada cuando Stripe confirma el pago y se entrega de forma inmediata mediante descarga.',
  'FlagPlays es contenido digital. Antes de pagar debes marcar una casilla separada solicitando el suministro inmediato y reconociendo que, una vez iniciada la descarga, pierdes el derecho de desistimiento de 14 días naturales. Si aún no has descargado, puedes desistir escribiendo a kaesar10@gmail.com. Esta renuncia no afecta a los derechos por falta de conformidad.',
  'El usuario se compromete a hacer un uso lícito y diligente de la aplicación: no utilizarla para actividades ilícitas, no presentarla como un producto propio, no cederla fuera de su equipo y no retirar los avisos de autoría o licencia.',
  'La aplicación está en fase de desarrollo activo. Puede contener errores, cambiar funciones o incorporar mejoras. La licencia es perpetua para la versión adquirida y las actualizaciones que se publiquen, sin garantía de disponibilidad ininterrumpida de servicios ajenos a la aplicación.',
  'Las jugadas, formaciones, rutas y notas que crees son tuyas. Se guardan exclusivamente en tu dispositivo y no se transmiten a ningún servidor. Eres responsable de conservar copias de seguridad mediante las exportaciones disponibles.',
  'La aplicación se ofrece con la garantía legal de conformidad aplicable a los consumidores. En lo no cubierto por normas imperativas, se ofrece «tal cual» y no se responde de daños indirectos, de la pérdida de datos por borrado o fallo del dispositivo ni de las decisiones deportivas tomadas a partir de las jugadas.',
  'El nombre, el diseño, los textos, los iconos y el código de la aplicación pertenecen a su titular. Las marcas de terceros pertenecen a sus titulares y se usan con finalidad descriptiva; esta aplicación no está afiliada ni respaldada por ninguna organización deportiva.',
  'Estos términos pueden actualizarse para reflejar cambios en la aplicación o en la normativa. La versión vigente es la que muestra la aplicación. Se rigen por la legislación española y, para consumidores, por los juzgados y tribunales que determine la ley.',
  'Para usar la aplicación debes leer y aceptar estos términos y la política de privacidad. Podrás consultar los textos completos, incluido el aviso legal, en la propia aplicación y en la web.',
];

/** Términos en inglés (mismo contenido y orden que los de español). */
export const TERMS_PARAGRAPHS_EN = [
  'FlagPlays is an application for designing, saving and exporting flag football plays. Installing, accessing or using the application implies acceptance of these terms in their current version. If you do not agree with them, do not use the application.',
  'The owner of FlagPlays is César Enrique Frías Ramos, NIF 79203555L, with address at C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Seville), Spain. Contact and support email: kaesar10@gmail.com.',
  'A purchase grants a personal, non-exclusive and non-transferable licence to use the application for sports, educational or coaching purposes, without territorial restriction. The licence does not cover resale, redistribution or commercial exploitation. The source code is published on GitHub for transparency; unless an express licence states otherwise, that publication grants no rights beyond those necessary to use the application under these terms.',
  'The licence costs EUR 29.00, in a single payment and without a subscription. The total amount and any applicable taxes are shown before payment is confirmed; payment is processed by Stripe. The purchase is formalised when Stripe confirms payment and is delivered immediately by download.',
  'FlagPlays is digital content. Before paying you must tick a separate box requesting immediate supply and acknowledging that, once the download has begun, you lose your 14-day right of withdrawal. If you have not downloaded yet, you may withdraw by writing to kaesar10@gmail.com. This waiver does not affect your rights for lack of conformity.',
  'The user undertakes to make lawful and diligent use of the application: not to use it for unlawful activities, not to present it as their own product, not to transfer it outside their team and not to remove authorship or licence notices.',
  'The application is under active development. It may contain errors, change features or receive improvements. The licence is perpetual for the version purchased and the updates that are published, without any guarantee of uninterrupted availability of services outside the application.',
  'The plays, formations, routes and notes you create belong to you. They are stored only on your device and are not transmitted to any server. You are responsible for keeping backup copies using the available exports.',
  'The application is offered with the statutory warranty of conformity applicable to consumers. To the extent not covered by mandatory rules, it is provided “as is” and we are not liable for indirect damage, loss of data resulting from deletion or device failure, or sporting decisions made on the basis of the plays.',
  'The application’s name, design, texts, icons and source code belong to their owner. Third-party trademarks belong to their respective owners and are used descriptively; this application is not affiliated with or endorsed by any sports organisation.',
  'These terms may be updated to reflect changes in the application or in applicable law. The version in force is the one shown by the application. They are governed by Spanish law and, for consumers, by the courts and tribunals determined by law.',
  'To use the application you must read and accept these terms and the privacy policy. You can consult the full texts, including the legal notice, in the application itself and on the website.',
];

/** Condición que hay que marcar para aceptar (inglés). */
export const TERMS_ACCEPTANCE_EN =
  'I have read and accept the terms of use and the privacy policy.';

/** Textos de los términos según el idioma activo. */
export function termsFor(lang = getLang()) {
  return lang === 'en'
    ? { paragraphs: TERMS_PARAGRAPHS_EN, acceptance: TERMS_ACCEPTANCE_EN }
    : { paragraphs: TERMS_PARAGRAPHS, acceptance: TERMS_ACCEPTANCE };
}

/** Condición que hay que marcar para aceptar. */
export const TERMS_ACCEPTANCE =
  'He leído y acepto los términos y condiciones de uso y la política de privacidad.';

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    return data;
  } catch {
    return null;
  }
}

/** ¿El usuario ya aceptó estos términos (esta versión)? */
export function isAccepted() {
  const data = readState();
  return !!data && data.accepted === true && Number(data.version) >= TERMS_VERSION;
}

/** Fecha legible de la aceptación, si la hay. */
export function acceptedAt() {
  const data = readState();
  if (!data || !data.accepted) return '';
  try {
    return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'long', year: 'numeric' }).format(
      new Date(data.date)
    );
  } catch {
    return '';
  }
}

function persistAcceptance() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ accepted: true, version: TERMS_VERSION, date: new Date().toISOString() })
    );
    return true;
  } catch (err) {
    console.warn('[terms] no se pudo guardar la aceptación', err);
    return false;
  }
}

/** Cuerpo con el texto. `withCheck` añade la casilla obligatoria. */
function buildBody({ withCheck, onCheckChange }) {
  const wrap = h('div', { class: 'terms' });
  const body = h('div', { class: 'terms-body', tabindex: '0', 'aria-label': 'Texto de los términos y condiciones' });

  const textos = termsFor();
  for (const paragraph of textos.paragraphs) {
    const p = h('p', { class: 'terms-p' });
    p.textContent = paragraph;
    body.append(p);
  }
  if (!withCheck) {
    const when = acceptedAt();
    if (when) body.append(h('p', { class: 'terms-when', text: `Aceptado el ${when}.` }));
  }
  wrap.append(body);

  if (!withCheck) return { wrap, input: null };

  const id = 'terms-accept-check';
  const input = h('input', { type: 'checkbox', id, class: 'terms-input' });
  const label = h(
    'label',
    { class: 'terms-accept', for: id },
    input,
    h('span', { class: 'terms-checkmark', 'aria-hidden': 'true', html: icon('check', { size: 13 }) }),
    h('span', { class: 'terms-accept-text', text: textos.acceptance })
  );
  input.addEventListener('change', () => onCheckChange?.(input.checked));
  wrap.append(h('div', { class: 'terms-sep' }), label);
  // Enlace a los textos legales completos (no forma parte del texto aceptado).
  wrap.append(
    h(
      'p',
      { class: 'terms-legal' },
      'Al aceptar también puedes consultar la ',
      h('a', {
        href: '#',
        class: 'terms-link',
        'data-legal-doc': 'privacidad',
        text: 'política de privacidad',
      }),
      ', el ',
      h('a', { href: '#', class: 'terms-link', 'data-legal-doc': 'aviso-legal', text: 'aviso legal' }),
      ' y la ',
      h('a', { href: '#', class: 'terms-link', 'data-legal-doc': 'licencia', text: 'licencia de uso' }),
      '.'
    )
  );
  return { wrap, input };
}

/**
 * Abre el diálogo de términos.
 * @param {{mode?:'first-run'|'view'}} opts
 */
export function openTermsDialog(opts = {}) {
  const firstRun = opts.mode !== 'view';
  return new Promise((resolve) => {
    let accepted = false;
    let dialog = null;
    let acceptBtn = null;

    const actions = [];

    if (!firstRun) {
      actions.push({
        label: 'Cerrar',
        onClick: (close) => {
          close();
          resolve(false);
        },
      });
    }

    const { wrap, input } = buildBody({
      withCheck: firstRun,
      onCheckChange: (checked) => {
        if (acceptBtn) acceptBtn.disabled = !checked;
      },
    });

    if (firstRun) {
      acceptBtn = h('button', {
        class: 'btn primary',
        text: 'Aceptar y continuar',
        disabled: true,
        onclick: () => {
          if (!input || !input.checked) {
            toast('Marca la casilla para poder continuar', 'error', 2400);
            return;
          }
          accepted = persistAcceptance();
          if (!accepted) {
            toast('No se ha podido guardar la aceptación', 'error', 3200);
            return;
          }
          dialog.close();
          resolve(true);
        },
      });
      actions.push({
        label: 'Aceptar y continuar',
        variant: 'primary',
        onClick: () => acceptBtn.click(),
      });
    }

    dialog = modal({
      title: 'Términos y condiciones',
      subtitle: firstRun
        ? 'Antes de empezar, lee y acepta estas condiciones.'
        : 'Condiciones de uso de FlagPlays.',
      size: 'lg',
      body: wrap,
      dismissable: !firstRun && opts.closable !== false,
      actions,
      onClose: () => {
        if (!firstRun) resolve(false);
        else resolve(accepted);
      },
    });

    // El botón real del pie: se sustituye el generado por el de las acciones para
    // poder deshabilitarlo hasta que se marque la casilla.
    if (firstRun) {
      const foot = dialog.box.querySelector('.modal-foot');
      const generic = foot && foot.lastElementChild;
      if (generic) {
        generic.replaceWith(acceptBtn);
      } else if (foot) {
        foot.append(acceptBtn);
      }
    }

    setTimeout(() => {
      const scroller = wrap.querySelector('.terms-body');
      if (scroller) scroller.scrollTop = 0;
      (input || acceptBtn || scroller)?.focus?.();
    }, 60);
  });
}

/**
 * Garantiza que los términos están aceptados. Si no lo están, muestra el diálogo
 * bloqueante. Devuelve true cuando ya están aceptados.
 */
export function ensureTermsAccepted() {
  if (isAccepted()) return Promise.resolve(true);
  return openTermsDialog({ mode: 'first-run' });
}

/** Abre los términos en modo consulta (desde el menú). */
export function viewTerms() {
  return openTermsDialog({ mode: 'view' });
}

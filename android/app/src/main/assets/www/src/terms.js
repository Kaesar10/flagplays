// Términos y condiciones de FlagPlays.
// Se muestran obligatoriamente la primera vez que se abre la app (en cualquier
// plataforma: navegador, Windows y Android) y después solo desde el menú.
import { h, modal, escapeHTML, toast } from './ui.js';
import { icon } from './icons.js';

/** Si cambias los términos, sube este número: volverá a pedir la aceptación. */
export const TERMS_VERSION = 3;

const STORAGE_KEY = 'flagplays.terms.v1';

/**
 * Texto de los términos que se muestran al abrir la app por primera vez.
 * Redactado en tono formal, sin datos personales ni referencias a clubes.
 */
export const TERMS_PARAGRAPHS = [
  'FlagPlays es una aplicación para diseñar, guardar y exportar jugadas de flag football. La instalación, el acceso o el uso de la aplicación implican la aceptación de estos términos en su versión vigente. Si no estás de acuerdo con ellos, no uses la aplicación.',
  'Se concede una licencia de uso personal, no exclusiva e intransferible para utilizar la aplicación con fines deportivos, formativos o de entrenamiento, en cualquier equipo, club, escuela o usuario particular, sin limitación territorial.',
  'La aplicación se distribuye a través de sus canales oficiales. El precio, la forma de pago y las condiciones de compra, si procede, son las que se muestren en el canal de distribución correspondiente en el momento de la adquisición.',
  'La aplicación se distribuye como software libre. El código fuente está publicado en el repositorio público del proyecto y puede consultarse, modificarse y reutilizarse conforme a la licencia que figure en él, conservando los avisos de autoría y de licencia.',
  'El usuario se compromete a hacer un uso lícito y diligente de la aplicación: no utilizarla para actividades ilícitas, no presentarla como un producto propio y no redistribuirla con fines comerciales.',
  'La aplicación se encuentra en fase de desarrollo activo. Puede contener errores, cambiar funciones o incorporar mejoras sin previo aviso, y no se garantiza la disponibilidad permanente de todas las funciones.',
  'Las jugadas, formaciones, rutas y notas que crees son tuyas. Se guardan exclusivamente en tu dispositivo y no se transmiten a ningún servidor. Eres responsable de conservar copias de seguridad mediante las exportaciones disponibles.',
  'El nombre, el diseño, los textos, los iconos y el código de la aplicación pertenecen al proyecto FlagPlays. Las denominaciones de sistemas de juego u organizaciones deportivas que puedan citarse pertenecen a sus titulares y se usan con finalidad descriptiva; esta aplicación no está afiliada ni respaldada por ellas.',
  'La aplicación se ofrece «tal cual» y «según disponibilidad», sin garantía de funcionamiento ininterrumpido ni de ausencia de errores. En la medida permitida por la ley, no se responde de daños indirectos, de la pérdida de datos derivada de un borrado o de un fallo del dispositivo, ni de las decisiones deportivas tomadas a partir de las jugadas diseñadas con la aplicación.',
  'Estos términos pueden actualizarse para reflejar cambios en la aplicación o en la normativa aplicable. La versión vigente es la que muestra la aplicación y, si la modificación es sustancial, se volverá a solicitar su aceptación.',
  'Estas condiciones se rigen por la legislación española. Cualquier controversia se someterá a los juzgados y tribunales competentes conforme a la normativa aplicable, respetando los derechos que la ley reconoce al consumidor.',
  'Para usar la aplicación debes leer y aceptar estos términos y la política de privacidad:',
];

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

  for (const paragraph of TERMS_PARAGRAPHS) {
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
    h('span', { class: 'terms-accept-text', text: TERMS_ACCEPTANCE })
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

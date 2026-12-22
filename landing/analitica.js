// Analítica de FlagPlays. Solo se carga Google Analytics 4 si:
//   1) el servidor tiene GA_MEASUREMENT_ID configurado, y
//   2) la persona visitante ha pulsado expresamente «Aceptar analítica».
// Antes de aceptar no se carga ningún script de terceros. Se respetan GPC y Do Not Track.
(function () {
  var CLAVE = 'flagplays_privacidad_analitica_v1';
  var banner = document.getElementById('aviso-cookies');
  var abrir = document.getElementById('abrir-cookies');
  if (!banner || !abrir) return;

  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;

  var id = '';
  var cargado = false;
  var botonAceptar = banner.querySelector('[data-cookies="aceptar"]');
  var botonRechazar = banner.querySelector('[data-cookies="rechazar"]');

  function leerPreferencia() {
    try { return localStorage.getItem(CLAVE); } catch { return null; }
  }

  function guardarPreferencia(valor) {
    try { localStorage.setItem(CLAVE, valor); } catch { /* sin almacenamiento: solo esta página */ }
  }

  function cargarGtag() {
    if (cargado || !id) return;
    cargado = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, { anonymize_ip: true });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }

  function mostrarBanner() {
    banner.hidden = false;
    if (botonAceptar) botonAceptar.focus();
  }

  function ocultarBanner() {
    banner.hidden = true;
  }

  banner.addEventListener('click', function (evento) {
    var boton = evento.target.closest ? evento.target.closest('[data-cookies]') : null;
    if (!boton) return;
    var valor = boton.getAttribute('data-cookies');
    guardarPreferencia(valor);
    ocultarBanner();
    if (valor === 'aceptar') {
      cargarGtag();
    } else if (cargado) {
      // Retirar el consentimiento debe tener efecto inmediato: al recargar ya no se carga GA.
      window.location.reload();
    }
  });

  abrir.addEventListener('click', mostrarBanner);

  // Eventos de embudo. Solo hacen algo si gtag está cargado (es decir, hay consentimiento).
  document.addEventListener('click', function (evento) {
    if (!window.gtag) return;
    var objetivo = evento.target.closest ? evento.target.closest('a,button') : null;
    if (!objetivo) return;
    if (objetivo.id === 'btn-comprar') {
      window.gtag('event', 'begin_checkout', {
        currency: 'EUR',
        value: 29,
        items: [{ item_id: 'flagplays-licencia', item_name: 'FlagPlays', price: 29, quantity: 1 }],
      });
      return;
    }
    var href = objetivo.getAttribute('href') || '';
    if (href.startsWith('#precios')) {
      window.gtag('event', 'select_content', { content_type: 'cta_precio' });
    } else if (href.startsWith('#demo')) {
      window.gtag('event', 'select_content', { content_type: 'demo' });
    }
  });

  fetch('/api/config', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (config) {
      if (config) {
        document.querySelectorAll('[data-si-correo]').forEach(function (elemento) {
          elemento.hidden = !config.emailConfigurado;
        });
      }
      id = config && /^G-[A-Z0-9]{4,}$/i.test(config.gaMeasurementId || '') ? config.gaMeasurementId : '';
      if (!id) return;
      abrir.hidden = false;
      var preferencia = leerPreferencia();
      if (preferencia === 'aceptar') cargarGtag();
      else if (preferencia !== 'rechazar') mostrarBanner();
    })
    .catch(function () { /* si falla la configuración, no se muestra nada ni se rastrea */ });
})();

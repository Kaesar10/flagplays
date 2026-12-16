// ---------- Reveal por secciones al hacer scroll ----------
// Una sola vez por elemento: al entrar en pantalla se añade .visible
// y se deja de observar. Sin CSS .reveal aplicado (html.js), si esto
// falla la página se ve completa.

const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
const bloques = document.querySelectorAll('.reveal');

// Las rejillas entran escalonadas: cada tarjeta espera un poco más que la anterior.
document.querySelectorAll('.grid, .flujo-grid').forEach((contenedor) => {
  const hijos = [...contenedor.querySelectorAll('.reveal')];
  hijos.forEach((hijo, indice) => {
    hijo.style.setProperty('--reveal-delay', `${(indice % 3) * 70}ms`);
  });
});

if (menosMovimiento.matches || !('IntersectionObserver' in window)) {
  bloques.forEach((bloque) => bloque.classList.add('visible'));
} else {
  document.documentElement.classList.add('js');

  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      entrada.target.classList.add('visible');
      observador.unobserve(entrada.target);
    }
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -8% 0px',
  });

  bloques.forEach((bloque) => observador.observe(bloque));

  // Si el usuario activa "reducir movimiento" en caliente, se muestra todo.
  menosMovimiento.addEventListener('change', (evento) => {
    if (!evento.matches) return;
    observador.disconnect();
    bloques.forEach((bloque) => bloque.classList.add('visible'));
  });
}

// ---------- Progreso de lectura y cabecera al hacer scroll ----------

const barraProgreso = document.querySelector('.progreso');
const cabecera = document.getElementById('topbar');
let pendienteDePintar = false;

function actualizarScrollUI() {
  const recorrido = document.documentElement.scrollHeight - window.innerHeight;
  const avance = recorrido > 0 ? Math.min(1, Math.max(0, window.scrollY / recorrido)) : 0;
  if (barraProgreso) barraProgreso.style.transform = `scaleX(${avance})`;
  if (cabecera) cabecera.classList.toggle('is-scrolled', window.scrollY > 8);
}

window.addEventListener('scroll', () => {
  if (pendienteDePintar) return;
  pendienteDePintar = true;
  requestAnimationFrame(() => {
    actualizarScrollUI();
    pendienteDePintar = false;
  });
}, { passive: true });
window.addEventListener('resize', actualizarScrollUI);
actualizarScrollUI();

// ---------- Contador del precio ----------
// Mejora progresiva: el HTML ya trae el 29 escrito. Sólo si se puede
// animar, se cuenta de 0 al valor final una vez y se deja el número
// exacto que había en el HTML.

const numPrecio = document.getElementById('precio-num');
const puedeContar = numPrecio
  && !menosMovimiento.matches
  && 'IntersectionObserver' in window
  && 'requestAnimationFrame' in window;

if (puedeContar) {
  const textoOriginal = numPrecio.textContent.trim();
  const objetivo = Number(textoOriginal);

  if (Number.isFinite(objetivo) && objetivo > 0) {
    const duracion = 900;
    let arrancado = false;

    const observadorPrecio = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting || arrancado) continue;
        arrancado = true;
        observadorPrecio.disconnect();

        if (menosMovimiento.matches) {
          numPrecio.textContent = textoOriginal;
          return;
        }

        const inicio = performance.now();
        numPrecio.textContent = '0';

        const paso = (ahora) => {
          const t = Math.min(1, (ahora - inicio) / duracion);
          const suave = 1 - Math.pow(1 - t, 3);
          numPrecio.textContent = String(Math.round(objetivo * suave));
          if (t < 1) {
            requestAnimationFrame(paso);
          } else {
            numPrecio.textContent = textoOriginal;
          }
        };

        requestAnimationFrame(paso);
      }
    }, { threshold: 0.5 });

    observadorPrecio.observe(numPrecio);
  }
}

// ---------- Pago ----------

const btnComprar = document.getElementById('btn-comprar');
const estado = document.getElementById('estado-pago');
const aceptoTerminos = document.getElementById('acepto-terminos');
const aceptoInmediato = document.getElementById('acepto-inmediato');
let enviando = false;

function actualizarBoton() {
  if (!btnComprar) return;
  btnComprar.disabled = enviando || !aceptoTerminos?.checked || !aceptoInmediato?.checked;
}
actualizarBoton();
aceptoTerminos?.addEventListener('change', actualizarBoton);
aceptoInmediato?.addEventListener('change', actualizarBoton);

btnComprar?.addEventListener('click', async () => {
  if (!aceptoTerminos?.checked || !aceptoInmediato?.checked) {
    estado.textContent = 'Marca las dos casillas para poder comprar.';
    return;
  }
  estado.textContent = 'Redirigiendo al pago…';
  enviando = true;
  actualizarBoton();
  try {
    const respuesta = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acepta: true }),
    });
    const datos = await respuesta.json().catch(() => ({ error: 'Respuesta no válida del servidor.' }));
    if (respuesta.ok && datos.url) {
      window.location.href = datos.url;
      return;
    }
    estado.textContent = datos.error || 'No se pudo iniciar el pago. Inténtalo de nuevo.';
  } catch (err) {
    estado.textContent = 'No se pudo contactar con el servidor. Inténtalo de nuevo en unos segundos.';
  } finally {
    enviando = false;
    actualizarBoton();
  }
});

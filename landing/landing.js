// ---------- Reveal por secciones al hacer scroll ----------
// Una sola vez por elemento: al entrar en pantalla se añade .visible
// y se deja de observar. Sin CSS .reveal aplicado (html.js), si esto
// falla la página se ve completa.

const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
const bloques = document.querySelectorAll('.reveal');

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

btnComprar?.addEventListener('click', async () => {
  estado.textContent = 'Redirigiendo al pago…';
  btnComprar.disabled = true;
  try {
    const respuesta = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priceId: 'price_flagplays_lifetime' }),
    });
    const datos = await respuesta.json().catch(() => ({ error: 'Respuesta no válida del servidor.' }));
    if (respuesta.ok && datos.url) {
      window.location.href = datos.url;
      return;
    }
    estado.textContent = datos.error || 'No se pudo iniciar el pago. Inténtalo de nuevo.';
  } catch (err) {
    estado.textContent = 'No se pudo contactar con el servidor. ¿Está la app en marcha?';
  } finally {
    btnComprar.disabled = false;
  }
});

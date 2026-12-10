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

# Puesta en marcha de FlagPlays: lista para vender

Estado a 22 de diciembre de 2026. El detalle técnico está en `DEPLOY.md`.

## Listo en el código

- Compra Stripe live con consentimiento de suministro inmediato.
- Descargas firmadas tras verificar el pago contra Stripe.
- Correo de compra con plantilla HTML/texto (Brevo o Resend), reintentos, idempotencia y marca
  `email_compra` en la sesión de Stripe.
- Recuperación de descargas por correo (`/landing/recuperar.html` y `POST /api/recuperar`).
- Pedidos persistentes en Stripe; exportador CSV `tools/exportar-ventas.mjs`.
- `robots.txt`, `sitemap.xml` dinámicos, JSON-LD y canonical/OG.
- Aviso de cookies + Google Analytics 4 opcional con consentimiento previo (sin aceptar no se
  carga el script). Se puede retirar desde «Preferencias de cookies».
- `/api/health` sin secretos para monitorizar Render.
- Banderas fiscales apagadas por defecto (`CHECKOUT_AUTOMATIC_TAX`, `CHECKOUT_INVOICE`).

## Lo que tienes que darme o decidir

| Tema | Qué falta | Cómo seguirlo |
|---|---|---|
| Correo | Clave real de Brevo o Resend y remitente verificado | Ver «Correo transaccional» en `DEPLOY.md`. Con `EMAIL_PROVIDER=brevo`, `EMAIL_FROM=FlagPlays <kaesar10@gmail.com>`, `EMAIL_REPLY_TO=kaesar10@gmail.com` y `BREVO_API_KEY=…` en Render. Resend: `RESEND_API_KEY` y un remitente de un dominio verificado. |
| Analítica | `GA_MEASUREMENT_ID` de GA4 | Poner la variable en Render. Sin ella el aviso no aparece y no se mide nada. |
| Fiscalidad | Decisión IVA incluido y alta en Stripe Tax | Preguntar al asesor: ¿29 € IVA incluido? ¿Registro en España/OSS? Después crear precio `tax_behavior=inclusive` si procede, configurar registros y activar banderas. |
| Dominio | Comprar dominio y verificar remitente | `flagplays.es` / `flagplays.app` son candidatos a comprobar. Lista de cambios en `DEPLOY.md` → Dominio propio. |
| Compra real | Pagar 29 € y devolver | Probar la redirección a gracias, las tres descargas y el correo real. |
| Play Store | Publicar en producción y actualizar gráfico/capturas | El icono nuevo está en revisión desde el 17/12/2026. Los gráficos antiguos siguen en la ficha. |
| Infra | Decidir Render de pago | En Free el servicio duerme; para tráfico constante conviene cambiar de plan. |

## Orden recomendado

1. Configurar Brevo/Resend y mandar un correo real de prueba.
2. Configurar `GA_MEASUREMENT_ID` y aceptar/rechazar en una ventana limpia para comprobar que GA
   solo se carga al aceptar.
3. Resolver IVA/factura con el asesor. Si procede, preparar precio inclusivo y probar con Stripe
   test antes de activar en live.
4. Comprar dominio, verificar remitente y actualizar URLs/Stripe/webhook.
5. Hacer una compra real de 29 €, comprobar correo y descargas, y devolver el pago.
6. Publicar en Play Store con los gráficos nuevos y empezar a enseñar la demo en clubes y redes.

## Comandos útiles

```bash
node tests/run.mjs                       # 34 ficheros de test
node qa/flagplays-pago-qa.mjs            # 19/19 servidor y webhook
node qa/flagplays-entrega-qa.mjs         # 36/36 entrega con Stripe falso
node tools/exportar-ventas.mjs ventas.csv
node tools/exportar-ventas.mjs ventas.csv 2026-12-01 2026-12-31
```

# Despliegue de FlagPlays en Render

## Estado actual

**Desplegado y verificado** en **https://flagplays.onrender.com**

- Servicio Render: `flagplays` (`srv-dcgpqml9fdbs73cc1dog`), plan **Free**, región **Frankfurt**.
- Proyecto Render `FlagPlays` → entorno `production` (`evm-dcgpmk0473hc73b6gir0`).
- Repositorio GitHub: `https://github.com/Kaesar10/flagplays`, rama `main`. **Es público**: Render no
  tiene instalada la GitHub App y necesita leerlo sin autenticación. Si se vuelve privado, hay que
  instalar la GitHub App de Render sobre el repo (o el siguiente deploy fallará).
- El servicio se creó con `autoDeploy: true`. Aun así, en la práctica el push `3dc2228` no se
  desplegó solo en los primeros minutos y hubo que lanzar el deploy a mano (`deployServer` de la
  API GraphQL). Tras cada `git push` a `main`, mira **Render → Deploys**; si no aparece solo, usa
  **Manual Deploy → Deploy latest commit**.

Servicio web Node **sin dependencias** (`npm install` no hace nada). El servidor escucha en
`process.env.PORT` (fallback local 5173), en `0.0.0.0`, y carga él mismo el `.env` local.

> Render free duerme el servicio tras ~15 min sin tráfico: la primera petición tarda unos segundos.
> El disco es efímero. `pagos.log` se pierde al reiniciar/redeployar; la fuente de verdad de los
> pagos es **Stripe → Pagos / Checkout Sessions**.

## Cómo funciona el pago y la entrega

1. `POST /api/checkout` crea una Checkout Session **live** con el `price_...` que fija el servidor
   (`STRIPE_PRICE_ID`, 29 € pago único). Ignora cualquier precio que mande el cliente. Añade
   `metadata[producto]=flagplays`.
2. `success_url` = `BASE_URL + /landing/gracias.html?session_id={CHECKOUT_SESSION_ID}`;
   `cancel_url` = `BASE_URL + /landing/#precios`. Stripe sustituye el marcador por la sesión real.
3. La página de gracias arranca en **«Verificando tu compra…»** y sin descargas visibles. Llama a
   `GET /api/compra?session_id=...`; el servidor consulta esa sesión en Stripe y solo responde
   `pagado: true` si está `complete`, `payment_status: paid`, `mode: payment` y tiene
   `metadata.producto=flagplays`. Reintenta unas veces por si Stripe tarda unos segundos.
4. Si está pagada, el servidor devuelve tres enlaces firmados (`/api/descarga?...&firma=...`). Son
   la única forma de descargar: `/dist/...` responde 404 y los binarios están fuera del servidor
   estático. La firma es un HMAC por sesión + archivo; manipular la URL da 403.
5. `POST /api/webhook` (endpoint de Stripe, evento `checkout.session.completed`) exige firma
   `stripe-signature` válida con `STRIPE_WEBHOOK_SECRET` (tolerancia de 5 min), y registra el pago
   en consola y en `pagos.log`. Sin firma válida o sin secreto responde 400 y no registra nada.
   **La entrega no depende del webhook**: es un registro del pago.
6. Los ficheros ocultos (`/.env`, `/.git/...`) y `*.log` no se sirven nunca.

Si un cliente pierde su pestaña de descarga, puedes volver a darle acceso buscando su sesión
`cs_live_...` en Stripe y abriendo:
`https://flagplays.onrender.com/landing/gracias.html?session_id=cs_live_...`
No se envía ningún correo automático (el flujo actual es pago → página de gracias).

## Binarios publicados

La página de gracias enlaza estos tres ficheros, que **sí están en Git** (excepciones en
`.gitignore`):

- `dist/Instalador-FlagPlays-1.1.0.exe`
- `dist/FlagPlays.apk`
- `dist/FlagPlays-Windows-x64.zip`

El resto de `dist/` (keystore, `.aab`, `.apks`, builds de depuración, carpetas de trabajo) sigue
ignorado y no se sube ni se sirve.

## Variables de entorno (Render → Environment)

| Variable | Valor / qué va |
|---|---|
| `STRIPE_SECRET_KEY` | Clave `rk_live_...` restringida de producción con lectura/escritura de Checkout Sessions |
| `STRIPE_PRICE_ID` | `price_...` de 29 € pago único |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` del endpoint de Stripe `https://flagplays.onrender.com/api/webhook` |
| `BASE_URL` | `https://flagplays.onrender.com` (sin barra final) |

`PORT` lo inyecta Render. `STRIPE_API_BASE` **no se define en Render**: solo existe para que las
pruebas locales apunten a un Stripe falso.

## Stripe (ya configurado)

- Precio: `price_1Un0ndBjWi6QnsYf1aJ6Pnhq` → 29,00 EUR, pago único, activo, **live**.
- Webhook: `we_1Un1DTBjWi6QnsYfnhKpoCSe` → `https://flagplays.onrender.com/api/webhook`,
  evento `checkout.session.completed`, estado enabled, live.
- Para cambiar de dominio: actualiza `BASE_URL` en Render y crea un webhook nuevo (o actualiza su
  URL) en Stripe; el `whsec_` del endpoint nuevo va a `STRIPE_WEBHOOK_SECRET`.

## Comprobaciones hechas contra producción

- `GET /landing/` → 200 con la versión actual (FAQ y enlaces legales nuevos).
- `POST /api/checkout` → 200 con URL de Stripe; la sesión devuelta tiene `success_url` y
  `cancel_url` públicas, importe 2900 EUR y `metadata.producto=flagplays`. La sesión de prueba se
  expiró sin cobrar nada.
- `GET /api/compra` con esa sesión impagada → `{"pagado":false}`; con un id inexistente → 404.
- Webhook firmado con el `whsec_` real y evento inocuo → 200; sin firma → 400.
- `GET /.env`, `/dist/FlagPlays.apk`, `/pagos.log` → 404.

## Pruebas locales

```bash
npm test                                   # 28 ficheros, todos en verde
node qa/flagplays-pago-qa.mjs              # arranque, webhook, etc.
node qa/flagplays-entrega-qa.mjs           # 29 comprobaciones con un Stripe FALSO: pagada/impagada,
                                           # firma, descargas reales, /.env, /dist, success_url...
```

`qa/flagplays-entrega-qa.mjs` no toca Stripe real: usa `STRIPE_API_BASE` para apuntar a un Stripe
falso local. No hay que ejecutar `tests/check-live.mjs` (crea una Checkout Session live real; si
se ejecuta, expírala desde Stripe).

## Rollback

- **Código**: Render → Deploys → elige el deploy anterior que funcionaba → *Rollback to this
  deploy* (o `git revert` del commit y push a `main`).
- **Variables**: Render → Environment → edítalas y guarda (redeploy automático).
- **Stripe**: los precios y webhooks se gestionan en su panel; desactivar el precio o el webhook
  detiene la venta/cobro sin tocar el código.

## Procedimiento de alta (por si hay que recrear el servicio)

No se puede usar el Blueprint `render.yaml` tal cual sin la GitHub App (el repo es público así que
Render puede leerlo igualmente con *Public Git Repository*). Para crearlo por API/GraphQL se usó
`createServer` con `envId: "node"`, `plan: "free"`, `region: "frankfurt"`, `branch: "main"`,
`autoDeploy: true`, `startCommand: "node server.mjs"`, `buildCommand` inocuo y los `envVars` de la
tabla anterior. El alta manual desde el panel: New → Web Service → repositorio público →
Runtime Node → Build Command `echo 'sin build'` → Start Command `node server.mjs` → Free →
añadir las 4 variables → Create.

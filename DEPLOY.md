# Despliegue de FlagPlays en Render

Servicio web Node **sin dependencias** (no hay `npm install` que hacer) en el **free tier** de Render.
El arranque usa `process.env.PORT` (con 5173 como fallback local), escucha en `0.0.0.0` y carga `.env`
si existe con `--env-file-if-exists=.env` (necesita **Node >= 22.9**).

> Estado: preparado, **sin desplegar**. Nada de esto se ha ejecutado contra Render todavía.

---

## 1. Subir el código

1. El repo ya contiene `server.mjs`, `render.yaml` y `DEPLOY.md` (y `package.json` con `"start"`).
2. Asegúrate de que `.env` **no** está en el repo (está en `.gitignore`). Solo va `.env.example`.
3. `git push` a la rama principal del remoto (GitHub/GitLab) que vayas a conectar con Render.

## 2. Crear el servicio en Render

### Opción A — Blueprint (recomendada, usa `render.yaml`)

1. Entra en https://dashboard.render.com → **New +** → **Blueprint**.
2. Conecta el repo de FlagPlays. Render lee `render.yaml` y propone el servicio `flagplays`.
3. Pulsa **Apply**. El plan queda en **Free** y la región en **Frankfurt** (cámbiala en `render.yaml`
   si prefieres otra; el free tier está en `oregon`, `ohio`, `virginia`, `frankfurt` y `singapore`).
4. Render pedirá los valores de las 4 variables (están con `sync: false`, no se guardan en el repo).
   Si no las pide en ese momento, rellénalas en **Environment** (paso 3).

### Opción B — Manual

1. **New +** → **Web Service** → conecta el repo.
2. Configuración:
   - **Runtime**: Node
   - **Node version**: `22.9.0` (o superior; `--env-file-if-exists` exige >= 22.9)
   - **Region**: Frankfurt (o la que prefieras)
   - **Build Command**: `echo 'sin build'` (no hay dependencias)
   - **Start Command**: `node --env-file-if-exists=.env server.mjs`
   - **Instance Type**: Free
3. **Create Web Service**.

> Render free: el servicio **se duerme tras ~15 min sin tráfico** y la primera petición tarda unos
> segundos en despertar. No hay disco persistente: no guardes datos en ficheros del servidor.

## 3. Variables de entorno

En Render: **servicio → Environment → Add Environment Variable**. Sin valores en el repo:

| Variable | Qué va |
|---|---|
| `STRIPE_SECRET_KEY` | `sk_test_...` mientras pruebas, `sk_live_...` en producción |
| `STRIPE_PRICE_ID` | El `price_...` real. Lo usa el servidor; ignora el que mande el cliente |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` **del endpoint de Render** (se obtiene en el paso 4) |
| `BASE_URL` | URL pública del servicio, p. ej. `https://flagplays.onrender.com` (sin barra final) |

`PORT` no hace falta declararlo: Render lo inyecta y el servidor lo lee.

Cada cambio en Environment guarda y **redeploya automáticamente**. El nuevo `BASE_URL` se usa para
`success_url` (`/landing/gracias.html`) y `cancel_url` (`/landing/`).

## 4. Configurar el webhook de Stripe a la URL pública

1. Copia la URL pública de Render (arriba del servicio): `https://<nombre>.onrender.com`.
2. En https://dashboard.stripe.com → **Developers → Webhooks → Add endpoint**.
3. **Endpoint URL**: `https://<nombre>.onrender.com/api/webhook`
   (o desde CLI: `stripe listen --forward-to https://<nombre>.onrender.com/api/webhook`,
   pero en producción lo correcto es el endpoint del dashboard).
4. **Events to send**: `checkout.session.completed`.
5. Crea el endpoint y pulsa **Reveal signing secret** → copia el `whsec_...`.
6. Pega ese valor en la variable `STRIPE_WEBHOOK_SECRET` en Render (paso 3) y deja que redeploye.
7. Vuelve al endpoint en Stripe y usa **Send test event** con `checkout.session.completed`.

El endpoint `/api/webhook` verifica la firma `stripe-signature` con `STRIPE_WEBHOOK_SECRET`: si el
secreto no coincide responde `400 {"error":"Firma de Stripe no válida."}`.

## 5. Comprobar que ha ido bien

1. **Logs** del servicio en Render: debe aparecer
   `FlagPlays escuchando en http://0.0.0.0:<puerto>` y la línea `Stripe: STRIPE_SECRET_KEY=sí ...`.
2. Abre `https://<nombre>.onrender.com/` → carga la app.
3. Prueba el checkout:

```bash
curl -i -X POST https://<nombre>.onrender.com/api/checkout \
  -H 'Content-Type: application/json' -d '{}'
```

Respuestas esperadas: `200 {"url":"https://checkout.stripe.com/..."}` si todo está bien;
`503` = falta `STRIPE_SECRET_KEY`; `400` = falta `STRIPE_PRICE_ID`; `502` = error de Stripe.

4. Paga en modo test y mira en **Stripe → Webhooks** que el evento `checkout.session.completed`
   llega con `200`, y en los **Logs de Render** la línea
   `[stripe] checkout.session.completed sesión=... email=...`.

## 6. Vuelta atrás (rollback)

- **Código**: Render → **Deploys** → busca el deploy anterior que funcionaba → **Rollback to this deploy**.
  (Vuelve a la versión de código de ese deploy; no revierte las variables de entorno.)
- **Variables**: cámbialas en **Environment**; al guardar se relanza el servicio.
- Si un cambio en `render.yaml` rompe el arranque, revierte el commit y haz push: Render redeploya solo.
- Para parar el servicio sin borrarlo: **Settings → Suspend Web Service**.

## 7. Prueba local (referencia)

```bash
npm start                                  # http://127.0.0.1:5173
PORT=8090 node server.mjs                  # puerto manual vía entorno
node --env-file-if-exists=.env server.mjs 8090   # puerto manual vía argumento
```

Sin `.env`, el arranque no falla (`--env-file-if-exists`) pero Stripe responde `503`/`400` por falta
de variables.

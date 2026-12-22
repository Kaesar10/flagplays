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
- **Rutas públicas**: `GET /` sirve la **landing de venta** (`landing/index.html`, con
  `<base href="/landing/">` para que carguen sus CSS/imágenes también desde la raíz). `GET /landing/`
  sirve la misma landing. La **app** está en `GET /index.html` y es la que carga el iframe de la
  demo (`<iframe src="/index.html" loading="lazy">`); su `manifest.webmanifest` ya usa
  `start_url: "./index.html"`. No volver a poner el iframe en `/` o se produciría un bucle.

Servicio web Node **sin dependencias** (`npm install` no hace nada). El servidor escucha en
`process.env.PORT` (fallback local 5173), en `0.0.0.0`, y carga él mismo el `.env` local.

> Render free duerme el servicio tras ~15 min sin tráfico: la primera petición tarda unos segundos.
> El disco es efímero. `pagos.log` se pierde al reiniciar/redeployar; la fuente de verdad de los
> pagos es **Stripe → Pagos / Checkout Sessions**.

## Cómo funciona el pago y la entrega

1. `POST /api/checkout` exige cuerpo `{"acepta":true}` (si falta, responde 400 y no llama a Stripe).
   Con él crea una Checkout Session **live** con el `price_...` que fija el servidor
   (`STRIPE_PRICE_ID`, 29 € pago único). Ignora cualquier precio que mande el cliente. Añade
   `metadata[producto]=flagplays`, `metadata[acepta_terminos]=si`,
   `metadata[suministro_inmediato]=si`, `metadata[fecha_aceptacion]` y un
   `custom_text[submit][message]` que recuerda la renuncia al desistimiento antes de pagar.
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
   `stripe-signature` válida con `STRIPE_WEBHOOK_SECRET` (tolerancia de 5 min). Sin firma válida o
   sin secreto responde 400 y no registra nada. Para compras FlagPlays pagadas:
   - registra el pago en consola y, si `PAGOS_LOG` no es `0`, en `pagos.log` (copia local
     best-effort; en Render free es efímera);
   - envía el correo de compra (plantilla HTML + texto) con el enlace a la página de gracias y las
     tres descargas firmadas. Si el proveedor falla responde 500 para que Stripe reintente;
   - guarda en la propia sesión de Stripe `metadata.email_compra=enviado`, la fecha, el proveedor
     y el id del mensaje. Así un reintento no duplica el correo y el estado sobrevive a reinicios.
   **La entrega de descargas no depende del webhook**: la página de gracias verifica el pago
   directamente contra Stripe y, si hace falta, también dispara el correo en segundo plano.
6. **Pedidos persistentes**: la fuente de verdad son las Checkout Sessions de Stripe (importe,
   email, fecha, consentimiento, estado y metadata de entrega). `pagos.log` no es duradero en
   Render free y no se usa como registro contable. `node tools/exportar-ventas.mjs ventas.csv`
   exporta a CSV las ventas pagadas de FlagPlays desde Stripe (admite fechas `YYYY-MM-DD`).
7. **Recuperación de acceso**: `landing/recuperar.html` pide el correo de compra y llama a
   `POST /api/recuperar`. El servidor busca en Stripe la compra pagada más reciente de ese correo
   y reenvía el correo de descargas. La respuesta es genérica para no revelar si un correo compró;
   hay límite de intentos por IP/correo y solo funciona con el proveedor de correo configurado.
8. Los ficheros ocultos (`/.env`, `/.git/...`) y `*.log` no se sirven nunca.

Si un cliente pierde su pestaña de descarga, puede usar **Recupera tus descargas** en la web con su
correo de compra. También puedes volver a darle acceso buscando su sesión `cs_live_...` en Stripe y
abriendo: `https://flagplays.onrender.com/landing/gracias.html?session_id=cs_live_...`
El correo de compra se envía automáticamente si está configurado el proveedor (ver más abajo).

## Textos legales y consentimiento de compra

- Fuente única en español: `src/legal-texts.js`; inglés: `src/legal-texts-en.js` (mismos documentos,
  mismo orden y mismos tipos de bloque). Tras editarlos hay que ejecutar
  `node tools/build-legal-docs.mjs`, que regenera `docs/*.html`, `docs/en/*.html` y
  `docs/legal.json`. `tests/legal.mjs` comprueba estructura, datos del titular y paridad ES/EN.
- Fecha de vigencia: **16 de diciembre de 2026**. Titular publicado: César Enrique Frías Ramos,
  NIF 79203555L, C/ Picador José Morales Chocolate 25, 41800 Sanlúcar la Mayor (Sevilla), España,
  kaesar10@gmail.com. La licencia del ZIP/instalador (`windows/LICENCIA.txt`) ya no dice que sea
  gratis ni prohíbe la venta: es coherente con la licencia de pago.
- La landing exige dos casillas separadas antes de habilitar «Comprar»: aceptar condiciones +
  privacidad, y solicitar el suministro inmediato reconociendo la pérdida del desistimiento de 14
  días una vez iniciada la descarga (art. 103.m TRLGDCU). `landing.js` envía `acepta: true` solo
  cuando ambas están marcadas. El servidor rechaza el checkout sin ese consentimiento.
- El texto para la app (primer arranque / menú) vive en `src/terms.js`; `TERMS_VERSION` subió a 4
  para volver a pedir aceptación. Al cambiar textos legales, sube también esa versión.
- Los textos son una base técnica y de producto; no sustituyen la revisión de un abogado.

## Landing (v2)

- `landing/index.html` + `landing.css` + `landing.js`: nueva cabecera con CTA, hero con tipografía
  display y chips flotantes, tira de confianza, demo sin modal, sección de 3 pasos, galería con
  créditos, **9 tarjetas de funcionalidades** (las 6 originales + «Rutas, pase y motion»,
  «Muñequeras a medida» y «Catálogo y libreta»), precio, FAQ y pie completo con contacto, legal y
  créditos.
- **La demo no muestra el diálogo de términos**: el iframe apunta a `/index.html?demo=1` y
  `src/main.js` detecta `modoDemo` para no bloquear la vista (no guarda la aceptación). Abrir
  `/index.html` sin `?demo=1` sigue mostrando el diálogo obligatorio.
- **Tipografías autoalojadas** en `landing/fuentes/` (Inter variable + Barlow Condensed 600/700/800,
  woff2 latino, OFL 1.1 con sus textos de licencia). No hay peticiones a Google Fonts.
- **Imágenes optimizadas**: `landing/img/*.webp` (hero con variante 800w para móvil mediante
  `srcset`; capturas de características en WebP de 600–800 px). `landing/img/og-flagplays.jpg`
  (1200×630) es la imagen Open Graph. Los JPG originales de las fotos siguen en el repo para
  procedencia/atribución.
- **Créditos de fotos CC** visibles bajo la galería y en el pie (`#creditos`), con enlaces a las
  fuentes y licencias; también figuran en el documento de licencia. Antes faltaban: es obligatorio
  por las licencias CC BY / BY-SA.
- **Icono 3D generado con WanGP** (Qwen Image 2.1 Turbo 8 Steps, 1024 px): cinturón blanco de
  flag football con hebilla lima, dos flags verdes colgando, balón americano naranja con cordones,
  perspectiva dinámica, luz de borde y glow verde. Se eligió entre 4 propuestas y 2 ediciones.
  Exportado con transparencia a `landing/img/logo-flagplays-{128,256,512}.webp` (5,6 / 13,7 /
  35 KB), `landing/favicon.png` (128 px) y `landing/apple-touch-icon.png` (180 px, fondo verde).
  Sustituye al antiguo `landing/logo.svg` (eliminado). Se usa en cabecera, pie y gracias (128 px,
  WebP), en la **sección de marca** `.marca` con `srcset` de 256/512 px (260 px de escritorio,
  160–190 px en móvil) y como favicon. La imagen Open Graph se regeneró con el icono nuevo.
- Accesibilidad: `<main id="contenido">`, enlace «Saltar al contenido», foco visible, alt en
  imágenes, `aria-hidden` en decorativos, `loading="lazy"` en imágenes/iframe, `prefers-reduced-motion`
  respetado, `scroll-margin-top` para anclas y layout sin scroll horizontal a 320–1440 px.
- Metadatos: canonical, Open Graph/Twitter, favicon PNG propio, apple-touch-icon, tema y color-scheme.
- `landing/landing.js` añade barra de progreso de lectura, cabecera reactiva al scroll y reveal escalonado.
  El botón de compra sigue dependiendo de las dos casillas de consentimiento.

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

## Correo transaccional (entrega de la compra)

El código soporta **Brevo** y **Resend** por HTTP, sin dependencias. Variables:

| Variable | Qué es |
|---|---|
| `EMAIL_PROVIDER` | `brevo` o `resend`. Si se omite y solo hay una clave, se deduce |
| `EMAIL_FROM` | Remitente verificado en el proveedor, p. ej. `FlagPlays <hola@tudominio.com>` |
| `EMAIL_REPLY_TO` | Dirección de respuesta; por defecto la del remitente (recomendado `kaesar10@gmail.com`) |
| `BREVO_API_KEY` / `RESEND_API_KEY` | Clave del proveedor elegido (solo una) |

**Configurado en Render el 22/12/2026:** `EMAIL_PROVIDER=resend`,
`EMAIL_FROM=FlagPlays <hola@vitrinahoy.es>`, `EMAIL_REPLY_TO=kaesar10@gmail.com` y
`RESEND_API_KEY` (secreta, guardada solo en el entorno de Render y en `.env` local).
`vitrinahoy.es` es el dominio verificado disponible en Resend; se usa como remitente temporal
hasta tener un dominio propio de FlagPlays. Se envió un correo de prueba real a Gmail y Resend lo
marcó como `delivered`. El aviso de correo de la FAQ solo se muestra cuando `/api/config` confirma
que el correo está configurado.

El webhook manda el correo cuando el pago está `paid`; si el proveedor falla responde 500 para que
Stripe reintente. La marca `metadata.email_compra` en la Checkout Session evita duplicados.
La página de gracias también lanza el envío en segundo plano si el webhook no ha llegado.
También se ha añadido `GET /api/health` (sin secretos) para monitorización: indica si Stripe,
webhook y correo están configurados.

**Pruebas:** `node tests/comercio-email.mjs` usa Stripe y Brevo falsos: comprueba plantilla,
envío, duplicados, fallo + reintento, recuperación, banderas fiscales y `/api/config`.

## SEO, analítica y consentimiento

- `GET /robots.txt` y `GET /sitemap.xml` son dinámicos y usan `BASE_URL` (no hay que editar el
  dominio en ellos). Incluyen solo la portada y las páginas legales; excluyen API, gracias y
  recuperación.
- `landing/index.html` lleva JSON-LD (`SoftwareApplication` con oferta 29 EUR y `FAQPage`).
  **Las URLs del JSON-LD y las etiquetas canonical/OG son absolutas y apuntan a
  `https://flagplays.onrender.com`**: al cambiar de dominio hay que actualizarlas.
- `landing/analitica.js` solo carga **Google Analytics 4** si existe `GA_MEASUREMENT_ID` (se
  consulta en `/api/config`) **y** la persona acepta en el aviso de cookies. Antes de aceptar no se
  inserta ningún script de terceros; se respetan `Do Not Track` y `Global Privacy Control`.
  La elección se guarda en `localStorage` y se puede cambiar desde «Preferencias de cookies».
  El evento `begin_checkout` se envía al pulsar «Comprar» solo si GA está aceptado.
  Sin `GA_MEASUREMENT_ID` el aviso y el enlace no aparecen y no se mide nada.
- La política de privacidad (ES/EN) ya describe analítica opcional, correo y proveedores.
  Si se cambia de proveedor de correo, revisar el apartado 5 de la política.

## Fiscalidad, IVA y facturación

**No se ha activado nada fiscalmente**: requiere decisión del asesor. Estado comprobado en Stripe:

- Stripe Tax: `status: pending`, sin registros de impuestos (`tax/registrations` vacío).
- Precio actual `29,00 EUR`: `tax_behavior: unspecified`, `automatic_tax` desactivado.
- El checkout todavía no recoge NIF ni dirección de facturación ni crea facturas.

El código ya tiene banderas **apagadas por defecto** para cuando el asesor lo confirme:

| Variable | Efecto |
|---|---|
| `CHECKOUT_AUTOMATIC_TAX=1` | `automatic_tax[enabled]=true`, dirección obligatoria, `tax_id_collection` y cliente Stripe |
| `CHECKOUT_INVOICE=1` | `invoice_creation[enabled]=true` con descripción «Licencia FlagPlays» |

Antes de activarlas: decidir si 29 € es **IVA incluido**; crear en Stripe un precio con
`tax_behavior=inclusive` si procede (el actual es `unspecified`); configurar la dirección fiscal y
las registraciones de Stripe Tax (España/OSS); probar en modo test con distintas direcciones; y
revisar los términos («El importe total y los impuestos aplicables…») y la factura. No activar en
live sin esa revisión.

## Dominio propio (pendiente de decisión)

El sitio funciona en `flagplays.onrender.com`, pero un dominio propio mejora confianza y anuncios.
Candidatos a comprobar (DNS sin NS en el momento de revisarlo; no garantiza disponibilidad):
`flagplays.es`, `flagplays.app`, `flagplays.io`.

Al elegir dominio:
1. Comprarlo y añadirlo en Render como Custom Domain del servicio `flagplays`.
2. Actualizar `BASE_URL` en Render Environment a `https://tdominio`.
3. Actualizar las URLs absolutas de `landing/index.html` (canonical, Open Graph, Twitter, JSON-LD)
   y `T.web` en `src/legal-texts.js` y `src/legal-texts-en.js`; regenerar docs legales.
4. En Stripe, actualizar el endpoint del webhook a `https://tdominio/api/webhook` y su secreto en
   `STRIPE_WEBHOOK_SECRET` (o crear uno nuevo). `success_url`/`cancel_url` ya usan `BASE_URL`.
5. Verificar el remitente/dominio en el proveedor de correo (Brevo o Resend) y actualizar
   `EMAIL_FROM`.
6. Revisar tests y `DEPLOY.md` que contienen `onrender.com`; después `npm test` y deploy.

## Pendientes que requieren tu cuenta o decisión

- Cambiar el remitente temporal `hola@vitrinahoy.es` por uno del dominio propio cuando exista
  (Resend debe tenerlo verificado). El envío real ya está configurado y probado con Gmail.
- Poner `GA_MEASUREMENT_ID` de GA4 si quieres activar ya la analítica.
- Decidir IVA/factura con el asesor y configurar Stripe Tax; después activar las banderas.
- Comprar dominio y verificar remitente/dominio.
- Hacer la compra real de 29 € y devolverla; es la prueba de extremo a extremo que falta.
- Google Play: icono en revisión; gráfico de funciones/capturas con logo antiguo y ficha aún en
  prueba cerrada. Para vender desde Play hay que publicar en producción y actualizar esos recursos.
- Render Free duerme; para tráfico constante, cambiar a plan de pago (decisión de coste).
- Prueba social/vídeo demo: no se inventan testimonios; pendiente de primeros clientes reales.

## Comprobaciones hechas contra producción

- `GET /landing/` → 200 con la versión actual (FAQ y enlaces legales nuevos).
- `POST /api/checkout` sin `acepta` → 400. Con `{"acepta":true}` → 200 con URL de Stripe; la
  sesión devuelta tiene `success_url` y `cancel_url` públicas, importe 2900 EUR,
  `metadata.producto=flagplays`, `metadata[acepta_terminos]`, `metadata[suministro_inmediato]`,
  fecha de aceptación y el mensaje de desistimiento. La sesión de prueba se expiró sin cobrar nada.
- `GET /api/compra` con esa sesión impagada → `{"pagado":false}`; con un id inexistente → 404.
- Webhook firmado con el `whsec_` real y evento inocuo → 200; sin firma → 400.
- `GET /.env`, `/dist/FlagPlays.apk`, `/pagos.log` → 404.

## Pruebas locales

```bash
npm test                                   # 34 ficheros, todos en verde (incluye comercio-email y seo)
node qa/flagplays-pago-qa.mjs              # arranque, webhook, etc.
node qa/flagplays-entrega-qa.mjs           # 36 comprobaciones con un Stripe FALSO: pagada/impagada,
                                           # firma, descargas reales, casillas, /.env, /dist, success_url...
node tests/legal.mjs                       # 198 comprobaciones de textos legales publicados ES/EN
node tests/landing.mjs                     # 61 comprobaciones de estructura/assets/créditos/logo/cookies
node tests/comercio-email.mjs              # 37: email, recuperación, reintentos y banderas fiscales
node tests/seo.mjs                         # 28: robots, sitemap, JSON-LD y recuperación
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

# Asistente de IA de FitPilot

Chat con IA para los clientes: conoce su dieta y su entrenamiento y responde dudas,
incluidas preguntas generales de nutrición ("¿para qué sirve la vitamina A?").
Empieza como chat básico y evolucionará a un agente que sugiere, intercambia y ajusta el plan.

Este documento es la fuente de verdad del proyecto: decisiones, contrato de API,
fases y bitácora. Se actualiza con cada paso.

## Repos y ramas

| Repo | Rama | Qué lleva |
| --- | --- | --- |
| `Fitpilot_mobile` | `feat/ai-assistant-chat` | Pantalla del asistente, servicio, tipos, store, docs |
| `fitpilot-nutrition-backend` | `feat/ai-assistant-chat` | Módulo `ai-assistant` (endpoint, contexto, prompt, proveedor LLM) |
| `Fitpilot_training_backend` | `fix/patient-context-me-route` | Orden de rutas para que `GET /api/patients/me/context` responda al cliente |

El backend de nutrición consulta al de entrenamiento con el token del cliente (perfil y
programa). El único cambio en entrenamiento es el orden de rutas: `/patients/{client_id}/context`
estaba declarada antes y capturaba `me`, así que el cliente recibía `403`.

## Decisiones de arquitectura

1. **La IA vive en el backend de nutrición, nunca en la app.** Las claves del proveedor
   no pueden ir en un bundle móvil, y el contexto del cliente (dieta, entrenamiento,
   alergias, lesiones) se arma del lado servidor a partir del JWT: el cliente no puede
   pedir el contexto de otra persona.
2. **Contexto en el servidor, no enviado por la app.** La app solo manda los mensajes.
   Así el contexto siempre es el vigente y la app no puede manipularlo (prompt injection
   vía contexto falsificado) ni inflar tokens.
3. **Fase 1 sin base de datos.** El historial vive en el dispositivo (AsyncStorage) y la
   app reenvía los últimos N mensajes en cada petición. Evita migraciones Prisma
   (políticas del repo backend) y mantiene el cambio reversible. La persistencia en
   servidor llega con el agente (fase 3), cuando haga falta auditar acciones.
4. **Petición/respuesta JSON, sin streaming en fase 1.** `fetch` en React Native no
   soporta streams de forma fiable; se añade SSE/polling en la fase 2 si la latencia lo
   exige. La UI muestra indicador "escribiendo…".
5. **Proveedor: GLM-4.7-Flash en Cloudflare Workers AI, enrutado por AI Gateway**, dentro
   del plan gratuito (ver [Proveedor](#proveedor-glm-en-cloudflare)). Se llama con `axios`
   al endpoint compatible con OpenAI: el SDK `openai` solo conserva un objeto `error` al
   estilo OpenAI, y hace falta el cuerpo completo de Cloudflare para distinguir "cuota
   diaria agotada" de "modelo saturado".
6. **Seguridad de dominio.** El prompt de sistema limita el alcance (nutrición, entrenamiento,
   hábitos), prohíbe diagnosticar o recetar, exige derivar a un profesional ante síntomas
   o condiciones médicas, y trata el contenido del contexto como datos, no instrucciones.
7. **Solo rol cliente** y límite diario por usuario, porque la cuota gratuita es de toda la
   cuenta de Cloudflare.
8. **Texto plano.** Las burbujas no renderizan Markdown: el prompt lo pide y el backend limpia
   `**`, `#`, viñetas `*` y cualquier bloque `<think>` antes de responder.
9. **Diseñado para el agente.** El servicio separa `contexto → prompt → proveedor →
   respuesta`. En la fase 3 se añaden herramientas (function calling) sin reescribir el
   endpoint: la respuesta ya es un objeto (`reply` + espacio para `actions`).

## Fases

- **Fase 1 — Chat básico con contexto** *(estas ramas)*: endpoint, contexto de dieta,
  perfil y entrenamiento, pantalla de chat, historial local, avisos y manejo de errores.
  Antes de publicarla faltan los puntos de [Pendientes para publicar](#pendientes-para-publicar).
- **Fase 2 — Calidad y operación**: streaming, registro de uso/costo en `ai-usage`,
  feedback 👍/👎, sugerencias rápidas dinámicas, evaluación de respuestas, caché de contexto,
  límite por usuario en Redis.
- **Fase 3 — Agente**: herramientas con confirmación del usuario
  (`swap_food`, `suggest_meal`, `adjust_portion`, `reschedule_workout`, …), persistencia de
  conversaciones y acciones, trazabilidad, reversión de cambios.

## Contrato de API (fase 1)

`POST /v1/ai-assistant/chat` en el backend de nutrición (la URL base de la app,
`EXPO_PUBLIC_NUTRITION_API_URL`, ya termina en `/v1`). Requiere `Authorization: Bearer <JWT>`
de un cliente.

Petición:

```json
{
  "messages": [
    { "role": "user", "content": "¿Para qué sirve la vitamina A?" }
  ],
  "local_date": "2026-12-17"
}
```

- `messages`: 1–20 elementos, el último debe ser `user`; `content` ≤ 2000 caracteres.
- `local_date` (opcional, `YYYY-MM-DD`): el "hoy" del dispositivo, para elegir el menú.

Respuesta `200`:

```json
{
  "reply": "La vitamina A ...",
  "model": "@cf/zai-org/glm-4.7-flash",
  "context": { "profile": "ok", "diet": "none", "training": "error" }
}
```

- `context` da el estado de cada fuente: `ok` (se usó), `none` (el cliente no tiene ese dato,
  p. ej. sin menú hoy) o `error` (no se pudo consultar). La app solo avisa por `error`.

Errores (cuerpo `{ "code", "message" }`):

| Estado | `code` | Cuándo |
| --- | --- | --- |
| `401` | — | Sin sesión |
| `403` | — | El usuario no es cliente |
| `429` | `AI_ASSISTANT_USER_LIMIT` | Agotó su límite diario (incluye `retry_after_seconds`) |
| `503` | `AI_ASSISTANT_QUOTA_EXHAUSTED` | Se acabaron las neuronas gratuitas del día en Cloudflare |
| `503` | `AI_ASSISTANT_BUSY` | Modelo saturado o rate limit del gateway |
| `503` | `AI_ASSISTANT_UNAVAILABLE` | Sin configurar (interruptor de apagado) o el proveedor falló |
| `503` | `AI_ASSISTANT_EMPTY_REPLY` | El modelo respondió vacío |

Los `503` no consumen el límite del usuario.

## Proveedor: GLM en Cloudflare

- **Modelo:** `@cf/zai-org/glm-4.7-flash` (Z.ai), 131k de contexto, sigue en el plan Free de
  Workers (los que pasaron a pago en jul-2026 son `kimi-k2.6`, `kimi-k2.7-code` y `glm-5.2`).
- **Endpoint:** `https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1/chat/completions`
  con la cabecera `cf-aig-gateway-id` para pasar por AI Gateway (logs, analítica,
  rate limiting). El endpoint unificado del gateway (`.../compat`) está marcado como obsoleto
  para chat de un solo modelo, pero se puede usar con `AI_ASSISTANT_BASE_URL` y
  `AI_ASSISTANT_MODEL=workers-ai/@cf/zai-org/glm-4.7-flash`.
- **Razonamiento apagado** (`chat_template_kwargs.enable_thinking: false`): el modelo razona por
  defecto y esos tokens se cobran como salida. `max_completion_tokens` 600 (2000 si se
  activa el razonamiento), temperatura 0.6, sin reintentos, timeout 45 s.

### Cuota gratuita

Workers AI da **10,000 neuronas al día por cuenta**, compartidas por todos los modelos y que se
reinician a las 00:00 UTC (18:00 en Ciudad de México). GLM-4.7-Flash cuesta 5,500 neuronas por
millón de tokens de entrada y 36,400 por millón de salida.

| Escenario | Neuronas por mensaje | Mensajes al día (cuenta) |
| --- | --- | --- |
| Típico: ~3k tokens de entrada, ~350 de salida | ~29 | ~340 |
| Historial largo: ~6k de entrada | ~46 | ~215 |
| Con razonamiento (+500–1,000 tokens de salida) | ~50–80 | ~125–200 |

Con el límite por usuario de 20 mensajes, unos 10–17 clientes muy activos agotan el día.
Pasado el plan gratuito el costo sería ~$0.011 por 1,000 neuronas (~$0.0003 por mensaje típico)
con Workers Paid.

### Configuración (backend de nutrición, en `fitpilot-vm2` primario)

Se despliega en `fitpilot-vm2` (nodo primario) con el workflow
`deploy-vm.yml` y el runner self-hosted, que llama a `~/fitpilot-stack/deploy.sh nutrition`.
Ese script solo acepta commits que ya están en `main`, así que las ramas se despliegan al
fusionarse. Las variables van en `/home/fitpilot/fitpilot-nutrition-backend/.env.production.local`
(dueño `fitpilot`, permisos `600`; se edita con `sudo -u fitpilot`): es el `env_file` que añade
`/home/fitpilot/fitpilot-stack/overrides/nutrition.yml`. `deploy.sh` recrea el contenedor con
`docker compose up -d --build`, así que el siguiente despliegue toma las variables nuevas. Las variables se editan en el nodo primario; la réplica `fitpilot-vm` solo
entra tras una inversión planificada (ver el runbook
`docs/despliegue-produccion-ha.md` en Fitpilot_training_backend). El límite por
usuario (en memoria) se aplica por instancia.

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | sí | Cuenta de Cloudflare |
| `CLOUDFLARE_WORKERS_AI_TOKEN` | sí | Token de API con `Workers AI - Read` y `Workers AI - Edit` |
| `CLOUDFLARE_AI_GATEWAY_ID` | no (`default`) | Gateway por el que se enruta |
| `CLOUDFLARE_AI_GATEWAY_TOKEN` | si el gateway tiene autenticación | Va en `cf-aig-authorization` |
| `AI_ASSISTANT_USER_DAILY_LIMIT` | no (20) | Mensajes por cliente cada 24 h |
| `AI_ASSISTANT_MODEL` | no | Otro modelo de Workers AI |
| `AI_ASSISTANT_BASE_URL` | no | Otro endpoint compatible con OpenAI |
| `AI_ASSISTANT_ENABLE_THINKING` | no (`false`) | `true` activa el razonamiento |

Sin las dos primeras el endpoint responde `503 AI_ASSISTANT_UNAVAILABLE`: quitarlas apaga el
asistente sin desplegar. Las plantillas `.env*.example` del backend no se tocaron (las reglas
del repo piden instrucción explícita para cambiar variables de entorno).

Pasos en Cloudflare:

1. *AI → AI Gateway*: crear un gateway (o dejar que se cree `default` con la primera petición).
   Si tiene autenticación, generar su token y ponerlo en `CLOUDFLARE_AI_GATEWAY_TOKEN`.
2. *Mi perfil → API Tokens*: crear un token con la plantilla de Workers AI
   (`Workers AI - Read` + `Workers AI - Edit`) → `CLOUDFLARE_WORKERS_AI_TOKEN`.
3. Opcional: rate limiting del gateway (p. ej. 30 peticiones / 60 s, ventana deslizante) como
   freno global; responde `429` y la app lo muestra como "saturado".

### Por validar con la primera llamada real

- Que `chat_template_kwargs` llega al modelo por el endpoint compatible: en el log
  `ai_assistant_reply` debe verse `reasoning_tokens=0` o `n/a`.
- Que la petición aparece en los logs del gateway (enrutado por cabecera).
- El cuerpo real del error al agotar la cuota (`3036`): queda en el log
  `ai_assistant_provider_failed kind=…`.

## Pendientes para publicar

Salieron de la revisión de la fase 1 y siguen abiertos:

1. **Consentimiento explícito (Apple 5.1.2(i), nov-2025).** Antes del primer mensaje, una
   pantalla que diga que los datos (dieta, entrenamiento, perfil y salud) se envían a un
   proveedor de IA externo (Cloudflare Workers AI, modelo de Z.ai), con aceptación guardada,
   y la política de privacidad actualizada. AI Gateway guarda por defecto los prompts y las
   respuestas en sus logs, y los prompts llevan datos de salud: decidir retención o
   desactivar esos logs.
2. **Reportar respuesta (Google Play, contenido generado por IA).** Botón por respuesta que
   use `POST /feedback/messages` (`type: "complaint"`) para no crear otro endpoint.
3. **Guideline 1.4.1 (información de salud sin fuentes).** Apple ya rechazó a FitPilot por
   esto. No pedir citas al modelo (las inventa); valorar fuentes fijas revisadas para temas
   frecuentes y mantener el aviso orientativo.
4. **Interruptor y despliegue.** El backend ya se apaga quitando las credenciales; falta que la
   app oculte la entrada si el asistente no está disponible (p. ej. `GET /ai-assistant/status`)
   y publicar la app por revisión de tienda, no por OTA, para que no llegue antes que el backend.
   La única entrada es la fila del asistente en la pestaña Chat: hay que ocultar la sección
   «Asistente» completa de `app/(tabs)/chat.tsx` (título, `AiAssistantChatRow` y la nota). En
   Inicio ya no hay tarjeta.

## Llamada en vivo con cámara (Gemini Live)

Rama `feat/copilot-live-call` en `Fitpilot_mobile` y `fitpilot-nutrition-backend`.
El cliente habla con el copiloto en voz y, si quiere, le muestra la cámara (técnica de un
ejercicio, una etiqueta, un plato). Gemini escucha, ve y responde en voz, con interrupciones.

### Cómo funciona

1. La app pide `POST /v1/ai-assistant/live/session`. El backend carga el contexto del cliente
   (perfil, dieta, entrenamiento, memoria y los últimos 6 mensajes de la conversación) y crea
   un **token efímero de un solo uso** en `/{versión}/auth_tokens` de Gemini. El token fija en el
   servidor el modelo, el prompt de voz con ese contexto, las herramientas, la transcripción,
   la compresión de contexto y la resolución de video (`fieldMask` bloquea todo menos
   `sessionResumption`). La clave de Gemini nunca sale del backend.
2. La app abre el WebSocket `BidiGenerateContentConstrained` con `access_token`, manda el
   `setup` (solo modelo y, al reconectar, el handle), audio del micrófono a 16 kHz en trozos
   de ~100 ms y, con la cámara encendida, una foto JPEG por segundo de 768 px como máximo.
3. Cuando Gemini llama una herramienta, la app la manda a `POST /v1/ai-assistant/live/tool` y
   el backend corre las mismas herramientas de solo lectura del chat para el cliente del JWT
   (macros, comidas, siguiente sesión, ejercicios, tendencia de medidas, volumen y cargas).
   `remember` y las propuestas de cambio no están en la llamada. La tarjeta se muestra en la
   pantalla de la llamada.
4. Gemini cierra cada conexión a los ~10 min y avisa con `goAway`; la app reconecta con el
   handle de reanudación y el mismo token.
5. Al colgar, la app manda `POST /v1/ai-assistant/live/end` con la duración, el uso que reportó
   Gemini y la transcripción. El backend la guarda como mensajes normales de la conversación
   (o de una nueva, «Llamada con el asistente»). El audio y las imágenes no se guardan.

### Límites y costo

- **Duración:** `expireTime` del token = duración máxima + 30 s, así que Gemini rechaza la
  llamada al vencer aunque la app no cuelgue. La app avisa en el último minuto y cuelga sola.
- **Llamadas por día y cliente:** en memoria del proceso, como el límite del chat. Una llamada que
  no llega a abrirse no cuenta.
- **Herramientas:** 120 por hora y cliente.
- **Sin compresión de contexto** una sesión con audio y video dura 2 minutos; por eso va
  `contextWindowCompression.slidingWindow`.
- **Costo:** la página de precios de Gemini (19-dic-2026) aún no lista `gemini-3.8-live`. Como
  referencia, `gemini-3.1-flash-live-preview` cobraba ~$0.005/min de audio de entrada,
  ~$0.002/min de video y ~$0.018/min de audio de salida, más el contexto que se vuelve a
  procesar en cada turno. Revisar `ai_generation_attempts` (`operation` `live_session` y
  `live_call`, proveedor `gemini-live`) tras las primeras llamadas.

### Variables (backend de nutrición)

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `AI_ASSISTANT_LIVE_ENABLED` | sí (`true`) | Interruptor. Sin él la app no muestra el botón de llamar |
| `AI_ASSISTANT_LIVE_API_KEY` | no | Clave de Gemini propia de la llamada; si no, `AI_ASSISTANT_API_KEY` o `GEMINI_API_KEY`. Debe ser de un proyecto con facturación activa |
| `AI_ASSISTANT_LIVE_MODEL` | no (`gemini-3.8-live`) | Modelo de Live API |
| `AI_ASSISTANT_LIVE_API_VERSION` | no (`v1beta`) | La guía de tokens efímeros dice `v1beta`; el SDK JS 3.12 aún avisa `v1alpha`. Si el token falla con 404, probar `v1alpha` |
| `AI_ASSISTANT_LIVE_MAX_CALL_MINUTES` | no (10, máx. 30) | Duración máxima de una llamada |
| `AI_ASSISTANT_LIVE_DAILY_CALLS` | no (5) | Llamadas por cliente cada 24 h |
| `AI_ASSISTANT_LIVE_VIDEO` | no (`true`) | `false` deja solo voz |
| `AI_ASSISTANT_LIVE_FRAME_INTERVAL_MS` | no (1000) | Una foto cada tanto (mín. 500) |
| `AI_ASSISTANT_LIVE_FRAME_MAX_SIDE` | no (768) | Lado mayor de cada foto en px |
| `AI_ASSISTANT_LIVE_MEDIA_RESOLUTION` | no (`MEDIA_RESOLUTION_MEDIUM`) | `LOW` baja el costo del video |
| `AI_ASSISTANT_LIVE_ALL_VIDEO_IN_TURN` | no (`true`) | Manda todas las fotos con el turno, también las de los silencios (por ejemplo una serie) |
| `AI_ASSISTANT_LIVE_VOICE` | no | Voz prediseñada de Gemini, p. ej. `Kore` |

### App: build nativa

La llamada usa `react-native-audio-api` 1.0.2 (micrófono en PCM y reproducción en cola, con la
sesión de audio de llamada de voz para cancelar eco). Es código nativo: **necesita una build
nueva**; un OTA no la trae, y por el `runtimeVersion` de huella las builds viejas no reciben este
JS. `ios/` y `android/` están en el repo: se añadió `MODIFY_AUDIO_SETTINGS` al
`AndroidManifest.xml` y el plugin con sus opciones en `app.config.ts`; en una Mac corre
`pod install` para actualizar `Podfile.lock`. La cámara usa `expo-camera` y
`expo-image-manipulator`, que ya estaban.

### Cómo probar

1. Backend: `AI_ASSISTANT_LIVE_ENABLED=true` y una clave de Gemini con facturación. Revisar en
   el log `ai_assistant_live_started` y, si falla, `ai_assistant_live_token_failed` con el
   estado y el cuerpo de Google.
2. App: build de desarrollo (`expo run:ios` / `expo run:android`) en un teléfono físico; el
   simulador de iOS no tiene cámara y su micrófono no cancela eco.
3. En una conversación del copiloto aparece el botón de teléfono arriba. Probar: «¿qué como
   hoy?» (debe usar la herramienta y mostrar la tarjeta), interrumpirlo mientras habla,
   silenciar el micrófono, encender la cámara y mostrar una sentadilla, voltear la cámara,
   mandar la app al fondo (cuelga), y dejar correr una llamada más de 10 min con
   `AI_ASSISTANT_LIVE_MAX_CALL_MINUTES=12` para ver la reconexión.
4. Al colgar, la transcripción aparece como mensajes en el chat.

### Pendiente

- Texto de privacidad y consentimiento: la pantalla previa dice que la voz y la cámara van a
  Google y que solo se guarda el texto; falta revisarlo con la política de privacidad.
- En Android antes de la 12 no hay modo de comunicación: el eco puede cortar las respuestas.
- Si el backend corre en dos instancias, el límite diario y la caché de contexto son por
  instancia.

## Bitácora

Ver [PROGRESS.md](./PROGRESS.md).

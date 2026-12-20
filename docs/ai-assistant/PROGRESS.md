# Bitácora — Asistente de IA

## 2026-12-17 · Descubrimiento y diseño

- Revisados los tres repos. Hallazgos que condicionan el diseño:
  - Ya existe un chat en la app (`app/(tabs)/chat.tsx`, `src/services/chat.ts`) pero es
    **cliente ↔ profesional** (conversaciones, sockets, canales). El asistente de IA es una
    pantalla aparte para no mezclar modelos ni riesgos.
  - El backend de nutrición (NestJS) ya tiene `openai` instalado, claves de proveedores,
    módulo `ai-usage` y `client-context`/`SharedPatientContextService`, que ya trae
    metas, lesiones, alergias y objetivos de macros desde el backend de entrenamiento.
  - `MenusService.getClientDailyMenu(clientId, date)` entrega la dieta del día.
  - Reglas del repo backend: no correr tests/Prisma/migraciones sin petición explícita.
    Por eso la fase 1 no toca el esquema.
- Ramas creadas: `feat/ai-assistant-chat` en `Fitpilot_mobile` y `fitpilot-nutrition-backend`.
- Documentadas decisiones y contrato en [README.md](./README.md).

## 2026-12-17 · Fase 1 implementada (código completo, pendiente de prueba end-to-end)

### Backend — `fitpilot-nutrition-backend` · rama `feat/ai-assistant-chat` (commit `f7b8f19`)

- Módulo `src/ai-assistant/` registrado en `AppModule`:
  - `POST /ai-assistant/chat` (JWT, solo rol cliente).
  - `ai-assistant.context.ts`: resúmenes puros y tolerantes a formas inesperadas
    (perfil/metas/alergias/lesiones, menú de hoy en formato *menu view v2*, programa y
    adherencia de entrenamiento) + `buildSystemPrompt` con alcance, reglas de seguridad y
    aviso de que el contexto son datos.
  - `ai-assistant.service.ts`: carga las tres fuentes en paralelo y **falla abierto** (si una
    cae, la respuesta sale sin ella y `context` lo indica); llama a OpenAI
    (`max_completion_tokens: 700`, timeout 45 s).
  - `ai-assistant.rate-limiter.ts`: 40 mensajes/hora/usuario en memoria → `429`.
  - Pruebas escritas en `ai-assistant.context.spec.ts` (resúmenes, prompt, limitador).
- Verificado: `eslint` limpio y `tsc` sin errores en el módulo.
- **No corrí tests, Prisma ni migraciones** (política del repo). Los errores de `tsc` que
  aparecen en todo el repo son de `test/*.e2e-spec.ts` por el cliente Prisma sin generar; no
  son de este cambio.

### App — `Fitpilot_mobile` · rama `feat/ai-assistant-chat`

- `app/ai-assistant.tsx`: pantalla (encabezado, aviso orientativo, sugerencias iniciales,
  burbujas, "Escribiendo…", error con *Reintentar*, aviso si faltó contexto, borrar chat).
- `src/store/aiAssistantStore.ts` (zustand): hidrata por usuario, envía, reintenta, limpia;
  un contador de época evita que una respuesta tardía caiga en otra conversación.
- `src/services/aiAssistant.ts`: llamada al endpoint (timeout 60 s) e historial local por
  usuario bajo `fitpilot:cache:` para que el logout lo borre con los demás cachés.
- `src/utils/aiAssistant.ts` + test: ventana de 20 mensajes, truncado a 2000, saneado de lo
  persistido. Ids únicos por mensaje.
- Entrada: tarjeta "Pregunta al asistente" en Inicio (`AiAssistantEntryCard`).
- Verificado: `tsc`, `eslint`, 135 pruebas de Vitest y chequeo de codificación en verde.
- **No probado en simulador/dispositivo ni contra el backend real** todavía.

### Para ponerlo en marcha

1. Backend: `OPENAI_API_KEY` ya existe en el entorno; opcional `AI_ASSISTANT_MODEL`
   (por defecto `gpt-4.1-mini`) y `TRAINING_API_URL` (ya usado por client-context).
2. Desplegar la rama del backend; luego correr la app apuntando a ese backend.

### Riesgos / puntos a validar

- Forma real de los ítems del menú: el resumen usa nombres de campo defensivos
  (`name`, `foods.name`, `recipe.title`, `portion_detail`…). Hay que revisar con un cliente
  real que el bloque "Dieta de hoy" salga con alimentos y porciones; si no, ajustar
  `describeMenuItem`.
- "Hoy" usa `local_date` enviado por la app (zona del dispositivo).
- El límite de uso es por proceso; con varias instancias se multiplica. Pasar a Redis en
  fase 2.
- Aún no se registra costo/uso en `ai-usage` (su `feature` es un enum de 3 valores y
  ampliarlo requiere revisar migración): fase 2.

### Siguiente

- Probar end-to-end con una cuenta de prueba; revisar calidad de respuestas con un set
  de preguntas (generales, sobre su dieta, sobre su rutina, fuera de alcance, médicas).
- Fase 2: streaming, uso/costo, feedback 👍/👎.

## 2026-12-17 · Revisión de la fase 1 y cambio a GLM en Cloudflare

### Revisión (Opus) del trabajo de la fase 1

Hallazgos verificados en código:

1. **La dieta nunca llegaba al prompt.** `getClientDailyMenu` devuelve un objeto (o `null`) y
   `summarizeDailyMenus` exigía un arreglo; el test pasaba porque usaba un arreglo.
2. **El perfil nunca llegaba.** `/api/patients/{id}/context` exige rol TRAINER, y
   `/api/patients/me/context` estaba tapada por esa misma ruta (declarada antes, captura `me`):
   el cliente recibía `403` en las dos.
3. **Fallos silenciosos:** se registraban con `debug`.
4. Falta el consentimiento explícito para IA de terceros (Apple 5.1.2(i)).
5. Falta reportar respuestas de IA (Google Play).
6. Riesgo de la guideline 1.4.1 (información de salud sin fuentes).
7. En Android el teclado podía tapar el compositor (`behavior` indefinido con edge-to-edge).
8. El aviso "No pude consultar tu dieta" salía también cuando el cliente no tenía menú.
9. El Markdown del modelo (`**`) se veía crudo en las burbujas.
10. No hay interruptor en la app; una OTA podría llegar antes que el backend.

Menores: reintentos del SDK que sumaban más que el timeout de la app, recetas sin agrupar,
README con `context.profile` y `Retry-After` que no existían.

### Corregido

- **Backend de nutrición** (`feat/ai-assistant-chat`, commit `2d18853`):
  - 1: el resumen acepta un menú o una lista, usa la lista con `recipe_summary`
    (`menu_items_menu_items_menu_meal_idTomenu_meals`) y agrupa ingredientes por receta
    (solo filas con `recipe_id`; ignora las recetas *inferidas*).
  - 2: el perfil se pide a `/api/patients/me/context` (`getOwnPatientContext`).
  - 3 y 8: cada fuente devuelve `ok` / `none` / `error`, los fallos se registran con `warn`
    y el prompt distingue "no tiene datos" de "no se pudo consultar".
  - 9: regla de texto plano en el prompt y limpieza de Markdown y `<think>` en la respuesta.
- **Backend de entrenamiento** (`fix/patient-context-me-route`, commit `9cc0253`): la ruta
  `me` se declara antes que `{client_id}`; un test fija el orden.
- **App** (`feat/ai-assistant-chat`):
  - 7: `KeyboardAvoidingView` con `'height'` en Android, como el chat con el profesional.
  - 8: `describeUnavailableContext` solo nombra las fuentes en `error`.
  - Errores por `code` en `describeAiAssistantError` (límite del usuario, cuota diaria,
    saturado), ahora en `src/utils/aiAssistant.ts` con pruebas.

Quedan abiertos 4, 5, 6 y 10: ver *Pendientes para publicar* en [README.md](./README.md).

### Cambio de proveedor: GLM-4.7-Flash en Workers AI vía AI Gateway

- Investigación en la documentación de Cloudflare: el modelo sigue en el plan Free; cuota de
  10,000 neuronas/día por cuenta (00:00 UTC); error `3036` (HTTP 429) al agotarla y `3040`
  (429) por capacidad; el endpoint `/compat` del gateway está marcado como obsoleto para
  chat de un modelo, así que se usa `/ai/v1/chat/completions` de Workers AI con
  `cf-aig-gateway-id`.
- `ai-assistant.provider.ts`: configuración desde variables de entorno (sin ellas, `503`),
  cuerpo con razonamiento apagado, clasificación de errores y límite diario por usuario
  (20 por defecto; los fallos del proveedor devuelven el mensaje al cupo).
- Cálculo de capacidad y pasos de configuración en [README.md](./README.md#proveedor-glm-en-cloudflare).

### Verificado

- Nutrición: `eslint` limpio y `tsc` sin errores en `src/ai-assistant` y
  `shared-patient-context.service.ts`. El resto del repo da errores de `tsc` porque el
  cliente Prisma no está generado en esta copia (`generated/` no existe); no son de este cambio.
  **No corrí tests, `prisma generate`, `db push`/`db pull` ni migraciones.** Las pruebas
  nuevas (`ai-assistant.context.spec.ts`, `ai-assistant.provider.spec.ts`) están escritas y
  revisadas a mano, sin ejecutar.
- Entrenamiento: `py_compile` del router y del test. El test no se ejecutó: no hay entorno de
  Python con las dependencias en esta máquina.
- App: `tsc`, `eslint`, 138 pruebas de Vitest y chequeo de codificación en verde.
- Nada probado todavía contra Cloudflare ni en simulador.

### Siguiente

- Configurar Cloudflare y las variables en el stack de `fitpilot-vm` (ya no se usa Coolify);
  fusionar a `main` para desplegar los dos backends (`deploy.sh` solo acepta `main`); probar con una
  cuenta de cliente y revisar los puntos de *Por validar con la primera llamada real*.
- Resolver los pendientes para publicar (consentimiento, reportar, fuentes, interruptor).

## 2026-12-17 · Entrada del asistente en la pestaña Chat

La tarjeta de Inicio quedaba debajo del entrenamiento y casi no se veía. La entrada pasa a ser
la primera fila de la pestaña Chat, separada del equipo humano.

### App — `Fitpilot_mobile` · rama `feat/ai-assistant-chat-tab` (base `feat/ai-assistant-chat`)

- `src/components/ai-assistant/AiAssistantChatRow.tsx`: fila «Asistente FitPilot» con el ícono
  de la tarjeta anterior (`sparkles-outline`, violeta). Subtítulo: el último mensaje con texto
  o «Pregúntale sobre tu dieta o tu entrenamiento». Hidrata el historial con
  `hydrate(userId)`, como la pantalla, y solo muestra el de la cuenta activa. Sin contador de
  no leídos.
- `src/utils/aiAssistant.ts`: `describeAiAssistantPreview` (una línea, máx. 120 caracteres),
  con pruebas.
- `app/(tabs)/chat.tsx`, solo en la lista:
  - Sección «Asistente» (fila + «Respuestas automáticas con IA. Tu equipo no ve esta
    conversación.») y sección «Tu equipo» con las filas de siempre. «TU EQUIPO» deja el
    encabezado y pasa a titular esa sección; subtítulo: «Tu equipo y el asistente, en un solo
    lugar.».
  - La fila del asistente se ve mientras cargan las conversaciones y cuando no hay ninguna. El
    estado vacío solo habla de profesionales («Sin conversaciones con tu equipo»).
  - Con una sola conversación, la pestaña la abre sola al enfocarse. Al volver del asistente ya
    no lo hace: se ve la lista. Al entrar desde otra pestaña sigue abriéndose como antes.
- Inicio: se quitó `AiAssistantEntryCard` (uso, export y archivo).
- El asistente sigue en su propia pantalla (`/ai-assistant`); nunca responde dentro de una
  conversación con un profesional.

### Verificado

- `tsc --noEmit`, `eslint` en los archivos tocados, 151 pruebas de Vitest + 17 de Node y
  `check:text-encoding` en verde.
- Sin simulador en la nube: los pasos de prueba en iOS están en el PR.

### Siguiente

- Interruptor remoto: ocultar la sección «Asistente» de Chat si `GET /ai-assistant/status` dice
  que no está disponible.
- Fase 2: pasar la pregunta al profesional y accesos desde Dieta y Entreno.

## 2026-12-17 · Prueba en simulador con el stack local y correcciones

Stack local: app en el simulador (iPhone 18 Pro) contra los dos backends en `localhost` y
la base `fitpilot_dev`, con una cuenta de cliente real iniciada por el usuario.

### Probado

- Funciona: tarjeta en Inicio, pantalla vacía con sugerencias, streaming con efecto de
  escritura, teclado, historial que sobrevive a relanzar la app, borrar conversación con
  confirmación, personalización con el perfil (objetivos, alergias) y, sin menú hoy, el
  asistente lo dice en vez de inventarlo.
- Fallos encontrados:
  1. **Contexto de entrenamiento.** Se armaba con 7 días desde `initial_focused_date_key`
     (hoy) y una línea de adherencia sin periodo. La cuenta probada va atrasada: su plan
     acaba en octubre y la app dice «Te espera Pecho-triceps · Atrasada 10 oct». Al modelo
     le llegaban 7 días vacíos: inventó una semana de lunes a viernes, «descansa hoy y
     mañana», y atribuyó a «la semana pasada» las 5 sesiones atrasadas, que eran del total.
  2. **Aviso `The stream is not in a state that permits close`** en cada respuesta con
     streaming. La app cancelaba el lector al recibir `done`; el servidor cierra justo
     después, y en expo 54 `didComplete` llama `controller.close()` sin mirar si el stream ya
     se canceló.
  3. **Calidad de las respuestas** (sin corregir): betabel como fuente de vitamina A, «vital
     para la síntesis proteica», personalización forzada. Va con el pendiente de la guía
     1.4.1 de Apple.
  4. **Cuota de Workers AI agotada** (429, `kind=quota`) después de 15 respuestas registradas
     en el backend local (~16k tokens de entrada y ~1.7k de salida: ~150 neuronas según la
     tabla del README). Lo demás del día vino de otro uso de la cuenta, o la tabla está mal:
     revisar el panel de Workers AI antes de fiarse de la estimación de capacidad.

### Corregido

- **Backend** (`ai-assistant.context.ts`): `summarizeTraining(bootstrap, today)` usa la fecha
  local del cliente y la misma cola que la app (la primera sesión no completada, en orden de
  calendario). Da la siguiente sesión con su fecha original y días de retraso, las 4
  siguientes, el progreso del programa y del microciclo, el atraso total desde el inicio, la
  última sesión completada, el calendario del plan de lunes a domingo (una línea si la semana
  no tiene nada) y lo que entrenó esta semana. Todas las fechas llevan el día de la semana,
  también «Fecha de hoy». Nueva sección del prompt: «Cómo leer su entrenamiento».
- **App** (`src/services/aiAssistant.ts`): tras el último evento (`done` o `error`) se suelta
  el lector en vez de cancelarlo; `cancel()` queda para salidas tempranas (abort, timeout,
  conexión rota).
- **App**: la sugerencia «¿Para qué sirve la vitamina A?» pasa a «¿Qué pido si hoy como fuera
  de casa?». No se eligió una de intercambios porque la app ya los tiene en la dieta.

### Verificado

- Backend: `eslint` y `tsc` limpios en `src/ai-assistant`; salida de `summarizeTraining`
  revisada con datos equivalentes a la cuenta probada. `ai-assistant.context.spec.ts`
  actualizado, sin ejecutar (regla del repo).
- App: `tsc`, `eslint` y `npm test` (146 de Vitest y 17 de `node --test`).
- Simulador: tras recargar, una respuesta que terminó en `error` (la cuota) no mostró el
  aviso y Metro no registró ningún «permits close»; antes había uno por respuesta (6).
- Pendiente para cuando se reinicie la cuota (00:00 UTC): la respuesta real del modelo con
  el nuevo contexto de entrenamiento y una respuesta `done` completa sin aviso.

## 2026-12-19 · Llamada en vivo con cámara (Gemini Live)

- Backend (`feat/copilot-live-call`): `GET /ai-assistant/live/status`, `POST /session` (token
  efímero de un uso con el setup fijado en el servidor), `POST /tool` (herramientas de solo
  lectura del chat) y `POST /end` (uso y transcripción a la conversación). Apagado salvo
  `AI_ASSISTANT_LIVE_ENABLED=true`. Sin cambios de esquema ni migraciones.
- App (`feat/copilot-live-call`): pantalla `app/ai-assistant/call.tsx`, botón de teléfono en
  el chat del copiloto, conexión WebSocket con reconexión por `goAway`, micrófono y bocina con
  `react-native-audio-api` (build nativa nueva), una foto por segundo de `expo-camera`.
- Modelo: `gemini-3.8-live`. `gemini-3.1-flash-live-preview` tenía su retiro más temprano el
  17-nov-2026 según la tabla de deprecaciones de Google.
- Detalle y variables en [README.md](./README.md#llamada-en-vivo-con-cámara-gemini-live).

## 2026-12-20 · Permiso del copiloto en el onboarding

Rama `feat/copilot-onboarding` (app) y `feat/copilot-consent-onboarding` (backend).

### Flujo desde la instalación

`index` → `login`/`register` → `onboarding` (6 pasos) → `health-setup` (Salud conectada) →
**`copilot-setup` (nuevo)** → pestañas. Cada paso ya hecho en este teléfono se salta.

### Qué se agregó

- **Backend:** tabla `ai_assistant_consents` (migración `20261220190000`), `GET /ai-assistant/status`
  (`available`, `provider`, `consent`) y `PUT /ai-assistant/consent`. `POST /chat` y `/chat/stream`
  responden `403 AI_ASSISTANT_CONSENT_REQUIRED` sin un permiso vigente.
- **App:** pantalla `copilot-setup` al final del onboarding con el texto del permiso (borrador
  pendiente de revisión legal), casilla sin marcar y, si conectó Salud, los grupos de salud
  opcionales. «Ahora no» sigue a la app. La puerta de `/ai-assistant` pide el permiso si falta y
  dice si el asistente está apagado. Nueva pantalla `ai-assistant/privacy` para ver y retirar.
- Sin respuesta de `/status` (backend viejo o sin conexión) la app no detiene al cliente.

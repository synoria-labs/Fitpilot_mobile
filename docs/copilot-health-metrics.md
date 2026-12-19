# Copiloto: datos de salud con permiso

La app ya lee Apple Salud y Health Connect con el módulo nativo
`modules/fitpilot-health` y sube resúmenes diarios al backend. Este cambio no
toca código nativo: solo deja que el cliente autorice al copiloto a leer
algunos de esos resúmenes. Se puede publicar por OTA.

## Qué cambia

- Pantalla `app/ai-assistant/health.tsx` («Datos de salud»), desde la lista
  de conversaciones del asistente. Tres grupos apagados por defecto:
  actividad, sueño y corazón. Activar uno pide confirmar en un diálogo que
  dice que un resumen se envía a Google (Gemini). Apagar es inmediato y borra
  del teléfono la copia guardada de los mensajes, que vuelven del servidor
  sin las tarjetas de salud.
- Tarjeta `health_trend@1` (`HealthTrendCard`): promedio al día, línea y
  días con datos. Abre Salud conectada.
- El texto del permiso tiene versión (`AI_ASSISTANT_HEALTH_CONSENT_VERSION`).
  Si el backend pide una versión más nueva, la app deja apagar grupos pero no
  encenderlos hasta actualizarse.

## Probarlo

1. Backend con la rama `feat/copilot-health-metrics` y su migración.
2. Cuenta de cliente con Salud conectada sincronizada.
3. Asistente > «Datos de salud que puede leer» > activar Actividad.
4. Preguntar «¿cuántos pasos he dado estas dos semanas?»: sale la tarjeta.
5. Preguntar por el sueño sin permiso: debe decir que no tiene acceso y
   dónde activarlo, sin inventar datos.
6. Apagar Actividad y abrir la conversación: la tarjeta ya no está.

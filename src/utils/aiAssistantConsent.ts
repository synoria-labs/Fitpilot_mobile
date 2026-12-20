/**
 * The client's consent to use the copilot at all, asked once at the end of
 * onboarding (or the first time they open the assistant) and again when the
 * text changes. The text is versioned like the health consent: the backend
 * only accepts a grant for the version it knows, and stops every question
 * without one (AI_ASSISTANT_CONSENT_REQUIRED).
 *
 * Draft wording from «Textos de privacidad de FitPilot 2.0». It is pending
 * review by FitPilot and a lawyer: any change to what it says goes with a
 * new version here and in the backend.
 */

import type { ApiError } from '../types';

export const AI_ASSISTANT_CONSENT_VERSION = 1;

export type AiAssistantConsentState = {
  textVersion: number;
  granted: boolean;
  grantedAt: string | null;
};

export type AiAssistantStatus = {
  /** A provider is configured on the server; without one the copilot is off. */
  available: boolean;
  provider: string | null;
  consent: AiAssistantConsentState;
};

export const AI_ASSISTANT_CONSENT_TEXT = {
  title: 'Antes de usar el asistente',
  intro:
    'El asistente de FitPilot usa inteligencia artificial para responder tus preguntas sobre alimentación, entrenamiento y descanso. Para darte respuestas que te sirvan, usa datos que ya están en FitPilot.',
  dataTitle: 'Qué datos usa',
  data: [
    'Tu nombre (sin apellidos), edad, fecha de nacimiento y sexo.',
    'Tu plan de alimentación y de entrenamiento, y tu progreso.',
    'Tus medidas corporales: peso, estatura, composición, perímetros, pliegues y diámetros.',
    'Las alergias, lesiones y condiciones médicas que tú o tu profesional registraron.',
    'Lo que le escribes en la conversación.',
  ],
  recipientTitle: 'A quién se envían',
  recipient:
    'Para responderte, estos datos se envían a Google (Gemini), el proveedor de IA que usa FitPilot. No enviamos tus apellidos, tu correo ni tu teléfono. Google los procesa por cuenta de FitPilot para generar la respuesta.',
  controlTitle: 'Tu control',
  control: [
    'Tu profesional no ve tus conversaciones, salvo que decidas compartirlas.',
    'Tus conversaciones se guardan hasta que las borres.',
    'Los datos de Apple Salud o Health Connect tienen su propio permiso, aparte.',
    'Puedes retirar este permiso cuando quieras en Asistente > Privacidad. Si lo retiras, el asistente deja de funcionar para ti y tus datos siguen en FitPilot como antes.',
    'Las respuestas son orientativas y no sustituyen a tu profesional ni a tu médico.',
  ],
  checkbox:
    'Doy mi consentimiento expreso para que FitPilot envíe estos datos, incluidos mis datos de salud, a Google (Gemini) para que el asistente me responda. Leí el aviso de privacidad.',
  privacyLink: 'Ver aviso de privacidad',
  accept: 'Aceptar y continuar',
  later: 'Ahora no',
} as const;

export const AI_ASSISTANT_PRIVACY_URL = 'https://pro.fitpilot.fit/es/privacy';

const toConsentState = (value: unknown): AiAssistantConsentState | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { text_version?: unknown; granted?: unknown; granted_at?: unknown };
  if (typeof raw.text_version !== 'number') return null;
  return {
    textVersion: raw.text_version,
    // A grant of another text does not count: the client must see this one.
    granted: raw.granted === true && raw.text_version === AI_ASSISTANT_CONSENT_VERSION,
    grantedAt: typeof raw.granted_at === 'string' ? raw.granted_at : null,
  };
};

/** The backend's GET /ai-assistant/status, checked; null when it is not one. */
export const toAiAssistantStatus = (value: unknown): AiAssistantStatus | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { available?: unknown; provider?: unknown; consent?: unknown };
  const consent = toConsentState(raw.consent);
  if (typeof raw.available !== 'boolean' || !consent) return null;
  return {
    available: raw.available,
    provider: typeof raw.provider === 'string' ? raw.provider : null,
    consent,
  };
};

/** The answer to PUT /ai-assistant/consent, checked. */
export const toAiAssistantConsentState = toConsentState;

/** The app's text is older than the backend's: it must not grant with it. */
export const isAiAssistantConsentTextOutdated = (consent: AiAssistantConsentState) =>
  consent.textVersion !== AI_ASSISTANT_CONSENT_VERSION;

/** The backend stopped a question because the consent is missing. */
export const isAiAssistantConsentRequiredError = (error: ApiError | null | undefined) =>
  error?.code === 'AI_ASSISTANT_CONSENT_REQUIRED';

/**
 * Whether the onboarding should show the copilot step: only when the copilot
 * is on and the client has not accepted the current text. Null status (an
 * older backend without /status, or no connection) never holds the client.
 */
export const shouldOfferAiAssistantSetup = (status: AiAssistantStatus | null) =>
  Boolean(status && status.available && !status.consent.granted);

/**
 * What the client lets the copilot read of their health metrics, and the
 * words the consent screen shows. The text is versioned: the backend only
 * accepts a grant for the version it knows, so when this text says
 * something new (another AI provider, another metric) both sides bump it
 * and the client is asked again.
 */

export const AI_ASSISTANT_HEALTH_CONSENT_VERSION = 1;

export type AiAssistantHealthCategory = 'activity' | 'sleep' | 'heart';

export type AiAssistantHealthConsent = {
  textVersion: number;
  categories: Array<{
    category: AiAssistantHealthCategory;
    granted: boolean;
    grantedAt: string | null;
  }>;
  hasHealthData: boolean;
};

export const AI_ASSISTANT_HEALTH_CATEGORIES: ReadonlyArray<{
  category: AiAssistantHealthCategory;
  title: string;
  detail: string;
  /** Used in the confirmation: "¿Dejar que el asistente lea tu actividad?". */
  object: string;
}> = [
  {
    category: 'activity',
    title: 'Actividad',
    detail: 'Pasos, energía activa, minutos de ejercicio y gasto total de energía.',
    object: 'tu actividad',
  },
  {
    category: 'sleep',
    title: 'Sueño',
    detail: 'Horas dormidas y eficiencia del sueño.',
    object: 'tu sueño',
  },
  {
    category: 'heart',
    title: 'Corazón',
    detail: 'Frecuencia cardiaca en reposo y variabilidad de la frecuencia cardiaca.',
    object: 'tus datos del corazón',
  },
];

/** Name of the phone's health store, as the client knows it. */
export const healthStoreName = (os: string) => (os === 'ios' ? 'Apple Salud' : 'Health Connect');

/**
 * The consent text, version 1. It names the AI provider because the client
 * must know who receives the data before allowing it.
 */
export const describeAiAssistantHealthConsent = (os: string) => ({
  intro: `Puedes dejar que el asistente lea algunas métricas que FitPilot ya sincroniza desde ${healthStoreName(os)}, para que sus recomendaciones tomen en cuenta cómo te mueves, cómo duermes y cómo se recupera tu cuerpo. Tú eliges cada grupo y lo quitas cuando quieras.`,
  points: [
    'Solo lee los grupos que actives, y solo cuando tu pregunta lo necesita.',
    'Para responderte, un resumen de esos datos (promedios de los últimos días, no cada registro) se envía al proveedor de IA que usa FitPilot, hoy Google (Gemini).',
    'Tu profesional no ve este permiso ni lo que el asistente lee, salvo que compartas una conversación.',
    'Si quitas un grupo, el asistente deja de leerlo y quitamos sus tarjetas de tus conversaciones. Tus datos de Salud conectada no se borran.',
    'Sus respuestas son orientativas y no sustituyen a tu médico ni a tu profesional.',
  ],
  confirm: (object: string) => ({
    title: `¿Dejar que el asistente lea ${object}?`,
    message:
      'Cuando tu pregunta lo necesite, un resumen de estos datos se enviará a Google (Gemini) para responderte. Puedes quitar el permiso aquí cuando quieras.',
  }),
});

const CATEGORY_KEYS: readonly AiAssistantHealthCategory[] = ['activity', 'sleep', 'heart'];

/** The backend's answer, checked; null when it is not one. */
export const toAiAssistantHealthConsent = (value: unknown): AiAssistantHealthConsent | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { text_version?: unknown; categories?: unknown; has_health_data?: unknown };
  if (typeof raw.text_version !== 'number' || !Array.isArray(raw.categories)) return null;
  const byCategory = new Map<AiAssistantHealthCategory, { granted: boolean; grantedAt: string | null }>();
  for (const entry of raw.categories) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as { category?: unknown; granted?: unknown; granted_at?: unknown };
    const category = CATEGORY_KEYS.find((key) => key === item.category);
    if (!category) continue;
    byCategory.set(category, {
      granted: item.granted === true,
      grantedAt: typeof item.granted_at === 'string' ? item.granted_at : null,
    });
  }
  return {
    textVersion: raw.text_version,
    categories: CATEGORY_KEYS.map((category) => ({
      category,
      granted: byCategory.get(category)?.granted ?? false,
      grantedAt: byCategory.get(category)?.grantedAt ?? null,
    })),
    hasHealthData: raw.has_health_data === true,
  };
};

/** The app's text is older than the backend's: it must not grant with it. */
export const isAiAssistantHealthTextOutdated = (consent: AiAssistantHealthConsent) =>
  consent.textVersion !== AI_ASSISTANT_HEALTH_CONSENT_VERSION;

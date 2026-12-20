import type { ApiError } from '../types';
import type {
  AiAssistantContextSource,
  AiAssistantContextStatuses,
  AiAssistantMessage,
  AiAssistantRequestMessage,
  AiAssistantRole,
} from '../types/aiAssistant';
import {
  sanitizeAiAssistantCardActions,
  sanitizeAiAssistantGenerationId,
  sanitizeAiAssistantParts,
  sanitizeAiAssistantQuickReplies,
  stripAiAssistantCardLines,
} from './aiAssistantParts';

/** Mirrors the backend limits (ai-assistant DTO). */
export const AI_ASSISTANT_MAX_REQUEST_MESSAGES = 20;
export const AI_ASSISTANT_MAX_MESSAGE_LENGTH = 2000;
/** Local history cap; older messages are dropped so storage and the list stay small. */
export const AI_ASSISTANT_MAX_STORED_MESSAGES = 100;

let idCounter = 0;

export const createAiAssistantMessage = (
  role: AiAssistantRole,
  content: string,
  now: Date = new Date(),
): AiAssistantMessage => {
  idCounter += 1;
  return {
    id: `${now.getTime().toString(36)}-${idCounter.toString(36)}`,
    role,
    content,
    createdAt: now.toISOString(),
    status: 'sent',
  };
};

/**
 * Builds the payload for the backend: only delivered messages, truncated to the
 * server limit, starting on a user turn and ending with the pending user message.
 */
export const buildRequestMessages = (
  history: AiAssistantMessage[],
): AiAssistantRequestMessage[] => {
  const delivered = history
    .filter((message) => message.status === 'sent' && message.content.trim().length > 0)
    .map<AiAssistantRequestMessage>((message) => ({
      role: message.role,
      content: message.content.trim().slice(0, AI_ASSISTANT_MAX_MESSAGE_LENGTH),
    }));

  let window = delivered.slice(-AI_ASSISTANT_MAX_REQUEST_MESSAGES);
  while (window.length > 0 && window[0].role !== 'user') {
    window = window.slice(1);
  }
  return window;
};

const isRole = (value: unknown): value is AiAssistantRole =>
  value === 'user' || value === 'assistant';

/** Defensive parse of whatever was persisted; drops anything malformed. */
/** What an answer keeps besides its text and cards, when well formed. */
const answerExtras = (
  candidate: Partial<AiAssistantMessage>,
): Pick<AiAssistantMessage, 'generationId' | 'quickReplies' | 'feedback' | 'actions'> => {
  const generationId = sanitizeAiAssistantGenerationId(candidate.generationId);
  const actions = sanitizeAiAssistantCardActions(candidate.actions);
  const quickReplies = sanitizeAiAssistantQuickReplies(candidate.quickReplies);
  const feedback =
    candidate.feedback === 'positive' || candidate.feedback === 'negative'
      ? candidate.feedback
      : undefined;
  return {
    ...(generationId ? { generationId } : {}),
    ...(quickReplies ? { quickReplies } : {}),
    ...(generationId && feedback ? { feedback } : {}),
    ...(actions ? { actions } : {}),
  };
};

export const sanitizeStoredMessages = (value: unknown): AiAssistantMessage[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const messages: AiAssistantMessage[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as Partial<AiAssistantMessage>;
    if (
      typeof candidate.id !== 'string' ||
      !isRole(candidate.role) ||
      typeof candidate.content !== 'string' ||
      typeof candidate.createdAt !== 'string'
    ) {
      continue;
    }
    // Only answers carry cards; unknown or malformed ones are dropped and the
    // text stays.
    const parts =
      candidate.role === 'assistant' ? sanitizeAiAssistantParts(candidate.parts) : undefined;
    messages.push({
      id: candidate.id,
      ...(typeof candidate.serverId === 'string' && candidate.serverId
        ? { serverId: candidate.serverId }
        : {}),
      role: candidate.role,
      content: candidate.content,
      createdAt: candidate.createdAt,
      // A message that was in flight when the app closed never got an answer.
      status: candidate.status === 'failed' ? 'failed' : 'sent',
      ...(parts ? { parts } : {}),
      ...(candidate.role === 'assistant' ? answerExtras(candidate) : {}),
    });
  }

  return messages.slice(-AI_ASSISTANT_MAX_STORED_MESSAGES);
};

const CONTEXT_LABELS: Record<AiAssistantContextSource, string> = {
  profile: 'tu perfil',
  diet: 'tu dieta de hoy',
  training: 'tu entrenamiento',
};

/**
 * Names the context sources the backend could not read for the last answer,
 * or null. A source the client simply has no data for is not mentioned.
 */
export const describeUnavailableContext = (
  context: AiAssistantContextStatuses | null | undefined,
): string | null => {
  if (!context) {
    return null;
  }
  const failed = (Object.keys(CONTEXT_LABELS) as AiAssistantContextSource[])
    .filter((source) => context[source] === 'error')
    .map((source) => CONTEXT_LABELS[source]);
  if (failed.length <= 1) {
    return failed[0] ?? null;
  }
  return `${failed.slice(0, -1).join(', ')} y ${failed[failed.length - 1]}`;
};

/** Text for the error box under the conversation. */
export const describeAiAssistantError = (error: ApiError | undefined): string => {
  switch (error?.code) {
    case 'AI_ASSISTANT_USER_LIMIT':
      return 'Llegaste al límite diario de mensajes. Podrás volver a preguntar en unas horas.';
    case 'AI_ASSISTANT_QUOTA_EXHAUSTED':
      return 'El asistente alcanzó su límite de uso de hoy. Vuelve a intentarlo más tarde.';
    case 'AI_ASSISTANT_CONSENT_REQUIRED':
      return 'Para seguir, acepta el permiso del asistente en Asistente > Privacidad.';
    case 'AI_ASSISTANT_BUSY':
      return 'El asistente está saturado en este momento. Inténtalo de nuevo en unos minutos.';
    case 'OFFLINE':
    case 'NETWORK_ERROR':
      return error.message;
    default:
      break;
  }

  switch (error?.status) {
    case 429:
      return 'Has enviado muchos mensajes seguidos. Espera un momento e inténtalo de nuevo.';
    case 503:
      return 'El asistente no está disponible en este momento. Inténtalo de nuevo en unos minutos.';
    case 403:
      return 'El asistente solo está disponible para clientes.';
    default:
      return 'No pudimos obtener una respuesta. Inténtalo de nuevo.';
  }
};

/** Subtitle of the assistant's row in Chat before the first message. */
export const AI_ASSISTANT_EMPTY_PREVIEW = 'Pregúntale sobre tu dieta o tu entrenamiento';
/** Long enough to fill the row; keeps the accessibility label short. */
export const AI_ASSISTANT_PREVIEW_MAX_LENGTH = 120;

/**
 * Subtitle of the assistant's row in Chat: the last message that has text, on one
 * line, or an invitation to ask when there is none yet.
 */
export const describeAiAssistantPreview = (
  messages: readonly AiAssistantMessage[] | null | undefined,
): string => {
  const history = messages ?? [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const text = stripAiAssistantCardLines(history[index].content).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    return text.length > AI_ASSISTANT_PREVIEW_MAX_LENGTH
      ? `${text.slice(0, AI_ASSISTANT_PREVIEW_MAX_LENGTH - 1).trimEnd()}…`
      : text;
  }
  return AI_ASSISTANT_EMPTY_PREVIEW;
};

export const AI_ASSISTANT_SUGGESTIONS = [
  '¿Qué pido si hoy como fuera de casa?',
  '¿Qué como antes de entrenar hoy?',
  '¿Cómo voy con mi proteína del día?',
  'Explícame mi rutina de esta semana',
] as const;

/**
 * Pure pieces of the live call with the copilot (Gemini Live): PCM and
 * base64, the messages of the Live API protocol, and the transcript.
 * Nothing here touches the network, the microphone or the camera, so it
 * runs under Vitest.
 */

import { sanitizeAiAssistantPart } from './aiAssistantParts';
import type { ApiError } from '../types';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';

/** Gemini Live takes 16 kHz mono PCM and answers with 24 kHz mono PCM. */
export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;

// ---------------------------------------------------------------------------
// PCM and base64

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 of raw bytes; atob/btoa work on strings and are slow for audio. */
export const bytesToBase64 = (bytes: Uint8Array): string => {
  let out = '';
  const length = bytes.length;
  let index = 0;
  for (; index + 2 < length; index += 3) {
    const chunk = (bytes[index] << 16) | (bytes[index + 1] << 8) | bytes[index + 2];
    out +=
      BASE64_ALPHABET[(chunk >> 18) & 63] +
      BASE64_ALPHABET[(chunk >> 12) & 63] +
      BASE64_ALPHABET[(chunk >> 6) & 63] +
      BASE64_ALPHABET[chunk & 63];
  }
  const rest = length - index;
  if (rest === 1) {
    const chunk = bytes[index] << 16;
    out += `${BASE64_ALPHABET[(chunk >> 18) & 63]}${BASE64_ALPHABET[(chunk >> 12) & 63]}==`;
  } else if (rest === 2) {
    const chunk = (bytes[index] << 16) | (bytes[index + 1] << 8);
    out += `${BASE64_ALPHABET[(chunk >> 18) & 63]}${BASE64_ALPHABET[(chunk >> 12) & 63]}${
      BASE64_ALPHABET[(chunk >> 6) & 63]
    }=`;
  }
  return out;
};

/**
 * Brings microphone samples to 16 kHz by averaging each window, which also
 * filters what would alias. Equal rates return the same array.
 */
export const resampleTo16k = (samples: Float32Array, sampleRate: number): Float32Array => {
  if (!sampleRate || sampleRate === LIVE_INPUT_SAMPLE_RATE || samples.length === 0) {
    return samples;
  }
  const ratio = sampleRate / LIVE_INPUT_SAMPLE_RATE;
  const length = Math.floor(samples.length / ratio);
  const out = new Float32Array(length);
  for (let index = 0; index < length; index++) {
    const start = Math.floor(index * ratio);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((index + 1) * ratio)));
    let sum = 0;
    for (let cursor = start; cursor < end; cursor++) sum += samples[cursor];
    out[index] = sum / (end - start);
  }
  return out;
};

/** Float samples (-1..1) as little-endian 16-bit PCM, in base64. */
export const floatToPcm16Base64 = (samples: Float32Array): string => {
  const bytes = new Uint8Array(samples.length * 2);
  for (let index = 0; index < samples.length; index++) {
    const clamped = Math.max(-1, Math.min(1, samples[index] || 0));
    const value = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    bytes[index * 2] = value & 0xff;
    bytes[index * 2 + 1] = (value >> 8) & 0xff;
  }
  return bytesToBase64(bytes);
};

/** Root mean square of a buffer, for the "you are talking" ring. */
export const audioLevel = (samples: Float32Array): number => {
  if (!samples.length) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index++) sum += samples[index] * samples[index];
  return Math.min(1, Math.sqrt(sum / samples.length) * 4);
};

// ---------------------------------------------------------------------------
// Client messages (what the app sends Gemini)

/**
 * The first message of every connection. Everything else of the setup was
 * locked by the backend in the token; the app only says which model and,
 * when it reconnects, the session to resume.
 */
export const buildLiveSetupMessage = (model: string, resumeHandle: string | null) => ({
  setup: {
    model,
    sessionResumption: resumeHandle ? { handle: resumeHandle } : {},
  },
});

export const buildLiveAudioMessage = (base64Pcm: string) => ({
  realtimeInput: {
    audio: { data: base64Pcm, mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}` },
  },
});

export const buildLiveVideoMessage = (base64Jpeg: string) => ({
  realtimeInput: { video: { data: base64Jpeg, mimeType: 'image/jpeg' } },
});

/** Sent when the microphone is muted, so Gemini closes the turn it heard. */
export const buildLiveAudioStreamEndMessage = () => ({ realtimeInput: { audioStreamEnd: true } });

export const buildLiveToolResponseMessage = (
  responses: { id: string; name: string; response: Record<string, unknown> }[],
) => ({
  toolResponse: {
    functionResponses: responses.map((entry) => ({
      id: entry.id,
      name: entry.name,
      response: entry.response,
    })),
  },
});

// ---------------------------------------------------------------------------
// Server messages (what Gemini sends the app)

export type LiveToolCall = { id: string; name: string; args: Record<string, unknown> };

export type LiveUsage = { inputTokens: number; outputTokens: number; totalTokens: number };

/** One server message as a list of things that happened, in order. */
export type LiveServerEvent =
  | { type: 'setup_complete' }
  | { type: 'audio'; data: string; sampleRate: number }
  | { type: 'input_transcript'; text: string }
  | { type: 'output_transcript'; text: string }
  | { type: 'interrupted' }
  | { type: 'turn_complete' }
  | { type: 'tool_call'; calls: LiveToolCall[] }
  | { type: 'tool_call_cancellation'; ids: string[] }
  | { type: 'go_away'; timeLeftMs: number | null }
  | { type: 'resumption'; handle: string }
  | { type: 'usage'; usage: LiveUsage };

/** UTF-8 text of a binary frame; Gemini sends its JSON in binary frames too. */
export const decodeUtf8 = (bytes: Uint8Array): string => {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let out = '';
  for (let index = 0; index < bytes.length; ) {
    const byte = bytes[index++];
    let code = byte;
    if (byte >= 0xf0) {
      code =
        ((byte & 0x07) << 18) |
        ((bytes[index++] & 0x3f) << 12) |
        ((bytes[index++] & 0x3f) << 6) |
        (bytes[index++] & 0x3f);
    } else if (byte >= 0xe0) {
      code = ((byte & 0x0f) << 12) | ((bytes[index++] & 0x3f) << 6) | (bytes[index++] & 0x3f);
    } else if (byte >= 0xc0) {
      code = ((byte & 0x1f) << 6) | (bytes[index++] & 0x3f);
    }
    out += String.fromCodePoint(code);
  }
  return out;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const count = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;

/** "4.5s" or "0.250s", as protobuf Durations come in JSON. */
export const parseDurationMs = (value: unknown): number | null => {
  if (typeof value !== 'string') return null;
  const match = /^(\d+(?:\.\d+)?)s$/.exec(value.trim());
  return match ? Math.round(Number(match[1]) * 1000) : null;
};

const sampleRateOf = (mimeType: unknown) => {
  const match = typeof mimeType === 'string' ? /rate=(\d+)/.exec(mimeType) : null;
  return match ? Number(match[1]) : LIVE_OUTPUT_SAMPLE_RATE;
};

/**
 * Parses one message. Unknown or malformed fields are skipped, never thrown:
 * a protocol addition must not end the call.
 */
export const parseLiveServerMessage = (raw: unknown): LiveServerEvent[] => {
  let message: unknown = raw;
  if (typeof raw === 'string') {
    try {
      message = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!isObject(message)) return [];
  const events: LiveServerEvent[] = [];

  if (message.setupComplete !== undefined) {
    events.push({ type: 'setup_complete' });
  }

  const content = message.serverContent;
  if (isObject(content)) {
    const turn = content.modelTurn;
    if (isObject(turn) && Array.isArray(turn.parts)) {
      for (const part of turn.parts) {
        const inline = isObject(part) ? part.inlineData : null;
        if (
          isObject(inline) &&
          typeof inline.data === 'string' &&
          typeof inline.mimeType === 'string' &&
          inline.mimeType.startsWith('audio/pcm')
        ) {
          events.push({ type: 'audio', data: inline.data, sampleRate: sampleRateOf(inline.mimeType) });
        }
      }
    }
    if (content.interrupted === true) events.push({ type: 'interrupted' });
    const input = content.inputTranscription;
    if (isObject(input) && typeof input.text === 'string' && input.text) {
      events.push({ type: 'input_transcript', text: input.text });
    }
    const output = content.outputTranscription;
    if (isObject(output) && typeof output.text === 'string' && output.text) {
      events.push({ type: 'output_transcript', text: output.text });
    }
    if (content.turnComplete === true) events.push({ type: 'turn_complete' });
  }

  const toolCall = message.toolCall;
  if (isObject(toolCall) && Array.isArray(toolCall.functionCalls)) {
    const calls = toolCall.functionCalls.flatMap((call): LiveToolCall[] =>
      isObject(call) && typeof call.id === 'string' && typeof call.name === 'string'
        ? [{ id: call.id, name: call.name, args: isObject(call.args) ? call.args : {} }]
        : [],
    );
    if (calls.length) events.push({ type: 'tool_call', calls });
  }

  const cancellation = message.toolCallCancellation;
  if (isObject(cancellation) && Array.isArray(cancellation.ids)) {
    const ids = cancellation.ids.filter((id): id is string => typeof id === 'string');
    if (ids.length) events.push({ type: 'tool_call_cancellation', ids });
  }

  if (isObject(message.goAway)) {
    events.push({ type: 'go_away', timeLeftMs: parseDurationMs(message.goAway.timeLeft) });
  }

  const resumption = message.sessionResumptionUpdate;
  if (
    isObject(resumption) &&
    resumption.resumable === true &&
    typeof resumption.newHandle === 'string' &&
    resumption.newHandle
  ) {
    events.push({ type: 'resumption', handle: resumption.newHandle });
  }

  const usage = message.usageMetadata;
  if (isObject(usage)) {
    events.push({
      type: 'usage',
      usage: {
        inputTokens: count(usage.promptTokenCount),
        outputTokens: count(usage.responseTokenCount),
        totalTokens: count(usage.totalTokenCount),
      },
    });
  }

  return events;
};

// ---------------------------------------------------------------------------
// Transcript

export type LiveTranscriptTurn = { role: 'user' | 'assistant'; text: string };

/**
 * Builds the call's transcript from the transcription pieces Gemini sends:
 * pieces of the same speaker join into one turn, a change of speaker opens
 * the next one.
 */
export const appendLiveTranscript = (
  turns: readonly LiveTranscriptTurn[],
  role: LiveTranscriptTurn['role'],
  piece: string,
): LiveTranscriptTurn[] => {
  if (!piece) return [...turns];
  const last = turns[turns.length - 1];
  if (last && last.role === role) {
    return [...turns.slice(0, -1), { role, text: joinTranscript(last.text, piece) }];
  }
  return [...turns, { role, text: piece.trimStart() }];
};

const joinTranscript = (current: string, piece: string) => {
  if (!current) return piece.trimStart();
  // Gemini sends some pieces with their leading space and some without.
  if (/\s$/.test(current) || /^[\s.,;:!?¡¿)]/.test(piece)) return current + piece;
  return `${current} ${piece}`;
};

/** The transcript the backend keeps: trimmed, without empty turns, capped. */
export const finalizeLiveTranscript = (
  turns: readonly LiveTranscriptTurn[],
  maxTurns = 300,
  maxLength = 4000,
): LiveTranscriptTurn[] =>
  turns
    .map((turn) => ({
      role: turn.role,
      text: turn.text.replace(/\s+/g, ' ').trim().slice(0, maxLength).trim(),
    }))
    .filter((turn) => turn.text)
    .slice(-maxTurns);

// ---------------------------------------------------------------------------
// Backend replies

export type AiAssistantLiveStatus = {
  enabled: boolean;
  video: boolean;
  maxCallSeconds: number;
};

export type AiAssistantLiveSession = {
  callId: string;
  token: string;
  websocketUrl: string;
  model: string;
  expiresAt: string;
  maxCallSeconds: number;
  video: { frameIntervalMs: number; frameMaxSide: number } | null;
  conversationId: string | null;
};

export type AiAssistantLiveToolResult = {
  name: string;
  outcome: string;
  content: string;
  parts: AiAssistantUiPart[];
};

const positive = (value: unknown, fallback: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(value, max) : fallback;

export const parseAiAssistantLiveStatus = (value: unknown): AiAssistantLiveStatus => {
  if (!isObject(value) || value.enabled !== true) {
    return { enabled: false, video: false, maxCallSeconds: 0 };
  }
  return {
    enabled: true,
    video: value.video === true,
    maxCallSeconds: positive(value.max_call_seconds, 600, 1800),
  };
};

const WEBSOCKET_PREFIX = 'wss://generativelanguage.googleapis.com/ws/';

/**
 * The session the backend minted, or null when anything is off. The socket
 * must go to Google's Live endpoint: the token is never sent anywhere else.
 */
export const parseAiAssistantLiveSession = (value: unknown): AiAssistantLiveSession | null => {
  if (!isObject(value)) return null;
  const { call_id: callId, token, websocket_url: url, model, expires_at: expiresAt } = value;
  if (
    typeof callId !== 'string' ||
    !callId ||
    typeof token !== 'string' ||
    !token ||
    typeof url !== 'string' ||
    !url.startsWith(WEBSOCKET_PREFIX) ||
    url.includes('?') ||
    typeof model !== 'string' ||
    !model.startsWith('models/')
  ) {
    return null;
  }
  const video = isObject(value.video)
    ? {
        frameIntervalMs: positive(value.video.frame_interval_ms, 1000, 10_000),
        frameMaxSide: positive(value.video.frame_max_side, 768, 1536),
      }
    : null;
  return {
    callId,
    token,
    websocketUrl: url,
    model,
    expiresAt: typeof expiresAt === 'string' ? expiresAt : '',
    maxCallSeconds: positive(value.max_call_seconds, 600, 1800),
    video: video ? { ...video, frameIntervalMs: Math.max(500, video.frameIntervalMs) } : null,
    conversationId:
      typeof value.conversation_id === 'string' && value.conversation_id ? value.conversation_id : null,
  };
};

export const liveSocketUrl = (session: Pick<AiAssistantLiveSession, 'websocketUrl' | 'token'>) =>
  `${session.websocketUrl}?access_token=${encodeURIComponent(session.token)}`;

export const parseAiAssistantLiveToolResult = (
  value: unknown,
  fallbackName: string,
): AiAssistantLiveToolResult => {
  if (!isObject(value)) {
    return {
      name: fallbackName,
      outcome: 'source_error',
      content: 'No pude consultar ese dato en este momento.',
      parts: [],
    };
  }
  const parts = Array.isArray(value.parts)
    ? value.parts.flatMap((part) => {
        const safe = sanitizeAiAssistantPart(part);
        return safe && safe.type === 'ui' ? [safe] : [];
      })
    : [];
  return {
    name: typeof value.name === 'string' ? value.name : fallbackName,
    outcome: typeof value.outcome === 'string' ? value.outcome : 'card',
    content:
      typeof value.content === 'string' && value.content
        ? value.content
        : 'No pude consultar ese dato en este momento.',
    parts,
  };
};

/** mm:ss for the call's clock. */
export const formatCallClock = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

/** What the call screen says when the call could not start. */
export const describeAiAssistantLiveError = (error: ApiError | undefined): string => {
  switch (error?.code) {
    case 'AI_ASSISTANT_LIVE_USER_LIMIT':
      return 'Llegaste al límite de llamadas de hoy. Mientras tanto puedes escribirle al asistente.';
    case 'AI_ASSISTANT_LIVE_UNAVAILABLE':
      return 'Las llamadas con el asistente no están disponibles en este momento.';
    case 'OFFLINE':
    case 'NETWORK_ERROR':
      return error.message;
    default:
      break;
  }
  switch (error?.status) {
    case 404:
      return 'Esta conversación ya no existe.';
    case 403:
      return 'El asistente solo está disponible para clientes.';
    case 429:
      return 'Llegaste al límite de llamadas por ahora. Inténtalo más tarde.';
    default:
      return 'No se pudo iniciar la llamada. Inténtalo de nuevo.';
  }
};

/** Longest dictation for the copilot; the recorder stops itself here. */
export const MAX_DICTATION_SECONDS = 120;

/** Whisper can take a while on a long note; the app waits this long. */
export const TRANSCRIPTION_TIMEOUT_MS = 120_000;

type ErrorLike = { status?: number; code?: string } | null | undefined;

/** Plain Spanish for a failed transcription, by the backend's code. */
export const describeTranscriptionError = (error: unknown): string => {
  const { status, code } = (error ?? {}) as NonNullable<ErrorLike>;

  if (code === 'OFFLINE' || code === 'NETWORK_ERROR') {
    return 'Sin conexión. Revisa tu internet e intenta de nuevo.';
  }
  if (code === 'REQUEST_TIMEOUT') {
    return 'La transcripción tardó demasiado. Intenta de nuevo.';
  }
  if (code === 'TRANSCRIPTION_USER_LIMIT' || status === 429) {
    return 'Transcribiste muchos audios seguidos. Espera unos minutos.';
  }
  if (code === 'TRANSCRIPTION_AUDIO_TOO_LARGE' || status === 413) {
    return 'El audio es demasiado largo para transcribirlo.';
  }
  if (
    code === 'TRANSCRIPTION_INVALID_AUDIO' ||
    code === 'TRANSCRIPTION_UNSUPPORTED_AUDIO' ||
    code === 'TRANSCRIPTION_EMPTY_AUDIO' ||
    status === 415 ||
    status === 422
  ) {
    return 'No se pudo leer el audio.';
  }
  if (status === 404) {
    return 'Esta nota de voz ya no está disponible.';
  }
  return 'La transcripción no está disponible ahora. Intenta más tarde.';
};

/** Adds dictated text after what is already typed, with one space between. */
export const appendDictation = (current: string, dictated: string): string => {
  const addition = dictated.trim();
  if (!addition) return current;
  const base = current.replace(/\s+$/, '');
  return base ? `${base} ${addition}` : addition;
};

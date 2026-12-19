import { describe, expect, it } from 'vitest';
import { appendDictation, describeTranscriptionError } from './transcription';

describe('appendDictation', () => {
  it('puts the dictation in an empty input', () => {
    expect(appendDictation('', '  hola coach ')).toBe('hola coach');
  });

  it('adds it after what was typed, with one space', () => {
    expect(appendDictation('Hoy comí ', 'pollo con arroz')).toBe('Hoy comí pollo con arroz');
  });

  it('keeps the input when nothing was understood', () => {
    expect(appendDictation('Hola', '   ')).toBe('Hola');
  });
});

describe('describeTranscriptionError', () => {
  it('names the user limit', () => {
    expect(describeTranscriptionError({ status: 429, code: 'TRANSCRIPTION_USER_LIMIT' })).toContain(
      'Espera unos minutos',
    );
  });

  it('names an offline phone', () => {
    expect(describeTranscriptionError({ code: 'OFFLINE' })).toContain('Sin conexión');
  });

  it('falls back to a general message', () => {
    expect(describeTranscriptionError(new Error('boom'))).toContain('no está disponible');
    expect(describeTranscriptionError(undefined)).toContain('no está disponible');
  });
});

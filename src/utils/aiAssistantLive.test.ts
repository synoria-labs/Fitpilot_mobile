import { describe, expect, it } from 'vitest';
import {
  appendLiveTranscript,
  audioLevel,
  buildLiveSetupMessage,
  buildLiveToolResponseMessage,
  bytesToBase64,
  decodeUtf8,
  describeAiAssistantLiveError,
  finalizeLiveTranscript,
  floatToPcm16Base64,
  formatCallClock,
  liveSocketUrl,
  parseAiAssistantLiveSession,
  parseAiAssistantLiveStatus,
  parseAiAssistantLiveToolResult,
  parseDurationMs,
  parseLiveServerMessage,
  resampleTo16k,
} from './aiAssistantLive';

const SESSION = {
  call_id: '6f1c3f6e-3f73-4b8a-8d4f-1c6b8e1f0a11',
  token: 'auth_tokens/abc+/=',
  websocket_url:
    'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained',
  model: 'models/gemini-3.8-live',
  expires_at: '2026-12-19T12:10:30.000Z',
  max_call_seconds: 600,
  video: { frame_interval_ms: 1000, frame_max_side: 768 },
  conversation_id: 'c1',
};

describe('PCM and base64', () => {
  it('encodes bytes like btoa', () => {
    for (const text of ['', 'a', 'ab', 'abc', 'abcd', 'FitPilot!']) {
      const bytes = new Uint8Array([...text].map((char) => char.charCodeAt(0)));
      expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
    }
  });

  it('writes little-endian 16-bit samples and clamps', () => {
    const base64 = floatToPcm16Base64(new Float32Array([0, 1, -1, 2]));
    const bytes = Buffer.from(base64, 'base64');
    expect(bytes.readInt16LE(0)).toBe(0);
    expect(bytes.readInt16LE(2)).toBe(32767);
    expect(bytes.readInt16LE(4)).toBe(-32768);
    expect(bytes.readInt16LE(6)).toBe(32767);
  });

  it('brings 48 kHz to 16 kHz and leaves 16 kHz alone', () => {
    const samples = new Float32Array(480).fill(0.5);
    expect(resampleTo16k(samples, 48000)).toHaveLength(160);
    expect(resampleTo16k(samples, 48000)[0]).toBeCloseTo(0.5);
    expect(resampleTo16k(samples, 16000)).toBe(samples);
  });

  it('measures a level between 0 and 1', () => {
    expect(audioLevel(new Float32Array(10))).toBe(0);
    expect(audioLevel(new Float32Array(10).fill(1))).toBe(1);
  });

  it('decodes UTF-8 frames', () => {
    expect(decodeUtf8(new Uint8Array(Buffer.from('{"a":"¿Qué?"}')))).toBe('{"a":"¿Qué?"}');
  });
});

describe('client messages', () => {
  it('sends only the model and the handle in the setup', () => {
    expect(buildLiveSetupMessage('models/x', null)).toEqual({
      setup: { model: 'models/x', sessionResumption: {} },
    });
    expect(buildLiveSetupMessage('models/x', 'h1').setup.sessionResumption).toEqual({ handle: 'h1' });
  });

  it('answers tools by id', () => {
    expect(
      buildLiveToolResponseMessage([{ id: '1', name: 'get_meals', response: { output: 'ok' } }]),
    ).toEqual({
      toolResponse: { functionResponses: [{ id: '1', name: 'get_meals', response: { output: 'ok' } }] },
    });
  });
});

describe('parseLiveServerMessage', () => {
  it('reads audio, transcripts and the end of a turn in order', () => {
    const events = parseLiveServerMessage(
      JSON.stringify({
        serverContent: {
          modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AAA=' } }] },
          inputTranscription: { text: 'Hola' },
          outputTranscription: { text: 'Qué tal' },
          turnComplete: true,
        },
        usageMetadata: { promptTokenCount: 10, responseTokenCount: 5, totalTokenCount: 15 },
      }),
    );
    expect(events.map((event) => event.type)).toEqual([
      'audio',
      'input_transcript',
      'output_transcript',
      'turn_complete',
      'usage',
    ]);
    expect(events[0]).toEqual({ type: 'audio', data: 'AAA=', sampleRate: 24000 });
  });

  it('reads setup, interruptions, tools, goAway and resumption', () => {
    expect(parseLiveServerMessage({ setupComplete: {} })).toEqual([{ type: 'setup_complete' }]);
    expect(parseLiveServerMessage({ serverContent: { interrupted: true } })).toEqual([
      { type: 'interrupted' },
    ]);
    expect(
      parseLiveServerMessage({
        toolCall: { functionCalls: [{ id: 'a', name: 'get_meals', args: { meal: '2' } }, { name: 'x' }] },
      }),
    ).toEqual([{ type: 'tool_call', calls: [{ id: 'a', name: 'get_meals', args: { meal: '2' } }] }]);
    expect(parseLiveServerMessage({ toolCallCancellation: { ids: ['a', 3] } })).toEqual([
      { type: 'tool_call_cancellation', ids: ['a'] },
    ]);
    expect(parseLiveServerMessage({ goAway: { timeLeft: '4.5s' } })).toEqual([
      { type: 'go_away', timeLeftMs: 4500 },
    ]);
    expect(
      parseLiveServerMessage({ sessionResumptionUpdate: { newHandle: 'h', resumable: true } }),
    ).toEqual([{ type: 'resumption', handle: 'h' }]);
    expect(
      parseLiveServerMessage({ sessionResumptionUpdate: { newHandle: 'h', resumable: false } }),
    ).toEqual([]);
  });

  it('ignores what it does not know', () => {
    expect(parseLiveServerMessage('not json')).toEqual([]);
    expect(parseLiveServerMessage({ somethingNew: true })).toEqual([]);
    expect(parseDurationMs('soon')).toBeNull();
  });
});

describe('transcript', () => {
  it('joins pieces of the same speaker', () => {
    let turns = appendLiveTranscript([], 'user', ' ¿Qué');
    turns = appendLiveTranscript(turns, 'user', 'como hoy?');
    turns = appendLiveTranscript(turns, 'assistant', 'Hoy te toca');
    turns = appendLiveTranscript(turns, 'assistant', ', pollo.');
    expect(turns).toEqual([
      { role: 'user', text: '¿Qué como hoy?' },
      { role: 'assistant', text: 'Hoy te toca, pollo.' },
    ]);
  });

  it('drops empty turns and caps the rest', () => {
    expect(
      finalizeLiveTranscript(
        [
          { role: 'user', text: '  ' },
          { role: 'assistant', text: 'a\n b' },
        ],
        300,
        2,
      ),
    ).toEqual([{ role: 'assistant', text: 'a' }]);
  });
});

describe('backend replies', () => {
  it('reads a session that points to Google', () => {
    const session = parseAiAssistantLiveSession(SESSION);
    expect(session).toMatchObject({
      callId: SESSION.call_id,
      model: 'models/gemini-3.8-live',
      maxCallSeconds: 600,
      video: { frameIntervalMs: 1000, frameMaxSide: 768 },
      conversationId: 'c1',
    });
    expect(liveSocketUrl(session!)).toBe(
      `${SESSION.websocket_url}?access_token=${encodeURIComponent(SESSION.token)}`,
    );
  });

  it('refuses a session whose socket goes elsewhere', () => {
    expect(parseAiAssistantLiveSession({ ...SESSION, websocket_url: 'wss://evil.example/ws/' })).toBeNull();
    expect(parseAiAssistantLiveSession({ ...SESSION, websocket_url: `${SESSION.websocket_url}?x=1` })).toBeNull();
    expect(parseAiAssistantLiveSession({ ...SESSION, token: '' })).toBeNull();
  });

  it('reads the status, off by default', () => {
    expect(parseAiAssistantLiveStatus(null).enabled).toBe(false);
    expect(parseAiAssistantLiveStatus({ enabled: true, video: true, max_call_seconds: 300 })).toEqual({
      enabled: true,
      video: true,
      maxCallSeconds: 300,
    });
  });

  it('turns a failed tool into something Gemini can say', () => {
    expect(parseAiAssistantLiveToolResult(null, 'get_meals')).toMatchObject({
      name: 'get_meals',
      outcome: 'source_error',
      parts: [],
    });
  });

  it('describes the call errors', () => {
    expect(describeAiAssistantLiveError({ message: '', code: 'AI_ASSISTANT_LIVE_USER_LIMIT' })).toContain(
      'límite de llamadas',
    );
    expect(describeAiAssistantLiveError(undefined)).toContain('No se pudo iniciar');
  });

  it('formats the clock', () => {
    expect(formatCallClock(0)).toBe('0:00');
    expect(formatCallClock(61)).toBe('1:01');
  });
});

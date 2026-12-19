import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiAssistantLiveConnection,
  type LiveConnectionHandlers,
  type LiveSocketLike,
} from './aiAssistantLiveConnection';

class FakeSocket implements LiveSocketLike {
  binaryType = 'blob';
  readyState = 0;
  sent: unknown[] = [];
  closed = false;
  onopen: LiveSocketLike['onopen'] = null;
  onmessage: LiveSocketLike['onmessage'] = null;
  onerror: LiveSocketLike['onerror'] = null;
  onclose: LiveSocketLike['onclose'] = null;

  constructor(readonly url: string) {}

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }

  close() {
    this.closed = true;
    this.readyState = 3;
  }

  open() {
    this.readyState = 1;
    this.onopen?.({});
  }

  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  receiveBinary(message: unknown) {
    this.onmessage?.({ data: new TextEncoder().encode(JSON.stringify(message)).buffer });
  }

  drop() {
    this.readyState = 3;
    this.onclose?.({ code: 1006 });
  }
}

const SESSION = {
  websocketUrl: 'wss://generativelanguage.googleapis.com/ws/x.BidiGenerateContentConstrained',
  token: 'auth_tokens/t',
  model: 'models/gemini-3.8-live',
  expiresAt: '2026-12-19T12:10:30.000Z',
};

const handlers = (): LiveConnectionHandlers & { [key: string]: ReturnType<typeof vi.fn> } =>
  ({
    onReady: vi.fn(),
    onAudio: vi.fn(),
    onInterrupted: vi.fn(),
    onTranscript: vi.fn(),
    onTurnComplete: vi.fn(),
    onToolCalls: vi.fn(),
    onToolCallsCancelled: vi.fn(),
    onUsage: vi.fn(),
    onReconnecting: vi.fn(),
    onEnded: vi.fn(),
  }) as never;

describe('AiAssistantLiveConnection', () => {
  let sockets: FakeSocket[];
  let now: number;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    now = Date.parse('2026-12-19T12:00:00Z');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const connect = (spy = handlers()) => {
    const connection = new AiAssistantLiveConnection(
      SESSION,
      spy,
      (url) => {
        const socket = new FakeSocket(url);
        sockets.push(socket);
        return socket;
      },
      () => now,
    );
    connection.open();
    return { connection, spy };
  };

  it('opens with the token and sends the setup first', () => {
    const { connection, spy } = connect();
    const socket = sockets[0];
    expect(socket.url).toBe(`${SESSION.websocketUrl}?access_token=auth_tokens%2Ft`);
    expect(socket.binaryType).toBe('arraybuffer');
    socket.open();
    expect(socket.sent).toEqual([{ setup: { model: SESSION.model, sessionResumption: {} } }]);

    // Nothing else goes out before Gemini accepts the setup.
    connection.sendAudio('AAA=');
    expect(socket.sent).toHaveLength(1);

    socket.receiveBinary({ setupComplete: {} });
    expect(spy.onReady).toHaveBeenCalledTimes(1);
    connection.sendAudio('AAA=');
    connection.sendFrame('JPG=');
    expect(socket.sent.slice(1)).toEqual([
      { realtimeInput: { audio: { data: 'AAA=', mimeType: 'audio/pcm;rate=16000' } } },
      { realtimeInput: { video: { data: 'JPG=', mimeType: 'image/jpeg' } } },
    ]);
  });

  it('passes on what Gemini sends', () => {
    const { spy } = connect();
    const socket = sockets[0];
    socket.open();
    socket.receive({ setupComplete: {} });
    socket.receive({
      serverContent: {
        modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'BBB=' } }] },
        outputTranscription: { text: 'Hola' },
      },
    });
    socket.receive({ serverContent: { interrupted: true } });
    socket.receive({ toolCall: { functionCalls: [{ id: '1', name: 'get_meals', args: {} }] } });
    expect(spy.onAudio).toHaveBeenCalledWith('BBB=', 24000);
    expect(spy.onTranscript).toHaveBeenCalledWith('assistant', 'Hola');
    expect(spy.onInterrupted).toHaveBeenCalled();
    expect(spy.onToolCalls).toHaveBeenCalledWith([{ id: '1', name: 'get_meals', args: {} }]);
  });

  it('moves to a new connection with the handle on goAway', () => {
    const { spy } = connect();
    const first = sockets[0];
    first.open();
    first.receive({ setupComplete: {} });
    first.receive({ sessionResumptionUpdate: { newHandle: 'h1', resumable: true } });
    first.receive({ goAway: { timeLeft: '5s' } });

    expect(first.closed).toBe(true);
    expect(spy.onReconnecting).toHaveBeenCalledWith(true);
    const second = sockets[1];
    second.open();
    expect(second.sent[0]).toEqual({ setup: { model: SESSION.model, sessionResumption: { handle: 'h1' } } });
    second.receive({ setupComplete: {} });
    expect(spy.onReconnecting).toHaveBeenLastCalledWith(false);
    expect(spy.onReady).toHaveBeenCalledTimes(1);
    expect(spy.onEnded).not.toHaveBeenCalled();
  });

  it('ends when the first connection never works', () => {
    const { spy } = connect();
    sockets[0].drop();
    expect(spy.onEnded).toHaveBeenCalledWith('error', 'close 1006');
  });

  it('ends when the token has expired instead of reconnecting', () => {
    const { spy } = connect();
    const socket = sockets[0];
    socket.open();
    socket.receive({ setupComplete: {} });
    socket.receive({ sessionResumptionUpdate: { newHandle: 'h1', resumable: true } });
    now = Date.parse('2026-12-19T12:11:00Z');
    socket.drop();
    expect(spy.onEnded).toHaveBeenCalledWith('expired', 'close 1006');
    expect(sockets).toHaveLength(1);
  });

  it('gives up on a setup that gets no answer', () => {
    const { spy } = connect();
    sockets[0].open();
    vi.advanceTimersByTime(15_000);
    expect(spy.onEnded).toHaveBeenCalledWith('error', 'setup timeout');
  });

  it('hangs up once', () => {
    const { connection, spy } = connect();
    sockets[0].open();
    sockets[0].receive({ setupComplete: {} });
    connection.close();
    connection.close();
    expect(spy.onEnded).toHaveBeenCalledTimes(1);
    expect(spy.onEnded).toHaveBeenCalledWith('hang_up', undefined);
    expect(sockets[0].closed).toBe(true);
    connection.sendAudio('AAA=');
    expect(sockets[0].sent).toHaveLength(1);
  });
});

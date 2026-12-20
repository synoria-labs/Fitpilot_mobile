/**
 * The WebSocket of a live call with the copilot (Gemini Live, constrained
 * endpoint). It opens with the backend's single-use token, sends the setup,
 * passes audio, frames and tool answers to Gemini, and turns what Gemini
 * sends into callbacks.
 *
 * Gemini closes each connection after about 10 minutes and warns first with
 * goAway; the connection then reopens itself with the last resumption handle
 * and the same token, so the call goes on. Audio and frames sent while it
 * reconnects are dropped: they are live, so late copies would only confuse.
 */

import {
  buildLiveAudioMessage,
  buildLiveAudioStreamEndMessage,
  buildLiveSetupMessage,
  buildLiveToolResponseMessage,
  buildLiveVideoMessage,
  decodeUtf8,
  liveSocketUrl,
  parseLiveServerMessage,
  type AiAssistantLiveSession,
  type LiveServerEvent,
  type LiveToolCall,
  type LiveUsage,
} from '../utils/aiAssistantLive';

/** The part of a WebSocket this file uses; tests pass a fake. */
export type LiveSocketLike = {
  binaryType: string;
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  send: (data: string) => void;
  close: (code?: number, reason?: string) => void;
};

export type LiveConnectionEndReason = 'hang_up' | 'expired' | 'error';

export type LiveConnectionHandlers = {
  /** The first setup was accepted: audio can flow. */
  onReady: () => void;
  onAudio: (base64Pcm: string, sampleRate: number) => void;
  /** The client spoke over the answer: drop what is still queued to play. */
  onInterrupted: () => void;
  onTranscript: (role: 'user' | 'assistant', text: string) => void;
  onTurnComplete: () => void;
  onToolCalls: (calls: LiveToolCall[]) => void;
  onToolCallsCancelled: (ids: string[]) => void;
  onUsage: (usage: LiveUsage) => void;
  onReconnecting: (reconnecting: boolean) => void;
  /** The call is over for good; `detail` is for logs only. */
  onEnded: (reason: LiveConnectionEndReason, detail?: string) => void;
};

const OPEN = 1;
// A connection that closes on its own is reopened at most this many times
// in a row; a resumption that works resets the count.
const MAX_RECONNECTS = 2;
// A setup that gets no answer in this time is treated as failed.
const SETUP_TIMEOUT_MS = 15_000;

export class AiAssistantLiveConnection {
  private socket: LiveSocketLike | null = null;
  private ready = false;
  private everReady = false;
  private ended = false;
  private resumeHandle: string | null = null;
  private reconnects = 0;
  private setupTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly session: Pick<AiAssistantLiveSession, 'websocketUrl' | 'token' | 'model' | 'expiresAt'>,
    private readonly handlers: LiveConnectionHandlers,
    private readonly createSocket: (url: string) => LiveSocketLike = (url) =>
      new WebSocket(url) as unknown as LiveSocketLike,
    private readonly now: () => number = Date.now,
  ) {}

  get isReady() {
    return this.ready && !this.ended;
  }

  open() {
    if (this.ended) return;
    this.ready = false;
    const socket = this.createSocket(liveSocketUrl(this.session));
    socket.binaryType = 'arraybuffer';
    this.socket = socket;

    socket.onopen = () => {
      if (this.socket !== socket) return;
      socket.send(JSON.stringify(buildLiveSetupMessage(this.session.model, this.resumeHandle)));
      this.clearSetupTimer();
      this.setupTimer = setTimeout(() => {
        if (this.socket === socket && !this.ready) this.dropped(socket, 'setup timeout');
      }, SETUP_TIMEOUT_MS);
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      for (const parsed of parseLiveServerMessage(readFrame(event.data))) {
        this.handle(parsed);
      }
    };
    socket.onerror = () => {
      // onclose follows and decides.
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.dropped(socket, `close ${event.code ?? ''} ${event.reason ?? ''}`.trim());
    };
  }

  sendAudio(base64Pcm: string) {
    this.send(buildLiveAudioMessage(base64Pcm));
  }

  sendFrame(base64Jpeg: string) {
    this.send(buildLiveVideoMessage(base64Jpeg));
  }

  /** The microphone went quiet on purpose (mute): Gemini can answer. */
  endAudioStream() {
    this.send(buildLiveAudioStreamEndMessage());
  }

  sendToolResponses(responses: { id: string; name: string; response: Record<string, unknown> }[]) {
    if (!responses.length) return;
    this.send(buildLiveToolResponseMessage(responses));
  }

  /** Hangs up. No callback other than onEnded('hang_up') follows. */
  close() {
    this.finish('hang_up');
  }

  private send(message: unknown) {
    const socket = this.socket;
    if (!this.ready || this.ended || !socket || socket.readyState !== OPEN) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // A socket that broke reports it in onclose.
    }
  }

  private handle(event: LiveServerEvent) {
    switch (event.type) {
      case 'setup_complete':
        this.clearSetupTimer();
        this.ready = true;
        this.reconnects = 0;
        if (this.everReady) {
          this.handlers.onReconnecting(false);
        } else {
          this.everReady = true;
          this.handlers.onReady();
        }
        return;
      case 'audio':
        this.handlers.onAudio(event.data, event.sampleRate);
        return;
      case 'interrupted':
        this.handlers.onInterrupted();
        return;
      case 'input_transcript':
        this.handlers.onTranscript('user', event.text);
        return;
      case 'output_transcript':
        this.handlers.onTranscript('assistant', event.text);
        return;
      case 'turn_complete':
        this.handlers.onTurnComplete();
        return;
      case 'tool_call':
        this.handlers.onToolCalls(event.calls);
        return;
      case 'tool_call_cancellation':
        this.handlers.onToolCallsCancelled(event.ids);
        return;
      case 'usage':
        this.handlers.onUsage(event.usage);
        return;
      case 'resumption':
        this.resumeHandle = event.handle;
        return;
      case 'go_away':
        // Gemini is about to close this connection: move to a new one now,
        // while the token still allows it.
        if (this.socket) this.reconnect(this.socket, 'go away');
        return;
    }
  }

  /** The current socket closed or stalled without a hang-up. */
  private dropped(socket: LiveSocketLike, detail: string) {
    if (this.ended || this.socket !== socket) return;
    if (!this.everReady) {
      this.finish('error', detail);
      return;
    }
    this.reconnect(socket, detail);
  }

  private reconnect(socket: LiveSocketLike, detail: string) {
    if (this.ended) return;
    const expiresAt = Date.parse(this.session.expiresAt);
    if (!Number.isNaN(expiresAt) && this.now() >= expiresAt) {
      this.finish('expired', detail);
      return;
    }
    if (!this.resumeHandle || this.reconnects >= MAX_RECONNECTS) {
      this.finish('error', detail);
      return;
    }
    this.reconnects += 1;
    this.ready = false;
    this.handlers.onReconnecting(true);
    this.detach(socket);
    this.open();
  }

  private finish(reason: LiveConnectionEndReason, detail?: string) {
    if (this.ended) return;
    this.ended = true;
    this.ready = false;
    this.clearSetupTimer();
    if (this.socket) this.detach(this.socket);
    this.socket = null;
    this.handlers.onEnded(reason, detail);
  }

  private detach(socket: LiveSocketLike) {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close(1000, 'bye');
    } catch {
      // Already closed.
    }
  }

  private clearSetupTimer() {
    if (this.setupTimer) {
      clearTimeout(this.setupTimer);
      this.setupTimer = null;
    }
  }
}

const readFrame = (data: unknown): string | null => {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) return decodeUtf8(new Uint8Array(data));
  if (ArrayBuffer.isView(data)) {
    return decodeUtf8(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  return null;
};

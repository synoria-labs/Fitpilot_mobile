/**
 * Microphone and speaker of a live call, with react-native-audio-api: the
 * microphone gives 16 kHz mono PCM in ~100 ms pieces, and Gemini's answer
 * (24 kHz PCM) plays through a buffer queue that can be emptied at once when
 * the client talks over it.
 *
 * The audio session is a voice call's (iOS voiceChat, Android communication
 * mode), which turns on the phone's echo cancellation: without it the
 * speaker's voice reaches the microphone and Gemini interrupts itself.
 *
 * react-native-audio-api is native code: calls need a build that includes
 * it; an OTA update alone cannot bring it.
 */

import { Platform } from 'react-native';
import type {
  AudioBufferQueueSourceNode,
  AudioContext,
  AudioRecorder,
} from 'react-native-audio-api';
import {
  audioLevel,
  floatToPcm16Base64,
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  resampleTo16k,
} from '../utils/aiAssistantLive';

type MicrophoneEvent = Parameters<Parameters<AudioRecorder['onAudioReady']>[1]>[0];
type AudioApi = typeof import('react-native-audio-api');

// Loaded on the first call, so a build without the native module only fails
// when a call starts, with a message, and never when the app opens.
let audioApi: Promise<AudioApi> | null = null;
const loadAudioApi = () => {
  audioApi ??= import('react-native-audio-api').catch((error: unknown) => {
    audioApi = null;
    throw error;
  });
  return audioApi;
};

export type LiveCallAudioHandlers = {
  /** One piece of microphone audio, ready to send, and its level 0..1. */
  onMicrophone: (base64Pcm: string, level: number) => void;
  /** True while Gemini's voice is playing. */
  onSpeaking: (speaking: boolean) => void;
  onError: (message: string) => void;
};

export type LiveCallAudioStart = 'ok' | 'denied' | 'error';

// ~100 ms per piece: small enough for a quick turn, large enough not to
// flood the socket.
const MIC_BUFFER_FRAMES = 1600;
// Android's communication mode needs Android 12 (API 31).
const ANDROID_COMMUNICATION_API = 31;

export class LiveCallAudio {
  private context: AudioContext | null = null;
  private queue: AudioBufferQueueSourceNode | null = null;
  private recorder: AudioRecorder | null = null;
  private muted = false;
  private stopped = false;
  // Each interruption starts a new epoch: audio still decoding from the
  // answer that was cut off is dropped when it arrives.
  private epoch = 0;
  private playing = new Set<string>();
  private decodeChain: Promise<void> = Promise.resolve();
  private api: AudioApi | null = null;

  constructor(private readonly handlers: LiveCallAudioHandlers) {}

  async start(): Promise<LiveCallAudioStart> {
    try {
      const api = await loadAudioApi();
      this.api = api;
      const { AudioManager, AudioContext, AudioRecorder } = api;
      const permission = await AudioManager.requestRecordingPermissions();
      if (permission !== 'Granted') return 'denied';

      AudioManager.setSystemOptions({
        ios: {
          category: 'playAndRecord',
          mode: 'voiceChat',
          options: ['defaultToSpeaker', 'allowBluetoothHFP'],
        },
        ...(Platform.OS === 'android' &&
        typeof Platform.Version === 'number' &&
        Platform.Version >= ANDROID_COMMUNICATION_API
          ? { android: { mode: 'inCommunication', communicationDevice: 'speaker' } }
          : {}),
      });
      await AudioManager.setAudioSessionActivity(true);

      const context = new AudioContext({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
      const queue = context.createBufferQueueSource();
      queue.connect(context.destination);
      queue.onbufferended = (event) => {
        this.playing.delete(event.bufferId);
        if (event.isLastBufferInQueue || this.playing.size === 0) {
          this.playing.clear();
          this.handlers.onSpeaking(false);
        }
      };
      queue.start();
      this.context = context;
      this.queue = queue;

      const recorder = new AudioRecorder();
      const registered = recorder.onAudioReady(
        { sampleRate: LIVE_INPUT_SAMPLE_RATE, bufferLength: MIC_BUFFER_FRAMES, channelCount: 1 },
        (event) => this.handleMicrophone(event),
      );
      if (registered.status === 'error') throw new Error(registered.message);
      recorder.onError((error) => this.handlers.onError(String((error as { message?: unknown })?.message ?? 'mic')));
      const started = await recorder.start();
      if (started.status === 'error') throw new Error(started.message);
      this.recorder = recorder;
      return 'ok';
    } catch (error) {
      this.handlers.onError(error instanceof Error ? error.message : 'audio');
      await this.stop();
      return 'error';
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  /** Queues a piece of Gemini's voice, in the order it came. */
  play(base64Pcm: string, sampleRate: number) {
    if (this.stopped || !this.queue) return;
    const epoch = this.epoch;
    this.decodeChain = this.decodeChain
      .then(async () => {
        if (!this.api) return;
        const buffer = await this.api.decodePCMInBase64(
          base64Pcm,
          sampleRate || LIVE_OUTPUT_SAMPLE_RATE,
          1,
        );
        if (this.stopped || epoch !== this.epoch || !this.queue) return;
        const id = this.queue.enqueueBuffer(buffer);
        if (this.playing.size === 0) this.handlers.onSpeaking(true);
        this.playing.add(id);
      })
      .catch(() => {
        // A piece that cannot be decoded is skipped; the next one plays.
      });
  }

  /** The client spoke over the answer: stop it now. */
  interrupt() {
    this.epoch += 1;
    try {
      this.queue?.clearBuffers();
    } catch {
      // Nothing was queued.
    }
    if (this.playing.size) {
      this.playing.clear();
      this.handlers.onSpeaking(false);
    }
  }

  async stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.epoch += 1;
    const { recorder, queue, context } = this;
    this.recorder = null;
    this.queue = null;
    this.context = null;
    try {
      recorder?.clearOnAudioReady();
      recorder?.clearOnError();
      if (recorder?.isRecording()) await recorder.stop();
    } catch {
      // Already stopped.
    }
    try {
      if (queue) {
        queue.onbufferended = null;
        queue.clearBuffers();
        queue.stop();
      }
    } catch {
      // Already stopped.
    }
    try {
      await context?.close();
    } catch {
      // Already closed.
    }
    try {
      await this.api?.AudioManager.setAudioSessionActivity(false);
    } catch {
      // Another part of the app may hold the session.
    }
  }

  private handleMicrophone(event: MicrophoneEvent) {
    if (this.stopped || this.muted) return;
    const samples = resampleTo16k(event.buffer.getChannelData(0), event.buffer.sampleRate);
    if (!samples.length) return;
    this.handlers.onMicrophone(floatToPcm16Base64(samples), audioLevel(samples));
  }
}

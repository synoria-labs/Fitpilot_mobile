import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  endAiAssistantLiveCall,
  runAiAssistantLiveTool,
  startAiAssistantLiveCall,
} from '../services/aiAssistantLive';
import { LiveCallAudio } from '../services/aiAssistantLiveAudio';
import {
  AiAssistantLiveConnection,
  type LiveConnectionEndReason,
} from '../services/aiAssistantLiveConnection';
import {
  appendLiveTranscript,
  describeAiAssistantLiveError,
  finalizeLiveTranscript,
  type AiAssistantLiveSession,
  type LiveTranscriptTurn,
  type LiveUsage,
} from '../utils/aiAssistantLive';
import type { ApiError } from '../types';
import type { AiAssistantUiPart } from '../types/aiAssistantUi';

export type LiveCallPhase =
  | 'idle'
  | 'starting'
  | 'live'
  | 'reconnecting'
  | 'ending'
  | 'ended'
  | 'error';

type EndReason = 'hang_up' | 'time_limit' | 'error' | 'network' | 'background';

/** Takes one camera frame as base64 JPEG, or null when it could not. */
export type LiveFrameSource = (maxSide: number) => Promise<string | null>;

export type LiveCallResult = {
  conversationId: string | null;
  saved: boolean;
};

// The client hears this before the call ends on its own.
const WARN_BEFORE_END_SECONDS = 60;

/**
 * One live call with the copilot: asks the backend for the token, opens the
 * microphone, the speaker and the socket, sends camera frames while the
 * camera is on, runs Gemini's tools through the backend, and at the end
 * keeps the transcript in the conversation.
 */
export const useAiAssistantLiveCall = (conversationId: string | null) => {
  const [phase, setPhase] = useState<LiveCallPhase>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [muted, setMutedState] = useState(false);
  const [cameraOn, setCameraOnState] = useState(false);
  const [assistantSpeaking, setAssistantSpeaking] = useState(false);
  const [userLevel, setUserLevel] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [maxCallSeconds, setMaxCallSeconds] = useState(0);
  const [captions, setCaptions] = useState<LiveTranscriptTurn[]>([]);
  const [cards, setCards] = useState<AiAssistantUiPart[]>([]);
  const [videoAllowed, setVideoAllowed] = useState(false);
  const [result, setResult] = useState<LiveCallResult | null>(null);

  const sessionRef = useRef<AiAssistantLiveSession | null>(null);
  const audioRef = useRef<LiveCallAudio | null>(null);
  const connectionRef = useRef<AiAssistantLiveConnection | null>(null);
  const transcriptRef = useRef<LiveTranscriptTurn[]>([]);
  const usageRef = useRef<LiveUsage | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const endReasonRef = useRef<EndReason>('hang_up');
  const finishingRef = useRef(false);
  const frameSourceRef = useRef<LiveFrameSource | null>(null);
  const cameraOnRef = useRef(false);
  const cancelledToolsRef = useRef(new Set<string>());
  const mountedRef = useRef(true);
  // Android reports a permission dialog as the app going to the background;
  // that must not hang up.
  const permissionPromptRef = useRef(false);

  const safe = useCallback((update: () => void) => {
    if (mountedRef.current) update();
  }, []);

  const finish = useCallback(
    async (connectionReason: LiveConnectionEndReason | null, detail?: string) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      safe(() => setPhase('ending'));

      const reason: EndReason =
        connectionReason === 'expired'
          ? 'time_limit'
          : connectionReason === 'error'
            ? 'network'
            : endReasonRef.current;
      connectionRef.current = null;
      await audioRef.current?.stop();
      audioRef.current = null;

      const session = sessionRef.current;
      const startedAt = startedAtRef.current;
      const turns = finalizeLiveTranscript(transcriptRef.current);
      let outcome: LiveCallResult = { conversationId, saved: false };
      if (session) {
        try {
          const ended = await endAiAssistantLiveCall({
            callId: session.callId,
            conversationId: session.conversationId ?? conversationId,
            startedAt: startedAt ? new Date(startedAt).toISOString() : null,
            durationSeconds: startedAt ? (Date.now() - startedAt) / 1000 : 0,
            reason,
            turns,
            keepTranscript: true,
            usage: usageRef.current,
          });
          outcome = {
            conversationId: ended.conversationId ?? conversationId,
            saved: ended.saved,
          };
        } catch {
          // The call happened; only its record failed. Nothing to retry here.
        }
      }
      safe(() => {
        setResult(outcome);
        setAssistantSpeaking(false);
        if (reason === 'network' && !turns.length) {
          setErrorMessage(
            detail?.includes('setup')
              ? 'No se pudo conectar con el asistente. Inténtalo de nuevo.'
              : 'Se cortó la llamada. Revisa tu conexión e inténtalo de nuevo.',
          );
          setPhase('error');
        } else {
          setPhase('ended');
        }
      });
    },
    [conversationId, safe],
  );

  const hangUp = useCallback(
    (reason: EndReason = 'hang_up') => {
      endReasonRef.current = reason;
      const connection = connectionRef.current;
      if (connection) {
        connection.close();
      } else if (sessionRef.current && !finishingRef.current) {
        void finish(null);
      }
    },
    [finish],
  );

  const runTools = useCallback(
    async (calls: { id: string; name: string; args: Record<string, unknown> }[]) => {
      const session = sessionRef.current;
      if (!session) return;
      const results = await Promise.all(
        calls.map(async (call) => ({
          call,
          result: await runAiAssistantLiveTool(session.callId, call.name, call.args),
        })),
      );
      const shown = results.flatMap((entry) => entry.result.parts);
      if (shown.length) safe(() => setCards(shown));
      connectionRef.current?.sendToolResponses(
        results
          .filter((entry) => !cancelledToolsRef.current.has(entry.call.id))
          .map((entry) => ({
            id: entry.call.id,
            name: entry.call.name,
            response: { output: entry.result.content },
          })),
      );
    },
    [safe],
  );

  const start = useCallback(
    async (options: { video: boolean }) => {
      if (phase !== 'idle' && phase !== 'ended' && phase !== 'error') return;
      finishingRef.current = false;
      transcriptRef.current = [];
      usageRef.current = null;
      startedAtRef.current = null;
      sessionRef.current = null;
      endReasonRef.current = 'hang_up';
      cancelledToolsRef.current.clear();
      setErrorMessage(null);
      setCaptions([]);
      setCards([]);
      setResult(null);
      setElapsedSeconds(0);
      setMutedState(false);
      setPhase('starting');

      let session: AiAssistantLiveSession;
      try {
        session = await startAiAssistantLiveCall({ conversationId, video: options.video });
      } catch (error) {
        safe(() => {
          setErrorMessage(describeAiAssistantLiveError(error as ApiError));
          setPhase('error');
        });
        return;
      }
      sessionRef.current = session;
      safe(() => {
        setMaxCallSeconds(session.maxCallSeconds);
        setVideoAllowed(Boolean(session.video));
        const withCamera = Boolean(session.video) && options.video;
        cameraOnRef.current = withCamera;
        setCameraOnState(withCamera);
      });

      const audio = new LiveCallAudio({
        onMicrophone: (pcm, level) => {
          connectionRef.current?.sendAudio(pcm);
          safe(() => setUserLevel(level));
        },
        onSpeaking: (speaking) => safe(() => setAssistantSpeaking(speaking)),
        onError: () => undefined,
      });
      audioRef.current = audio;
      permissionPromptRef.current = true;
      const audioStart = await audio.start().finally(() => {
        setTimeout(() => {
          permissionPromptRef.current = false;
        }, 1000);
      });
      if (audioStart !== 'ok') {
        endReasonRef.current = 'error';
        await finish(null);
        safe(() => {
          setErrorMessage(
            audioStart === 'denied'
              ? 'Para llamar al asistente, permite el micrófono en los ajustes de tu teléfono.'
              : 'No se pudo usar el micrófono. Inténtalo de nuevo.',
          );
          setPhase('error');
        });
        return;
      }

      const connection = new AiAssistantLiveConnection(session, {
        onReady: () => {
          startedAtRef.current = Date.now();
          safe(() => setPhase('live'));
        },
        onAudio: (pcm, sampleRate) => audioRef.current?.play(pcm, sampleRate),
        onInterrupted: () => audioRef.current?.interrupt(),
        onTranscript: (role, text) => {
          transcriptRef.current = appendLiveTranscript(transcriptRef.current, role, text);
          const turns = transcriptRef.current;
          safe(() => setCaptions(turns.slice(-2)));
        },
        onTurnComplete: () => undefined,
        onToolCalls: (calls) => void runTools(calls),
        onToolCallsCancelled: (ids) => ids.forEach((id) => cancelledToolsRef.current.add(id)),
        onUsage: (usage) => {
          const total = usageRef.current;
          usageRef.current = {
            inputTokens: (total?.inputTokens ?? 0) + usage.inputTokens,
            outputTokens: (total?.outputTokens ?? 0) + usage.outputTokens,
            totalTokens: (total?.totalTokens ?? 0) + usage.totalTokens,
          };
        },
        onReconnecting: (reconnecting) => safe(() => setPhase(reconnecting ? 'reconnecting' : 'live')),
        onEnded: (reason, detail) => void finish(reason === 'hang_up' ? null : reason, detail),
      });
      connectionRef.current = connection;
      connection.open();
    },
    [conversationId, finish, phase, runTools, safe],
  );

  const setMuted = useCallback((next: boolean) => {
    setMutedState(next);
    audioRef.current?.setMuted(next);
    if (next) connectionRef.current?.endAudioStream();
  }, []);

  const setCameraOn = useCallback(
    (next: boolean) => {
      const allowed = next && videoAllowed;
      cameraOnRef.current = allowed;
      setCameraOnState(allowed);
    },
    [videoAllowed],
  );

  /** Runs a permission request without the background check hanging up. */
  const duringPermissionPrompt = useCallback(async <T,>(task: () => Promise<T>): Promise<T> => {
    permissionPromptRef.current = true;
    try {
      return await task();
    } finally {
      setTimeout(() => {
        permissionPromptRef.current = false;
      }, 1000);
    }
  }, []);

  /** The screen registers how to take a frame while the camera is shown. */
  const setFrameSource = useCallback((source: LiveFrameSource | null) => {
    frameSourceRef.current = source;
  }, []);

  // The call's clock, and its end when the time is up.
  useEffect(() => {
    if (phase !== 'live' && phase !== 'reconnecting') return undefined;
    const timer = setInterval(() => {
      const startedAt = startedAtRef.current;
      if (!startedAt) return;
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(elapsed);
      if (maxCallSeconds && elapsed >= maxCallSeconds) hangUp('time_limit');
    }, 1000);
    return () => clearInterval(timer);
  }, [hangUp, maxCallSeconds, phase]);

  // Camera frames at the pace the backend set, one at a time.
  useEffect(() => {
    const video = sessionRef.current?.video;
    if (phase !== 'live' || !cameraOn || !video) return undefined;
    let busy = false;
    const timer = setInterval(() => {
      const source = frameSourceRef.current;
      const connection = connectionRef.current;
      if (busy || !source || !connection?.isReady || !cameraOnRef.current) return;
      busy = true;
      source(video.frameMaxSide)
        .then((frame) => {
          if (frame && cameraOnRef.current) connectionRef.current?.sendFrame(frame);
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    }, video.frameIntervalMs);
    return () => clearInterval(timer);
  }, [cameraOn, phase]);

  // A call does not go on in the background: the phone would cut the
  // microphone and camera anyway.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && !permissionPromptRef.current) hangUp('background');
    });
    return () => subscription.remove();
  }, [hangUp]);

  // Leaving the screen hangs up; the transcript is still kept.
  const hangUpRef = useRef(hangUp);
  hangUpRef.current = hangUp;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      hangUpRef.current('hang_up');
    };
  }, []);

  const remainingSeconds = maxCallSeconds ? Math.max(0, maxCallSeconds - elapsedSeconds) : 0;

  return {
    phase,
    errorMessage,
    muted,
    cameraOn,
    videoAllowed,
    assistantSpeaking,
    userLevel,
    elapsedSeconds,
    remainingSeconds,
    endingSoon: phase === 'live' && maxCallSeconds > 0 && remainingSeconds <= WARN_BEFORE_END_SECONDS,
    captions,
    cards,
    result,
    start,
    hangUp,
    setMuted,
    setCameraOn,
    setFrameSource,
    duringPermissionPrompt,
  };
};

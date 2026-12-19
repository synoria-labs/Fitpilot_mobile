import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { transcribeRecording } from '../services/transcription';
import { toast } from '../store/toastStore';
import { hapticError } from '../utils/haptics';
import {
  MAX_DICTATION_SECONDS,
  describeTranscriptionError,
} from '../utils/transcription';

export type DictationPhase = 'idle' | 'recording' | 'transcribing';

/**
 * Records a short note and turns it into text with the backend's Whisper.
 * The text goes to `onText`; nothing is sent until the person taps Send.
 */
export function useVoiceDictation(onText: (text: string) => void) {
  const recordingOptions = useMemo(
    () => ({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true }),
    [],
  );
  const recorder = useAudioRecorder(recordingOptions);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [phase, setPhaseState] = useState<DictationPhase>('idle');
  const phaseRef = useRef<DictationPhase>('idle');
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Each transcription gets a number; a cancel or a newer one makes it stale.
  const runRef = useRef(0);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

  const setPhase = useCallback((next: DictationPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const finishRecording = useCallback(
    async (discard: boolean) => {
      if (phaseRef.current !== 'recording') return;
      clearTimer();
      startedAtRef.current = null;

      let uri: string | null = null;
      try {
        await recorder.stop();
        uri = recorder.uri ?? null;
      } catch {
        // Nothing usable was recorded; fall through to idle.
      } finally {
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
          () => undefined,
        );
      }

      if (discard || !uri) {
        setPhase('idle');
        if (!discard) {
          hapticError();
          toast.error('No se pudo guardar la grabación.');
        }
        return;
      }

      setPhase('transcribing');
      const run = ++runRef.current;
      try {
        const text = await transcribeRecording({
          uri,
          name: `dictado-${Date.now()}.m4a`,
          type: 'audio/mp4',
        });
        if (run !== runRef.current) return;
        if (!text.trim()) {
          toast.error('No se entendió el audio', 'Intenta hablar más cerca del micrófono.');
          return;
        }
        onTextRef.current(text);
      } catch (error) {
        if (run !== runRef.current) return;
        hapticError();
        toast.error('No se pudo transcribir', describeTranscriptionError(error));
      } finally {
        if (run === runRef.current) setPhase('idle');
      }
    },
    [recorder, setPhase],
  );

  const start = useCallback(async () => {
    if (phaseRef.current !== 'idle') return;

    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      hapticError();
      toast.error('Permiso requerido', 'Necesitamos acceso al micrófono para dictar.');
      return;
    }

    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAtRef.current = Date.now();
      setPhase('recording');
      timerRef.current = setTimeout(() => {
        void finishRecording(false);
      }, MAX_DICTATION_SECONDS * 1000);
    } catch {
      hapticError();
      toast.error('No se pudo iniciar la grabación.');
      startedAtRef.current = null;
      setPhase('idle');
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
        () => undefined,
      );
    }
  }, [finishRecording, recorder, setPhase]);

  /** Stops recording and transcribes. */
  const stop = useCallback(() => finishRecording(false), [finishRecording]);

  /** Throws away the recording, or ignores a transcription still running. */
  const cancel = useCallback(() => {
    if (phaseRef.current === 'recording') {
      void finishRecording(true);
      return;
    }
    if (phaseRef.current === 'transcribing') {
      runRef.current += 1;
      setPhase('idle');
    }
  }, [finishRecording, setPhase]);

  // Leaving the screen drops a recording and any answer still on its way.
  useEffect(
    () => () => {
      clearTimer();
      runRef.current += 1;
      if (phaseRef.current === 'recording') {
        phaseRef.current = 'idle';
        void recorder.stop().catch(() => undefined);
        void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
          () => undefined,
        );
      }
    },
    [recorder],
  );

  const isRecording = phase === 'recording';
  const durationMillis = isRecording
    ? recorderState.durationMillis ||
      Math.max(0, Date.now() - (startedAtRef.current ?? Date.now()))
    : 0;
  const level =
    isRecording && typeof recorderState.metering === 'number'
      ? Math.max(0.08, Math.min(1, (recorderState.metering + 60) / 48))
      : isRecording
        ? 0.22
        : 0;

  return { phase, durationMillis, level, start, stop, cancel };
}

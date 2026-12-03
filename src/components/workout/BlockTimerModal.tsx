import React, { useEffect, useId } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import { formatTime } from '../../utils/formatters';
import { AURORA_SCRIM, AuroraButton, AuroraRing, PingDot } from '../aurora';
import { toSvgId } from '../aurora/AuroraBackdrop';

export type BlockTimerCopy = {
  /** Status while the countdown runs: «Bloque cardio en curso». */
  running: string;
  /** Status once the target is reached: «Objetivo completado». */
  done: string;
  /** Line under the clock once the target is reached. */
  captionDone: string;
  /** «Finalizar bloque» or «Finalizar serie». */
  finishLabel: string;
  helperRunning?: string;
  helperDone?: string;
};

export type BlockTimerModalProps = {
  visible: boolean;
  exerciseName: string;
  /** What is being timed and where it sits in the exercise: «Cardio · bloque 1 de 1». */
  kindLabel: string;
  plannedDurationSeconds: number;
  remainingSeconds: number;
  elapsedSeconds: number;
  isComplete: boolean;
  /** The block is being saved: the button waits. */
  isSaving?: boolean;
  onFinish: () => void;
};

const BOX = 236;
const RING = 214;
const HALO = 200;
// The ring's own colours, the same in both themes: blue while it runs, emerald once the target is met.
const RUNNING_COLORS = ['#3b82f6', '#6366f1'] as const;
const DONE_COLORS = ['#10b981', '#14b8a6'] as const;

const spokenDuration = (totalSeconds: number) => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const minutesText = minutes ? `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} ` : '';
  return `${minutesText}${seconds} ${seconds === 1 ? 'segundo' : 'segundos'}`;
};

/** A soft glow behind the ring that breathes while the clock is on screen. */
const RingHalo = ({ color }: { color: string }) => {
  const reduceMotion = useReducedMotion();
  const gradientId = toSvgId(useId());
  const glow = useSharedValue(0.55);

  useEffect(() => {
    if (reduceMotion) {
      glow.value = 0.8;
      return undefined;
    }
    glow.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(glow);
  }, [glow, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <Animated.View pointerEvents="none" style={[styles.halo, style]}>
      <Svg width={HALO} height={HALO}>
        <Defs>
          <RadialGradient id={gradientId} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.22} />
            <Stop offset="0.7" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={HALO / 2} cy={HALO / 2} r={HALO / 2} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  );
};

/**
 * Countdown of a timed block or hold: a ring that fills as time goes by, the target and what has
 * elapsed. Time keeps counting past the target, and only «Finalizar» closes it, so what is saved is
 * what was really done.
 */
export const BlockTimerModal = ({
  visible,
  exerciseName,
  kindLabel,
  plannedDurationSeconds,
  remainingSeconds,
  elapsedSeconds,
  isComplete,
  isSaving = false,
  onFinish,
  copy,
}: BlockTimerModalProps & { copy: BlockTimerCopy }) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();

  if (!visible) {
    return null;
  }

  const tone = isComplete ? aurora.tones.emerald : aurora.tones.blue;
  const ringColors = isComplete ? DONE_COLORS : RUNNING_COLORS;
  const progress = plannedDurationSeconds > 0 ? Math.min(elapsedSeconds / plannedDurationSeconds, 1) : 0;
  const overtime = elapsedSeconds - plannedDurationSeconds;
  const helper = isComplete ? copy.helperDone : copy.helperRunning;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      // Leaving is a decision: the block is only saved with «Finalizar».
      onRequestClose={() => undefined}
    >
      <View style={styles.overlay}>
        <Animated.View
          accessibilityViewIsModal
          entering={reduceMotion ? undefined : FadeInDown.duration(420).easing(Easing.out(Easing.cubic))}
          style={[styles.card, { backgroundColor: aurora.surface, borderColor: aurora.border }]}
        >
          <View
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
            style={[styles.status, { backgroundColor: tone.soft, borderColor: tone.line }]}
          >
            <PingDot color={tone.ink} size={8} live={!isComplete} />
            <Text style={[styles.statusText, auroraFont('extrabold'), { color: tone.ink }]}>
              {isComplete ? copy.done : copy.running}
            </Text>
          </View>
          <Text style={[styles.kind, auroraFont('extrabold'), { color: aurora.faint }]}>{kindLabel}</Text>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={[styles.name, auroraFont('extrabold'), { color: aurora.text }]}
          >
            {exerciseName}
          </Text>

          <View
            accessible
            accessibilityRole="timer"
            accessibilityLabel={
              isComplete
                ? copy.captionDone
                : `Quedan ${spokenDuration(remainingSeconds)} de ${spokenDuration(plannedDurationSeconds)}`
            }
            style={styles.ringBox}
          >
            <RingHalo color={ringColors[0]} />
            <AuroraRing
              progress={progress}
              size={RING}
              stroke={14}
              colors={ringColors}
              trackColor={aurora.surface3}
              easing="linear"
              knob={{ size: 22, color: '#ffffff', borderColor: ringColors[1], borderWidth: 5 }}
            >
              <Text
                style={[
                  styles.time,
                  auroraFont('extrabold'),
                  { color: isComplete ? aurora.tones.emerald.ink : aurora.text },
                ]}
              >
                {formatTime(remainingSeconds)}
              </Text>
              <Text style={[styles.caption, auroraFont('semibold'), { color: aurora.muted }]}>
                {isComplete ? copy.captionDone : 'Tiempo restante'}
              </Text>
            </AuroraRing>
          </View>

          <View style={styles.tiles}>
            <View style={[styles.tile, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}>
              <Text style={[styles.tileLabel, auroraFont('extrabold'), { color: aurora.faint }]}>Objetivo</Text>
              <Text style={[styles.tileValue, auroraFont('extrabold'), { color: aurora.text }]}>
                {formatTime(plannedDurationSeconds)}
              </Text>
            </View>
            <View style={[styles.tile, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}>
              <Text style={[styles.tileLabel, auroraFont('extrabold'), { color: aurora.faint }]}>Transcurrido</Text>
              <Text style={[styles.tileValue, auroraFont('extrabold'), { color: aurora.text }]}>
                {formatTime(elapsedSeconds)}
              </Text>
              {isComplete && overtime > 0 ? (
                <Text style={[styles.overtime, auroraFont('extrabold'), { color: aurora.tones.emerald.ink }]}>
                  +{formatTime(overtime)} sobre el objetivo
                </Text>
              ) : null}
            </View>
          </View>

          <AuroraButton
            label={copy.finishLabel}
            tone={isComplete ? 'emerald' : 'blue'}
            height={56}
            loading={isSaving}
            onPress={onFinish}
            style={styles.finish}
          />
          {helper ? (
            <Text style={[styles.helper, auroraFont('medium'), { color: aurora.faint }]}>{helper}</Text>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: AURORA_SCRIM,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderRadius: 32,
    borderWidth: 1,
    boxShadow: '0px 40px 80px -40px rgba(6, 12, 24, 0.9)',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: {
    fontSize: 13,
  },
  kind: {
    marginTop: 14,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  name: {
    marginTop: 4,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  ringBox: {
    width: BOX,
    height: BOX,
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    left: (BOX - HALO) / 2,
    top: (BOX - HALO) / 2,
  },
  time: {
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -1.6,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    maxWidth: 150,
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  tiles: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 8,
    marginTop: 18,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  tileLabel: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  tileValue: {
    marginTop: 4,
    fontSize: 20,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
  },
  overtime: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 15,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  finish: {
    marginTop: 18,
  },
  helper: {
    marginTop: 12,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
});

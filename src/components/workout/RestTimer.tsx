import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { auroraFont, auroraHeroGradient } from '../../theme/aurora';
import { formatTime } from '../../utils/formatters';
import { AuroraRing } from '../aurora';

interface RestTimerProps {
  visible: boolean;
  initialSeconds: number;
  /** What comes after the rest: «Sigue la serie 3 de 4 · Press militar». */
  nextLabel?: string;
  /** Distance from the bottom of the screen, to float just above the footer. */
  bottomOffset: number;
  onComplete: () => void;
  onSkip: () => void;
}

const RING_COLORS = ['#7dd3fc', '#818cf8'] as const;

/**
 * El descanso entre series: una tarjeta que flota sobre el pie de la sesión y deja ver y tocar la
 * pantalla, para ajustar la serie recién hecha mientras corre el reloj.
 */
export const RestTimer: React.FC<RestTimerProps> = ({
  visible,
  initialSeconds,
  nextLabel,
  bottomOffset,
  onComplete,
  onSkip,
}) => {
  const reduceMotion = useReducedMotion();
  const [seconds, setSeconds] = useState(initialSeconds);

  // Cuenta atras anclada a una fecha limite real (Date.now), no a ticks de
  // setInterval: en background o con la pantalla bloqueada los timers de JS
  // se congelan, y un descanso de 90s contaria solo el tiempo en primer
  // plano. Al volver, el siguiente tick recalcula contra el reloj y el timer
  // queda correcto (igual que los timers de cardio/movimiento del controller).
  useEffect(() => {
    if (!visible) {
      return;
    }

    const endAtMs = Date.now() + initialSeconds * 1000;
    setSeconds(initialSeconds);

    const syncRemaining = () => {
      const remainingSeconds = Math.max(0, Math.ceil((endAtMs - Date.now()) / 1000));
      setSeconds((previousSeconds) => (previousSeconds === remainingSeconds ? previousSeconds : remainingSeconds));
    };

    syncRemaining();
    const interval = setInterval(syncRemaining, 250);

    return () => clearInterval(interval);
  }, [initialSeconds, visible]);

  useEffect(() => {
    if (visible && seconds === 0) {
      onComplete();
    }
  }, [onComplete, seconds, visible]);

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      accessible
      accessibilityRole="timer"
      // The label changes every second; announcing it would talk over the session.
      accessibilityLabel={`Descanso, quedan ${formatTime(seconds)}${nextLabel ? `. ${nextLabel}` : ''}`}
      entering={reduceMotion ? undefined : FadeInDown.duration(420)}
      exiting={reduceMotion ? undefined : FadeOutDown.duration(220)}
      style={[styles.card, { bottom: bottomOffset }]}
    >
      <LinearGradient
        colors={auroraHeroGradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={[StyleSheet.absoluteFill, styles.fill]}
      />
      <AuroraRing
        progress={initialSeconds > 0 ? seconds / initialSeconds : 0}
        size={66}
        stroke={6}
        colors={RING_COLORS}
        trackColor="rgba(255, 255, 255, 0.12)"
        // The clock moves once a second; the arc glides between ticks.
        duration={1000}
        easing="linear"
      >
        <Text style={[styles.time, auroraFont('extrabold')]}>{formatTime(seconds)}</Text>
      </AuroraRing>
      <View style={styles.copy}>
        <Text style={[styles.eyebrow, auroraFont('extrabold')]}>Descanso</Text>
        <Text numberOfLines={2} style={[styles.next, auroraFont('bold')]}>
          {nextLabel || `Tiempo recomendado: ${formatTime(initialSeconds)}`}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Saltar el descanso"
        onPress={onSkip}
        style={({ pressed }) => [styles.skip, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
      >
        <Text style={[styles.skipText, auroraFont('extrabold')]}>Saltar</Text>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    boxShadow: '0px 28px 50px -24px rgba(10, 22, 48, 0.85)',
  },
  fill: {
    borderRadius: 23,
    opacity: 0.97,
  },
  time: {
    fontSize: 17,
    color: '#eef3fb',
    fontVariant: ['tabular-nums'],
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: '#a5c8f5',
  },
  next: {
    marginTop: 3,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#eef3fb',
  },
  skip: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  skipText: {
    fontSize: 14,
    color: '#ffffff',
  },
});

export default RestTimer;

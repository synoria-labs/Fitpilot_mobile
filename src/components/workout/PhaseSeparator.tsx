import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import type { ExercisePhase } from '../../types';
import { getExercisePhaseLabel } from '../../utils/formatters';
import { IconBadge, type AuroraIconName } from '../aurora';

interface PhaseSeparatorProps {
  phase: ExercisePhase;
  isCollapsed?: boolean;
  isCompleted?: boolean;
  /** The phase of the exercise on screen: it stands out from the other two. */
  isCurrent?: boolean;
  onToggle?: () => void;
  completedCount?: number;
  totalCount?: number;
}

const PHASES: Record<ExercisePhase, { icon: AuroraIconName; tone: AuroraTone }> = {
  warmup: { icon: 'sunny-outline', tone: 'amber' },
  main: { icon: 'barbell-outline', tone: 'blue' },
  cooldown: { icon: 'snow-outline', tone: 'blue' },
};

/** Cabecera de una fase de la sesión: qué fase es, cuántos ejercicios lleva y si está abierta. */
export const PhaseSeparator: React.FC<PhaseSeparatorProps> = ({
  phase,
  isCollapsed = false,
  isCompleted = false,
  isCurrent = false,
  onToggle,
  completedCount,
  totalCount,
}) => {
  const aurora = useAurora();
  const config = PHASES[phase];
  const tone = aurora.tones[config.tone];
  const label = getExercisePhaseLabel(phase);
  const rotation = useSharedValue(isCollapsed ? 0 : 180);

  useEffect(() => {
    rotation.value = withTiming(isCollapsed ? 0 : 180, { duration: 250, easing: Easing.out(Easing.ease) });
  }, [isCollapsed, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  const hasCount = completedCount !== undefined && totalCount !== undefined;
  const countTone = isCompleted
    ? aurora.tones.emerald
    : isCurrent || (completedCount ?? 0) > 0
      ? aurora.tones.blue
      : aurora.tones.slate;

  return (
    <Pressable
      accessibilityRole={onToggle ? 'button' : 'header'}
      accessibilityLabel={`${label}${hasCount ? `, ${completedCount} de ${totalCount} ejercicios` : ''}`}
      accessibilityState={onToggle ? { expanded: !isCollapsed } : undefined}
      disabled={!onToggle}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.header,
        isCurrent
          ? { backgroundColor: aurora.surface, borderColor: tone.line, boxShadow: aurora.shadow }
          : { backgroundColor: aurora.surface2, borderColor: aurora.border },
        { transform: [{ scale: pressed ? 0.985 : 1 }] },
      ]}
    >
      <IconBadge icon={config.icon} tone={config.tone} variant={isCurrent ? 'solid' : 'soft'} size={34} />
      <Text style={[styles.label, auroraFont('extrabold'), { color: aurora.text }]}>{label}</Text>

      {hasCount ? (
        <View style={[styles.count, { backgroundColor: countTone.soft }]}>
          {isCompleted ? <Ionicons name="checkmark" size={12} color={countTone.ink} /> : null}
          <Text style={[styles.countText, auroraFont('extrabold'), { color: countTone.ink }]}>
            {completedCount} de {totalCount}
          </Text>
        </View>
      ) : null}

      {onToggle ? (
        <Animated.View style={chevronStyle}>
          <Ionicons name="chevron-down" size={18} color={aurora.faint} />
        </Animated.View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  label: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  countText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
});

export default PhaseSeparator;

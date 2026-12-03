import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import type { DayExercise, ExerciseProgress } from '../../types';
import { getExerciseName } from '../../utils/formatters';
import { formatExercisePrescription } from '../../utils/trainingSplit';
import { AuroraPill } from '../aurora';
import { getExerciseIcon, getExerciseTag, getExecutionUnit } from './exercisePresentation';

type ExerciseSummaryRowProps = {
  dayExercise: DayExercise;
  progress: ExerciseProgress;
  /** Position within its phase. */
  exerciseNumber: number;
  totalExercises: number;
  onPress: () => void;
};

/** An exercise of the session that is not the one on screen: what it asks for and how far it got. */
export const ExerciseSummaryRow = ({
  dayExercise,
  progress,
  exerciseNumber,
  totalExercises,
  onPress,
}: ExerciseSummaryRowProps) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const emerald = aurora.tones.emerald;
  const name = dayExercise.exercise ? getExerciseName(dayExercise.exercise) : progress.exercise_name;
  const unit = getExecutionUnit(dayExercise);
  const done = progress.is_completed;
  const logged = progress.completed_sets;
  const total = Math.max(progress.total_sets, 1);
  const status: { label: string; tone: AuroraTone } = done
    ? { label: 'Completado', tone: 'emerald' }
    : logged > 0
      ? { label: `${logged} de ${total}`, tone: 'blue' }
      : { label: 'Pendiente', tone: 'slate' };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${done ? 'completado' : `${logged} de ${total} ${unit.plural}`}. Abrir ejercicio`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: aurora.surface,
          borderColor: aurora.border,
          boxShadow: aurora.shadow,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
      ]}
    >
      {done ? (
        <LinearGradient colors={emerald.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.thumb}>
          <Ionicons name="checkmark" size={22} color={aurora.onTone} />
        </LinearGradient>
      ) : (
        <View style={[styles.thumb, { backgroundColor: blue.soft }]}>
          <Ionicons name={getExerciseIcon(dayExercise)} size={21} color={blue.ink} />
        </View>
      )}
      <View style={styles.copy}>
        <Text numberOfLines={1} style={[styles.eyebrow, auroraFont('extrabold'), { color: aurora.faint }]}>
          {exerciseNumber}/{totalExercises} · {getExerciseTag(dayExercise)}
        </Text>
        <Text numberOfLines={2} style={[styles.name, auroraFont('extrabold'), { color: aurora.text }]}>
          {name}
        </Text>
        <Text numberOfLines={1} style={[styles.prescription, auroraFont('medium'), { color: aurora.faint }]}>
          {formatExercisePrescription(dayExercise)}
        </Text>
        <View style={[styles.track, { backgroundColor: aurora.surface3 }]}>
          <LinearGradient
            colors={done ? emerald.gradient : blue.gradient}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[styles.fill, { width: `${Math.min(100, Math.round((logged / total) * 100))}%` }]}
          />
        </View>
      </View>
      <AuroraPill label={status.label} tone={status.tone} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  thumb: {
    width: 50,
    height: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
  name: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 19,
  },
  prescription: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 5,
    marginTop: 8,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});

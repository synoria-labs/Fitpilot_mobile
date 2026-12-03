import { getWorkoutSetTypeDefinition, usesSegmentedWorkoutCapture } from '../../constants/workoutSetTypes';
import type { DayExercise, ExerciseProgress } from '../../types';
import {
  formatDistanceMeters,
  formatDurationSeconds,
  formatEffortValue,
  formatPrescribedEffort,
  formatRepsTarget,
  formatTime,
  getCardioIntensityLabel,
  getExerciseClassLabel,
  getMovementSummaryLabel,
  isEditableEffortType,
  isMobilityOrWarmupExercise,
  isPlyometricExercise,
  isTimedMovementExercise,
  isTimedStrengthExercise,
  shouldShowStrengthEffort,
} from '../../utils/formatters';
import { formatWorkoutMetricValue } from '../../utils/workoutMetricInputs';
import { getExecutionKind, isExecutionLogged } from '../../utils/workoutSession';
import type { AuroraIconName } from '../aurora';

/** «Serie» or «bloque», in the forms the session's labels need. */
export const getExecutionUnit = (dayExercise: DayExercise) =>
  getExecutionKind(dayExercise) === 'strength'
    ? {
        name: 'serie',
        title: 'Serie',
        last: 'última serie',
        letter: 'S',
        plural: 'series',
        one: 'una serie',
        this: 'esta serie',
        fix: 'corregirla',
      }
    : {
        name: 'bloque',
        title: 'Bloque',
        last: 'último bloque',
        letter: 'B',
        plural: 'bloques',
        one: 'un bloque',
        this: 'este bloque',
        fix: 'corregirlo',
      };

/** The short tag beside an exercise's position: its set type, cardio kind or class. */
export const getExerciseTag = (dayExercise: DayExercise): string => {
  const kind = getExecutionKind(dayExercise);
  if (kind === 'cardio') {
    return dayExercise.cardio_subclass?.toUpperCase() || 'CARDIO';
  }
  if (kind === 'movement') {
    return getExerciseClassLabel(dayExercise.exercise?.exercise_class) ?? 'Movimiento';
  }
  return getWorkoutSetTypeDefinition(dayExercise.set_type).shortLabel;
};

export const getExerciseIcon = (dayExercise: DayExercise): AuroraIconName => {
  const kind = getExecutionKind(dayExercise);
  if (kind === 'cardio') {
    return 'heart-outline';
  }
  if (kind === 'movement') {
    return 'body-outline';
  }
  return isTimedStrengthExercise(dayExercise) ? 'timer-outline' : 'barbell-outline';
};

/** What the coach's adaptive plan suggests for the load, and why. */
export const getAdaptiveGuidanceCopy = (dayExercise: DayExercise) => {
  const guidance = dayExercise.adaptive_guidance;
  if (!guidance) {
    return null;
  }

  const deltaKg = Math.abs(guidance.delta_kg ?? 0);
  let title = 'Mantén la carga';
  if (guidance.recommended_action === 'increase' && deltaKg > 0) {
    title = `Sube ${formatWorkoutMetricValue('weight', deltaKg)} kg`;
  } else if (guidance.recommended_action === 'decrease' && deltaKg > 0) {
    title = `Reduce ${formatWorkoutMetricValue('weight', deltaKg)} kg`;
  }

  return {
    title,
    reason: guidance.reason_text?.trim() || null,
  };
};

/** The effort a strength exercise asks for, as the label of its tile: "RIR 1–2", "RIR 2", "75%". */
export const getEffortTargetLabel = (dayExercise: DayExercise): string => formatPrescribedEffort(dayExercise);

export type SetChipContent = {
  done: boolean;
  /** The headline of the chip: what was logged, or the target of a set still to do. */
  main: string;
  sub: string;
};

const compact = (value: number | null | undefined) => formatWorkoutMetricValue('weight', value ?? 0);

/** What one set or block of an exercise shows on its chip. */
export const describeSetChip = (
  dayExercise: DayExercise,
  progress: ExerciseProgress,
  setNumber: number,
): SetChipContent => {
  const kind = getExecutionKind(dayExercise);
  const done = isExecutionLogged(dayExercise, progress, setNumber);

  if (kind === 'cardio') {
    const block = (progress.cardio_blocks_data ?? []).find((item) => item.set_number === setNumber);
    if (!done || !block) {
      return { done, main: getCardioIntensityLabel(dayExercise), sub: done ? 'hecho' : 'meta' };
    }
    const parts = [
      block.duration_seconds > 0 ? formatDurationSeconds(block.duration_seconds) : null,
      (block.distance_meters ?? 0) > 0 ? formatDistanceMeters(block.distance_meters ?? 0) : null,
      (block.calories_burned ?? 0) > 0 ? `${compact(block.calories_burned)} cal` : null,
    ].filter((part): part is string => part != null);
    return { done, main: parts[0] ?? 'Hecho', sub: parts[1] ?? 'hecho' };
  }

  if (kind === 'movement') {
    const block = (progress.movement_blocks_data ?? []).find((item) => item.set_number === setNumber);
    if (!done || !block) {
      // A mobility block with no duration has no target of its own, only the count of the whole.
      if (isMobilityOrWarmupExercise(dayExercise) && !isTimedMovementExercise(dayExercise)) {
        return { done, main: done ? 'Hecho' : 'Por hacer', sub: done ? 'hecho' : 'sin medidas' };
      }
      return { done, main: getMovementSummaryLabel(dayExercise), sub: done ? 'hecho' : 'meta' };
    }
    if (isPlyometricExercise(dayExercise)) {
      const reach = block.height_cm ?? block.distance_cm ?? 0;
      return {
        done,
        main: (block.contacts_completed ?? 0) > 0 ? `${compact(block.contacts_completed)} cont` : 'Hecho',
        sub: reach > 0 ? `${compact(reach)} cm` : 'hecho',
      };
    }
    return {
      done,
      main: (block.duration_seconds ?? 0) > 0 ? formatDurationSeconds(block.duration_seconds ?? 0) : 'Hecho',
      sub: 'hecho',
    };
  }

  const isHold = isTimedStrengthExercise(dayExercise);
  const asksEffort = shouldShowStrengthEffort(dayExercise) && isEditableEffortType(dayExercise.effort_type);
  const setGroup = (progress.sets_data ?? []).find((item) => item.set_number === setNumber);

  if (!setGroup) {
    // A set still to do shows its target.
    const target = isHold
      ? formatTime(dayExercise.duration_seconds ?? 0)
      : (formatRepsTarget(dayExercise.reps_min, dayExercise.reps_max) ?? '—');
    return {
      done,
      main: target,
      sub: usesSegmentedWorkoutCapture(dayExercise.set_type)
        ? getWorkoutSetTypeDefinition(dayExercise.set_type).shortLabel
        : isHold
          ? 'meta'
          : getEffortTargetLabel(dayExercise),
    };
  }

  const weight = setGroup.best_weight_kg ?? setGroup.segments[0]?.weight_kg ?? 0;
  if ((setGroup.total_duration_seconds ?? 0) > 0) {
    return {
      done,
      main: formatTime(setGroup.total_duration_seconds ?? 0),
      sub: weight > 0 ? `${compact(weight)} kg` : 'hecho',
    };
  }
  if (setGroup.segment_count > 1) {
    return { done, main: `${setGroup.total_reps_completed} reps`, sub: `${setGroup.segment_count} seg` };
  }

  const segment = setGroup.segments[0];
  return {
    done,
    main: `${segment?.reps_completed ?? setGroup.total_reps_completed} × ${compact(weight)}`,
    // What the client reported; a logged set without effort reads «RIR —».
    sub: asksEffort ? formatEffortValue(dayExercise.effort_type, segment?.effort_value) : `${compact(weight)} kg`,
  };
};

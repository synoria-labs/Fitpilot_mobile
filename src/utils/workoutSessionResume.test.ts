import { describe, expect, it } from 'vitest';
import type { CurrentWorkoutState, DayExercise, ExerciseProgress } from '../types';
import { createWorkoutExecutionDraft, getResumeSetNumber, isExecutionLogged } from './workoutSession';

// Solo los campos que leen estas utilidades.
const strength = (overrides: Partial<DayExercise> = {}): DayExercise =>
  ({
    id: 'de-1',
    training_day_id: 'td-1',
    exercise_id: 'ex-1',
    exercise: { exercise_class: 'strength' },
    order_index: 0,
    phase: 'main',
    sets: 4,
    reps_min: 8,
    reps_max: 12,
    rest_seconds: 90,
    effort_type: 'RIR',
    effort_value: 2,
    set_type: 'straight',
    ...overrides,
  }) as DayExercise;

const loggedSet = (setNumber: number, weight: number) => ({
  day_exercise_id: 'de-1',
  set_number: setNumber,
  segment_count: 1,
  total_reps_completed: 8,
  segments: [
    {
      id: `log-${setNumber}`,
      workout_log_id: 'wl-1',
      day_exercise_id: 'de-1',
      set_number: setNumber,
      segment_index: 1,
      reps_completed: 8,
      weight_kg: weight,
      effort_value: 2,
      completed_at: '2026-11-12T15:00:00',
    },
  ],
});

const progressWith = (setNumbers: number[]): ExerciseProgress =>
  ({
    day_exercise_id: 'de-1',
    exercise_name: 'Press militar',
    total_sets: 4,
    completed_sets: setNumbers.length,
    is_completed: setNumbers.length >= 4,
    sets_data: setNumbers.map((setNumber) => loggedSet(setNumber, 40 + setNumber * 2.5)),
    cardio_blocks_data: [],
    movement_blocks_data: [],
  }) as ExerciseProgress;

const workoutWith = (progress: ExerciseProgress): CurrentWorkoutState =>
  ({
    workout_log: { id: 'wl-1', status: 'in_progress' },
    training_day: { id: 'td-1', exercises: [strength()] },
    training_day_name: 'Hombros',
    total_exercises: 1,
    completed_exercises: 0,
    exercises_progress: [progress],
  }) as unknown as CurrentWorkoutState;

describe('dónde se retoma un ejercicio', () => {
  it('en la primera serie sin registro', () => {
    expect(getResumeSetNumber(strength(), progressWith([]))).toBe(1);
    expect(getResumeSetNumber(strength(), progressWith([1, 2]))).toBe(3);
    // Una serie saltada se retoma antes que las que siguen.
    expect(getResumeSetNumber(strength(), progressWith([1, 3]))).toBe(2);
  });

  it('en la última cuando ya están todas', () => {
    expect(getResumeSetNumber(strength(), progressWith([1, 2, 3, 4]))).toBe(4);
  });

  it('sabe qué series tienen registro', () => {
    const progress = progressWith([1, 2]);
    expect(isExecutionLogged(strength(), progress, 2)).toBe(true);
    expect(isExecutionLogged(strength(), progress, 3)).toBe(false);
  });
});

describe('borrador al abrir un ejercicio', () => {
  it('abre la serie pendiente con la carga de la anterior cuando se pide retomar', () => {
    const draft = createWorkoutExecutionDraft(workoutWith(progressWith([1, 2])), undefined, {
      resumePendingSet: true,
      strengthPrefillStrategy: 'previousCompletedSet',
    });
    expect(draft?.currentSetNumber).toBe(3);
    const segment = draft?.kind === 'strength' ? draft.currentSegments[0] : null;
    expect(segment?.weight_kg).toBe(45);
    // La carga se copia; el RIR que se sintió en la serie anterior, no.
    expect(segment?.effort_value).toBeNull();
  });

  it('sin esa opción sigue abriendo la primera serie, como antes', () => {
    expect(createWorkoutExecutionDraft(workoutWith(progressWith([1, 2])))?.currentSetNumber).toBe(1);
  });

  it('una serie pedida explícitamente manda sobre la pendiente', () => {
    const draft = createWorkoutExecutionDraft(
      workoutWith(progressWith([1, 2])),
      { exerciseIndex: 0, setNumber: 1 },
      { resumePendingSet: true },
    );
    expect(draft?.currentSetNumber).toBe(1);
  });
});

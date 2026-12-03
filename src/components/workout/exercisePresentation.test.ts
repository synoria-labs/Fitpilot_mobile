import { describe, expect, it } from 'vitest';
import type { DayExercise, ExerciseProgress } from '../../types';
import { formatExercisePrescription } from '../../utils/trainingSplit';
import { describeSetChip, getExerciseTag, getExecutionUnit } from './exercisePresentation';

// Solo los campos que leen estas utilidades.
const exercise = (overrides: Partial<DayExercise> = {}): DayExercise =>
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

const progress = (sets: { setNumber: number; reps: number; weight: number; effort: number | null }[]) =>
  ({
    day_exercise_id: 'de-1',
    exercise_name: 'Press militar',
    total_sets: 4,
    completed_sets: sets.length,
    is_completed: false,
    sets_data: sets.map(({ setNumber, reps, weight, effort }) => ({
      day_exercise_id: 'de-1',
      set_number: setNumber,
      segment_count: 1,
      total_reps_completed: reps,
      best_weight_kg: weight,
      segments: [
        {
          id: `log-${setNumber}`,
          workout_log_id: 'wl-1',
          day_exercise_id: 'de-1',
          set_number: setNumber,
          segment_index: 1,
          reps_completed: reps,
          weight_kg: weight,
          effort_value: effort,
          completed_at: '2026-11-12T15:00:00',
        },
      ],
    })),
    cardio_blocks_data: [],
    movement_blocks_data: [],
  }) as unknown as ExerciseProgress;

describe('fichas de series', () => {
  it('una serie hecha dice lo que se registró, y «RIR —» si no se puso', () => {
    const logged = progress([
      { setNumber: 1, reps: 8, weight: 45, effort: 2 },
      { setNumber: 2, reps: 7, weight: 45, effort: null },
    ]);
    expect(describeSetChip(exercise(), logged, 1)).toEqual({ done: true, main: '8 × 45', sub: 'RIR 2' });
    expect(describeSetChip(exercise(), logged, 2)).toEqual({ done: true, main: '7 × 45', sub: 'RIR —' });
  });

  it('una serie pendiente muestra su objetivo', () => {
    expect(describeSetChip(exercise(), progress([]), 3)).toEqual({ done: false, main: '8–12', sub: 'RIR 2' });
    const range = exercise({ effort_value_min: 1, effort_value_max: 2 });
    expect(describeSetChip(range, progress([]), 3)).toEqual({ done: false, main: '8–12', sub: 'RIR 1–2' });
  });

  it('un bloque de movilidad sin duración no promete una meta', () => {
    const mobility = exercise({ exercise: { exercise_class: 'mobility' }, reps_min: null, reps_max: null, sets: 3 } as Partial<DayExercise>);
    expect(describeSetChip(mobility, progress([]), 1)).toEqual({ done: false, main: 'Por hacer', sub: 'sin medidas' });
  });

  it('un isométrico cuenta en tiempo', () => {
    const plank = exercise({ reps_min: null, reps_max: null, duration_seconds: 45 });
    expect(describeSetChip(plank, progress([]), 1)).toEqual({ done: false, main: '0:45', sub: 'meta' });
  });
});

describe('nombres del ejercicio', () => {
  it('pone la unidad de registro según el tipo', () => {
    expect(getExecutionUnit(exercise()).title).toBe('Serie');
    expect(getExecutionUnit(exercise({ exercise: { exercise_class: 'mobility' } } as Partial<DayExercise>)).title).toBe(
      'Bloque',
    );
  });

  it('etiqueta el tipo de serie o la clase de ejercicio', () => {
    expect(getExerciseTag(exercise())).toBe('NORMAL');
    expect(getExerciseTag(exercise({ exercise: { exercise_class: 'mobility' } } as Partial<DayExercise>))).toBe(
      'Movilidad',
    );
  });

  it('la prescripción lleva el esfuerzo pautado', () => {
    expect(formatExercisePrescription(exercise())).toBe('4 × 8–12 · RIR 2');
    expect(formatExercisePrescription(exercise({ effort_value_min: 1, effort_value_max: 2 }))).toBe(
      '4 × 8–12 · RIR 1–2',
    );
  });

  it('un bloque de movilidad sin duración no repite su conteo', () => {
    const mobility = (overrides: Partial<DayExercise>) =>
      exercise({ exercise: { exercise_class: 'mobility' }, reps_min: null, reps_max: null, ...overrides } as Partial<DayExercise>);
    expect(formatExercisePrescription(mobility({ sets: 3 }))).toBe('3 bloques');
    expect(formatExercisePrescription(mobility({ sets: 3, duration_seconds: 300 }))).toMatch(/^3 × /);
  });
});

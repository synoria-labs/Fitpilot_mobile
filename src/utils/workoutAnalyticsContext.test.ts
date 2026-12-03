import { describe, expect, it } from 'vitest';
import { getContextItemsForScope, type WorkoutAnalyticsHistoricalProgram } from './workoutAnalyticsContext';

// Only the fields the titles read.
const program = (microcycle: Record<string, unknown>) =>
  ({
    summary: { id: 'p1', name: 'Rutina', objective: 'Hipertrofia', start_date: '2026-10-02', end_date: '2026-12-31' },
    detail: {},
    mesocycles: [
      {
        id: 'm1',
        name: 'Bloque 1',
        block_number: 1,
        start_date: '2026-10-02',
        end_date: '2026-10-29',
        microcycles: [{ id: 'w2', start_date: '2026-10-10', end_date: '2026-10-16', ...microcycle }],
      },
    ],
  }) as unknown as WorkoutAnalyticsHistoricalProgram;

describe('títulos del contexto del plan', () => {
  it('usa la posición de la semana cuando llega', () => {
    const [item] = getContextItemsForScope('microcycle', [program({ week_number: 2, name: 'Semana de carga' })]);
    expect(item.title).toBe('Microciclo 2');
  });

  it('sin posición toma el nombre en lugar de «undefined»', () => {
    const [item] = getContextItemsForScope('microcycle', [program({ name: 'Microciclo 2' })]);
    expect(item.title).toBe('Microciclo 2');
    expect(item.subtitle).toBe('Bloque 1 - Rutina');
  });
});

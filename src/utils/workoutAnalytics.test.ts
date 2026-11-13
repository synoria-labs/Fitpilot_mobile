import { describe, expect, it } from 'vitest';
import {
  buildNextRepRangeDraft,
  buildRepRangeDraftLabel,
  formatRepRangeLabel,
  formatVolume,
  getRepRangeDraftSpan,
  validateRepRangeDrafts,
  type RepRangeDraft,
} from './workoutAnalytics';

const draft = (minReps: string, maxReps: string, index = 0): RepRangeDraft => ({
  id: `range_${index + 1}`,
  minReps,
  maxReps,
  colorToken: 'navy',
});

describe('etiquetas de rangos', () => {
  it('escribe el rango guardado con raya', () => {
    expect(formatRepRangeLabel('8-12')).toBe('8–12');
    expect(formatRepRangeLabel('13+')).toBe('13+');
  });

  it('nombra el rango que se edita en repeticiones', () => {
    expect(buildRepRangeDraftLabel(draft('8', '12'))).toBe('8–12 reps');
    expect(buildRepRangeDraftLabel(draft('13', ''))).toBe('13+ reps');
    expect(buildRepRangeDraftLabel(draft('9', '5'))).toBe('Rango inválido');
  });
});

describe('barra de reparto', () => {
  it('mide cada rango sobre una escala que acaba en 20', () => {
    expect(getRepRangeDraftSpan(draft('1', '4'), 20)).toBe(4);
    expect(getRepRangeDraftSpan(draft('13', ''), 20)).toBe(8);
    // Un rango que pasa del final ocupa solo lo que queda de la escala.
    expect(getRepRangeDraftSpan(draft('18', '30'), 20)).toBe(3);
  });
});

describe('validación de rangos', () => {
  it('mantiene el orden de los mensajes', () => {
    expect(validateRepRangeDrafts([draft('1', '')])).toBe('Debes tener entre 2 y 6 rangos.');
    expect(validateRepRangeDrafts([draft('0', '4'), draft('5', '', 1)])).toBe(
      'Todos los rangos deben iniciar en 1 o más.',
    );
    expect(validateRepRangeDrafts([draft('1', '4'), draft('6', '', 1)])).toBe(
      'Los rangos deben ser contiguos, ordenados y sin huecos.',
    );
    expect(validateRepRangeDrafts([draft('1', ''), draft('2', '', 1)])).toBe(
      'Solo el último rango puede quedar abierto.',
    );
    expect(validateRepRangeDrafts([draft('1', '4'), draft('5', '', 1)])).toBeNull();
  });

  it('agrega un rango cerrando el último abierto', () => {
    const next = buildNextRepRangeDraft([draft('1', '7'), draft('8', '', 1)]);
    expect(next.map((item) => [item.minReps, item.maxReps])).toEqual([
      ['1', '7'],
      ['8', '10'],
      ['11', ''],
    ]);
  });
});

describe('formatVolume', () => {
  it('cambia a toneladas al pasar la tonelada', () => {
    expect(formatVolume(960)).toBe('960 kg');
    expect(formatVolume(1400)).toBe('1.4 t');
  });
});

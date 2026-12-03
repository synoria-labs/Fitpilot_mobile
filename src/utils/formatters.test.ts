import { describe, expect, it } from 'vitest';
import {
  formatCount,
  formatDecimal,
  formatEffortValue,
  formatHoursMinutes,
  formatInteger,
  formatRepsTarget,
  formatSigned,
  formatTime,
  getExerciseClassLabel,
  normalizeText,
} from './formatters';

describe('formatInteger', () => {
  it('rounds and groups thousands the Mexican way', () => {
    expect(formatInteger(2150.4)).toBe('2,150');
    expect(formatInteger(89.6)).toBe('90');
  });
});

describe('formatDecimal', () => {
  it('always shows one decimal', () => {
    expect(formatDecimal(9)).toBe('9.0');
    expect(formatDecimal(12.45)).toBe('12.5');
    expect(formatDecimal(1234.56)).toBe('1,234.6');
  });
});

describe('formatCount', () => {
  it('picks the singular only for one', () => {
    expect(formatCount(1, 'sesión', 'sesiones')).toBe('1 sesión');
    expect(formatCount(0, 'sesión', 'sesiones')).toBe('0 sesiones');
    expect(formatCount(1200, 'paso', 'pasos')).toBe('1,200 pasos');
  });
});

describe('formatSigned', () => {
  it('puts a plus or a true minus in front, and nothing for zero', () => {
    expect(formatSigned(3, '3 pts')).toBe('+3 pts');
    expect(formatSigned(-2, '2 kg')).toBe('−2 kg');
    expect(formatSigned(0, '0%')).toBe('0%');
  });
});

describe('normalizeText', () => {
  it('compares names without case, accents or outer spaces', () => {
    expect(normalizeText('  Colación Matutina ')).toBe('colacion matutina');
    expect(normalizeText('Alimentos Libres de Energía')).toBe('alimentos libres de energia');
    expect(normalizeText(null)).toBe('');
  });
});

describe('formatTime', () => {
  it('reads as a clock and adds the hours only past one', () => {
    expect(formatTime(45)).toBe('0:45');
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(3840)).toBe('1:04:00');
    expect(formatTime(-3)).toBe('0:00');
    expect(formatTime(59.8)).toBe('0:59');
  });
});

describe('formatHoursMinutes', () => {
  it('keeps hours and minutes apart', () => {
    expect(formatHoursMinutes(45)).toBe('45 min');
    expect(formatHoursMinutes(63)).toBe('1 h 3 min');
    expect(formatHoursMinutes(120)).toBe('2 h 0 min');
  });
});

describe('formatRepsTarget', () => {
  it('writes a range with a dash and a single value as is', () => {
    expect(formatRepsTarget(8, 12)).toBe('8–12');
    expect(formatRepsTarget(10, 10)).toBe('10');
    expect(formatRepsTarget(null, 15)).toBe('15');
    expect(formatRepsTarget(null, null)).toBeNull();
  });
});

describe('formatEffortValue', () => {
  it('leaves a dash where nothing was logged', () => {
    expect(formatEffortValue('RIR', 1.5)).toBe('RIR 1.5');
    expect(formatEffortValue('RIR', null)).toBe('RIR —');
    expect(formatEffortValue('percentage', 75)).toBe('75%');
    expect(formatEffortValue('percentage', undefined)).toBe('—');
  });
});

describe('getExerciseClassLabel', () => {
  it('names the kind of work', () => {
    expect(getExerciseClassLabel('mobility')).toBe('Movilidad');
    expect(getExerciseClassLabel('plyometric')).toBe('Pliometría');
    expect(getExerciseClassLabel(null)).toBeNull();
  });
});

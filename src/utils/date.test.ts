import { describe, expect, it } from 'vitest';
import { formatLocalShortDateRange, parseServerTimestamp } from './date';

describe('formatLocalShortDateRange', () => {
  it('names the month once when both days share it', () => {
    expect(formatLocalShortDateRange('2026-10-19', '2026-10-25')).toBe('19 – 25 oct');
  });

  it('names both months across a change of month', () => {
    expect(formatLocalShortDateRange('2026-10-26', '2026-11-01')).toBe('26 oct – 1 nov');
  });

  it('keeps the end it has when the other is missing', () => {
    expect(formatLocalShortDateRange(null, '2026-11-01')).toBe('1 nov');
    expect(formatLocalShortDateRange('2026-10-26', null)).toBe('26 oct');
    expect(formatLocalShortDateRange(null, null)).toBe('');
  });
});

describe('parseServerTimestamp', () => {
  it('reads a timestamp without a zone as UTC', () => {
    expect(parseServerTimestamp('2026-11-12T15:30:00')).toBe(Date.UTC(2026, 10, 12, 15, 30, 0));
    expect(parseServerTimestamp('2026-11-12T15:30:00.250')).toBe(Date.UTC(2026, 10, 12, 15, 30, 0, 250));
  });

  it('respects a zone that is given', () => {
    expect(parseServerTimestamp('2026-11-12T15:30:00Z')).toBe(Date.UTC(2026, 10, 12, 15, 30, 0));
    expect(parseServerTimestamp('2026-11-12T09:30:00-06:00')).toBe(Date.UTC(2026, 10, 12, 15, 30, 0));
  });

  it('returns null for nothing or nonsense', () => {
    expect(parseServerTimestamp(null)).toBeNull();
    expect(parseServerTimestamp('  ')).toBeNull();
    expect(parseServerTimestamp('ayer')).toBeNull();
  });
});

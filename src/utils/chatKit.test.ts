import { describe, expect, it } from 'vitest';
import type { AuroraTokens } from '../theme/aurora';
import {
  endsChatGroup,
  formatChatDateLabel,
  formatChatTime,
  startsChatDay,
  startsChatGroup,
  getChatIdentityTone,
  getChatInitials,
} from './chatKit';

describe('getChatIdentityTone', () => {
  it('gives the care team blue and the copilot violet', () => {
    // The theme module loads fonts, so the test builds just the tones it reads.
    const blue = { tone: 'blue' };
    const violet = { tone: 'violet' };
    const aurora = { tones: { blue, violet } } as unknown as AuroraTokens;
    expect(getChatIdentityTone(aurora, 'professional')).toBe(blue);
    expect(getChatIdentityTone(aurora, 'copilot')).toBe(violet);
  });
});

describe('formatChatTime', () => {
  it('is empty for a missing or broken date', () => {
    expect(formatChatTime(null)).toBe('');
    expect(formatChatTime(undefined)).toBe('');
    expect(formatChatTime('not a date')).toBe('');
  });

  it('shows hours and minutes for a real date', () => {
    expect(formatChatTime('2026-12-18T15:05:00.000Z')).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe('getChatInitials', () => {
  it('takes the first letter of name and last name', () => {
    expect(getChatInitials('Ana', 'Ríos', 'Ana Ríos')).toBe('AR');
  });

  it('falls back to the display name when there are no parts', () => {
    expect(getChatInitials(null, '  ', 'luis')).toBe('L');
  });
});

describe('startsChatGroup and endsChatGroup', () => {
  type Item = { from: string; at: string };
  const day1 = new Date(2026, 11, 18, 9, 0).toISOString();
  const day2 = new Date(2026, 11, 19, 9, 0).toISOString();
  const items: Item[] = [
    { from: 'ana', at: day1 },
    { from: 'ana', at: day1 },
    { from: 'me', at: day1 },
    { from: 'me', at: day2 },
    { from: 'ana', at: day2 },
    { from: 'luis', at: day2 },
  ];
  const sender = (item: Item) => item.from;
  const dateOf = (item: Item) => item.at;

  it('opens a group where the sender changes', () => {
    expect(items.map((_, index) => startsChatGroup(items, index, sender))).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
    ]);
  });

  it('closes a group where the sender changes', () => {
    expect(items.map((_, index) => endsChatGroup(items, index, sender))).toEqual([
      false,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it('splits a group at a new day when given the dates', () => {
    expect(startsChatGroup(items, 3, sender, dateOf)).toBe(true);
    expect(endsChatGroup(items, 2, sender, dateOf)).toBe(true);
  });

  it('is false for an index out of range', () => {
    expect(startsChatGroup(items, 10, sender)).toBe(false);
    expect(endsChatGroup(items, -1, sender)).toBe(false);
  });
});

describe('formatChatDateLabel', () => {
  const now = new Date(2026, 11, 18, 17, 30);

  it('says Hoy and Ayer for the last two days', () => {
    expect(formatChatDateLabel(new Date(2026, 11, 18, 8, 0).toISOString(), now)).toBe('Hoy');
    expect(formatChatDateLabel(new Date(2026, 11, 17, 23, 0).toISOString(), now)).toBe('Ayer');
  });

  it('gives an older day by its date and a broken one as empty', () => {
    expect(formatChatDateLabel(new Date(2026, 11, 2, 9, 0).toISOString(), now)).not.toMatch(/Hoy|Ayer/);
    expect(formatChatDateLabel('nope', now)).toBe('');
  });
});

describe('startsChatDay', () => {
  it('puts a chip before the first message and at each new day', () => {
    const items = [
      new Date(2026, 11, 17, 9, 0).toISOString(),
      new Date(2026, 11, 17, 18, 0).toISOString(),
      new Date(2026, 11, 18, 8, 0).toISOString(),
    ];
    expect(items.map((_, index) => startsChatDay(items, index, (item) => item))).toEqual([
      true,
      false,
      true,
    ]);
  });
});

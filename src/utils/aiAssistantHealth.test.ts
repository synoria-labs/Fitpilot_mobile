import { describe, expect, it } from 'vitest';
import {
  AI_ASSISTANT_HEALTH_CONSENT_VERSION,
  describeAiAssistantHealthConsent,
  isAiAssistantHealthTextOutdated,
  toAiAssistantHealthConsent,
} from './aiAssistantHealth';
import {
  AI_ASSISTANT_UI_CAPABILITIES,
  formatAiAssistantHealthValue,
  sanitizeAiAssistantPart,
  validateHealthTrendV1,
} from './aiAssistantParts';

const card = {
  metric: 'steps',
  label: 'Pasos',
  unit: 'pasos',
  range: '14d',
  points: [
    { date: '2026-12-18', value: 8000 },
    { date: '2026-12-19', value: 9200 },
  ],
  days: 14,
  days_with_data: 2,
  average: 8600,
  min: 8000,
  max: 9200,
};

describe('health_trend@1', () => {
  it('is announced to the backend', () => {
    expect(AI_ASSISTANT_UI_CAPABILITIES).toContain('health_trend@1');
  });

  it('accepts a valid card and drops a malformed one', () => {
    expect(validateHealthTrendV1(card)).toEqual(card);
    expect(validateHealthTrendV1({ ...card, metric: 'glucose_avg_mg_dl' })).toBeNull();
    expect(validateHealthTrendV1({ ...card, points: [] })).toBeNull();
    expect(
      sanitizeAiAssistantPart({
        type: 'ui',
        id: 'ui_1',
        component: 'health_trend',
        version: 1,
        props: card,
        summary: 'Salud conectada: Pasos, promedio 8,600 pasos al día',
      }),
    ).not.toBeNull();
  });

  it('formats values as the card shows them', () => {
    expect(formatAiAssistantHealthValue(8600, 'pasos')).toBe('8,600 pasos');
    expect(formatAiAssistantHealthValue(7.25, 'h')).toBe('7.3 h');
    expect(formatAiAssistantHealthValue(92, '%')).toBe('92%');
  });
});

describe('health consent', () => {
  it('reads the backend answer with every category, off by default', () => {
    const consent = toAiAssistantHealthConsent({
      text_version: 1,
      categories: [{ category: 'sleep', granted: true, granted_at: '2026-12-19T20:00:00.000Z' }],
      has_health_data: true,
    });
    expect(consent?.categories).toEqual([
      { category: 'activity', granted: false, grantedAt: null },
      { category: 'sleep', granted: true, grantedAt: '2026-12-19T20:00:00.000Z' },
      { category: 'heart', granted: false, grantedAt: null },
    ]);
    expect(consent && isAiAssistantHealthTextOutdated(consent)).toBe(false);
    expect(toAiAssistantHealthConsent({ categories: [] })).toBeNull();
  });

  it('knows when the backend asks for a newer text', () => {
    const consent = toAiAssistantHealthConsent({
      text_version: AI_ASSISTANT_HEALTH_CONSENT_VERSION + 1,
      categories: [],
    });
    expect(consent && isAiAssistantHealthTextOutdated(consent)).toBe(true);
  });

  it('names the phone store and who receives the data', () => {
    expect(describeAiAssistantHealthConsent('ios').intro).toContain('Apple Salud');
    expect(describeAiAssistantHealthConsent('android').intro).toContain('Health Connect');
    expect(describeAiAssistantHealthConsent('ios').points.join(' ')).toContain('Google (Gemini)');
  });
});

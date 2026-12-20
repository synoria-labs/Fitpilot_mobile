import { describe, expect, it } from 'vitest';
import {
  AI_ASSISTANT_CONSENT_VERSION,
  isAiAssistantConsentRequiredError,
  shouldOfferAiAssistantSetup,
  toAiAssistantStatus,
} from './aiAssistantConsent';

const status = (overrides: Record<string, unknown> = {}, consent: Record<string, unknown> = {}) => ({
  available: true,
  provider: 'gemini',
  consent: { text_version: AI_ASSISTANT_CONSENT_VERSION, granted: false, granted_at: null, ...consent },
  ...overrides,
});

describe('copilot consent status', () => {
  it('reads the backend status', () => {
    expect(toAiAssistantStatus(status({}, { granted: true, granted_at: '2026-12-20T18:00:00Z' }))).toEqual({
      available: true,
      provider: 'gemini',
      consent: { textVersion: 1, granted: true, grantedAt: '2026-12-20T18:00:00Z' },
    });
    expect(toAiAssistantStatus({ available: true })).toBeNull();
    expect(toAiAssistantStatus(null)).toBeNull();
  });

  it('does not count a grant of another text version', () => {
    const parsed = toAiAssistantStatus(
      status({}, { text_version: AI_ASSISTANT_CONSENT_VERSION + 1, granted: true }),
    );
    expect(parsed?.consent.granted).toBe(false);
  });

  it('offers the onboarding step only when the copilot is on and not accepted', () => {
    expect(shouldOfferAiAssistantSetup(toAiAssistantStatus(status()))).toBe(true);
    expect(shouldOfferAiAssistantSetup(toAiAssistantStatus(status({ available: false })))).toBe(false);
    expect(shouldOfferAiAssistantSetup(toAiAssistantStatus(status({}, { granted: true })))).toBe(false);
    expect(shouldOfferAiAssistantSetup(null)).toBe(false);
  });

  it('recognises the backend refusal for a missing consent', () => {
    expect(isAiAssistantConsentRequiredError({ message: '', code: 'AI_ASSISTANT_CONSENT_REQUIRED' })).toBe(true);
    expect(isAiAssistantConsentRequiredError({ message: '', status: 403 })).toBe(false);
  });
});

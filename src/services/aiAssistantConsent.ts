import AsyncStorage from '@react-native-async-storage/async-storage';
import { nutritionClient } from './api';
import {
  AI_ASSISTANT_CONSENT_VERSION,
  toAiAssistantConsentState,
  toAiAssistantStatus,
  type AiAssistantConsentState,
  type AiAssistantStatus,
} from '../utils/aiAssistantConsent';

// A short wait: this runs on the way into the app and must never hold it.
const STATUS_TIMEOUT_MS = 6_000;

const SETUP_KEY_PREFIX = 'fitpilot:ai-assistant:setup:v1:';
const HANDLED_VALUE = 'handled';
const setupKey = (userId: string) => `${SETUP_KEY_PREFIX}${encodeURIComponent(userId)}`;

let cached: { userId: string; status: AiAssistantStatus } | null = null;

/**
 * Whether the copilot is on and the client accepted the current text. Null
 * when the backend has no /status yet (older deploy) or cannot be reached:
 * callers then let the client through, and the chat endpoint still refuses a
 * question without consent.
 */
export const getAiAssistantStatus = async (
  userId: string,
  options: { fresh?: boolean } = {},
): Promise<AiAssistantStatus | null> => {
  if (!options.fresh && cached?.userId === userId) return cached.status;
  try {
    const status = toAiAssistantStatus(
      await nutritionClient.get<unknown>('/ai-assistant/status', {
        timeout: STATUS_TIMEOUT_MS,
        skipErrorLogging: true,
      }),
    );
    if (status) cached = { userId, status };
    return status;
  } catch {
    return null;
  }
};

/** After a refusal for a missing consent, so the next open asks again. */
export const forgetAiAssistantStatus = () => {
  cached = null;
};

export const setAiAssistantConsent = async (
  userId: string,
  granted: boolean,
): Promise<AiAssistantConsentState> => {
  const consent = toAiAssistantConsentState(
    await nutritionClient.put<unknown>('/ai-assistant/consent', {
      granted,
      text_version: AI_ASSISTANT_CONSENT_VERSION,
    }),
  );
  if (!consent) throw new Error('Invalid assistant consent');
  if (cached?.userId === userId) {
    cached = { userId, status: { ...cached.status, consent } };
  }
  return consent;
};

/**
 * The onboarding step was shown on this phone (accepted or «Ahora no»), so
 * the app does not open it again at every launch. It lives in AsyncStorage
 * like the Salud conectada marker: it goes with the app on a new install.
 * The assistant still asks for the consent when the client opens it.
 */
export const hasHandledAiAssistantSetup = async (userId: string): Promise<boolean> => {
  try {
    return (await AsyncStorage.getItem(setupKey(userId))) === HANDLED_VALUE;
  } catch {
    return true;
  }
};

export const markAiAssistantSetupHandled = async (userId: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(setupKey(userId), HANDLED_VALUE);
  } catch {
    // Best effort: at worst the step shows once more.
  }
};

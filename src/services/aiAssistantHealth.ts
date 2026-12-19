import AsyncStorage from '@react-native-async-storage/async-storage';
import { nutritionClient } from './api';
import {
  AI_ASSISTANT_HEALTH_CONSENT_VERSION,
  toAiAssistantHealthConsent,
  type AiAssistantHealthCategory,
  type AiAssistantHealthConsent,
} from '../utils/aiAssistantHealth';

// Same prefix as the conversation cache in aiAssistantConversations.ts.
const MESSAGES_PREFIX = (userId: string) => `fitpilot:cache:ai-assistant:messages:v1:${userId}:`;

const parse = (value: unknown): AiAssistantHealthConsent => {
  const consent = toAiAssistantHealthConsent(value);
  if (!consent) throw new Error('Invalid health consent');
  return consent;
};

export const getAiAssistantHealthConsent = async (): Promise<AiAssistantHealthConsent> =>
  parse(await nutritionClient.get<unknown>('/ai-assistant/health-consent'));

export const setAiAssistantHealthConsent = async (
  category: AiAssistantHealthCategory,
  granted: boolean,
): Promise<AiAssistantHealthConsent> =>
  parse(
    await nutritionClient.put<unknown>('/ai-assistant/health-consent', {
      category,
      granted,
      text_version: AI_ASSISTANT_HEALTH_CONSENT_VERSION,
    }),
  );

/**
 * After a revocation the server removes the health cards from the saved
 * conversations; the copies on this phone go too, and come back from the
 * server without them the next time a conversation opens.
 */
export const clearCachedAiAssistantConversationMessages = async (userId: string) => {
  try {
    const prefix = MESSAGES_PREFIX(userId);
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  } catch {
    // Best-effort cache.
  }
};

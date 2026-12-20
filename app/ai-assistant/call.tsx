import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AiAssistantCallScreen } from '../../src/components/ai-assistant/AiAssistantCallScreen';

/** A live call with the copilot, from a conversation or from a new one. */
export default function AiAssistantCallRoute() {
  const { conversationId } = useLocalSearchParams<{ conversationId?: string }>();
  const id = typeof conversationId === 'string' && conversationId && conversationId !== 'new' ? conversationId : null;
  return <AiAssistantCallScreen key={id ?? 'new'} conversationId={id} />;
}

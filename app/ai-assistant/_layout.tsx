import React from 'react';
import { Stack } from 'expo-router';
import { ProtectedRoute } from '../../src/components/common';

export default function AiAssistantLayout() {
  return (
    <ProtectedRoute>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="[conversationId]" />
        <Stack.Screen name="memory" />
        <Stack.Screen name="shares" />
        <Stack.Screen name="health" />
      </Stack>
    </ProtectedRoute>
  );
}

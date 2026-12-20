import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ProtectedRoute } from '../../src/components/common';
import { AiAssistantConsentForm } from '../../src/components/ai-assistant/AiAssistantConsentForm';
import {
  getAiAssistantStatus,
  markAiAssistantSetupHandled,
} from '../../src/services/aiAssistantConsent';
import { useAuthStore } from '../../src/store/authStore';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';

type Door = 'checking' | 'open' | 'consent' | 'off';

export default function AiAssistantLayout() {
  return (
    <ProtectedRoute>
      <AiAssistantDoor>
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="[conversationId]" />
          <Stack.Screen name="memory" />
          <Stack.Screen name="shares" />
          <Stack.Screen name="health" />
          <Stack.Screen name="privacy" />
          {/* A call keeps the screen: no swipe back that would hang up by accident. */}
          <Stack.Screen
            name="call"
            options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
          />
        </Stack>
      </AiAssistantDoor>
    </ProtectedRoute>
  );
}

/**
 * The copilot opens only with the client's consent to the current text. A
 * client who chose «Ahora no» at the end of onboarding, or whose consent text
 * changed, sees it here first. With no answer from /status (older backend or
 * no connection) the assistant opens as before: the chat endpoint still
 * refuses a question without consent.
 */
function AiAssistantDoor({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ? String(user.id) : null;
  const [door, setDoor] = useState<Door>('checking');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void getAiAssistantStatus(userId).then((status) => {
      if (cancelled) return;
      if (!status) setDoor('open');
      else if (!status.available) setDoor('off');
      else setDoor(status.consent.granted ? 'open' : 'consent');
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (door === 'open') return <>{children}</>;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={8}
          style={styles.headerButton}
        >
          <Ionicons name="chevron-back" size={22} color={aurora.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Asistente FitPilot</Text>
      </View>
      {door === 'checking' || !userId ? (
        <View style={styles.center}>
          <ActivityIndicator color={aurora.muted} />
        </View>
      ) : door === 'off' ? (
        <View style={styles.center}>
          <Text style={styles.message}>
            El asistente no está disponible por ahora. Vuelve a intentarlo más tarde.
          </Text>
        </View>
      ) : (
        <AiAssistantConsentForm
          userId={userId}
          offerHealth={user?.connectedHealthSetupStatus === 'completed'}
          onDone={(accepted) => {
            if (!accepted) {
              router.back();
              return;
            }
            void markAiAssistantSetupHandled(userId);
            setDoor('open');
          }}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: aurora.ground },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    headerButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.surface,
      borderWidth: 1,
      borderColor: aurora.border,
    },
    headerTitle: { ...auroraFont('extrabold'), flex: 1, fontSize: 18, color: aurora.text },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    message: {
      ...auroraFont('medium'),
      fontSize: 14.5,
      lineHeight: 21,
      textAlign: 'center',
      color: aurora.muted,
    },
  });
};

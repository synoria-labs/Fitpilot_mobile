import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AiAssistantConsentForm } from '../src/components/ai-assistant/AiAssistantConsentForm';
import {
  getAiAssistantStatus,
  markAiAssistantSetupHandled,
} from '../src/services/aiAssistantConsent';
import { useAuthStore } from '../src/store/authStore';
import { useAppTheme, useThemedStyles } from '../src/theme';
import { auroraFont, getAuroraTokens } from '../src/theme/aurora';
import { shouldOfferAiAssistantSetup } from '../src/utils/aiAssistantConsent';

/**
 * Last onboarding step, after Salud conectada: the copilot's consent, and the
 * health groups it may read when the client connected Apple Salud or Health
 * Connect. Accepting leaves the copilot ready to answer; «Ahora no» goes on
 * to the app, and the assistant asks again the first time it is opened.
 * When the copilot is off or already accepted, this step goes straight on.
 */
export default function CopilotSetupScreen() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ? String(user.id) : null;
  const [ready, setReady] = useState(false);

  const leave = useCallback(async () => {
    if (userId) await markAiAssistantSetupHandled(userId);
    router.replace('/(tabs)');
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      router.replace('/');
      return;
    }
    let cancelled = false;
    void getAiAssistantStatus(userId, { fresh: true }).then((status) => {
      if (cancelled) return;
      if (shouldOfferAiAssistantSetup(status)) {
        setReady(true);
      } else {
        void leave();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [leave, userId]);

  if (!ready || !userId) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.center]}>
        <ActivityIndicator color={aurora.muted} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Último paso</Text>
        <Text style={styles.subtitle}>
          Activa tu asistente de IA para resolver dudas de tu plan cuando quieras.
        </Text>
      </View>
      <AiAssistantConsentForm
        userId={userId}
        offerHealth={user?.connectedHealthSetupStatus === 'completed'}
        onDone={() => void leave()}
      />
    </SafeAreaView>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: aurora.ground },
    center: { alignItems: 'center', justifyContent: 'center' },
    header: { paddingHorizontal: 20, paddingTop: 12, gap: 4 },
    eyebrow: {
      ...auroraFont('bold'),
      fontSize: 12,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: aurora.tones.violet.ink,
    },
    subtitle: { ...auroraFont('medium'), fontSize: 13.5, lineHeight: 19, color: aurora.muted },
  });
};

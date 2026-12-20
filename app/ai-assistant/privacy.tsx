import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton } from '../../src/components/aurora';
import { AiAssistantConsentForm } from '../../src/components/ai-assistant/AiAssistantConsentForm';
import {
  getAiAssistantStatus,
  setAiAssistantConsent,
} from '../../src/services/aiAssistantConsent';
import { useAuthStore } from '../../src/store/authStore';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';
import { describeAiAssistantError } from '../../src/utils/aiAssistant';
import {
  AI_ASSISTANT_CONSENT_TEXT,
  AI_ASSISTANT_PRIVACY_URL,
  type AiAssistantStatus,
} from '../../src/utils/aiAssistantConsent';
import type { ApiError } from '../../src/types';

const formatDate = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
};

/**
 * «Privacidad»: what the client accepted, when, and the way to take it back.
 * Revoking stops new answers at once; conversations and memories stay until
 * the client deletes them, and the data stays in FitPilot as before.
 */
export default function AiAssistantPrivacyRoute() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ? String(user.id) : null;
  const [status, setStatus] = useState<AiAssistantStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = AI_ASSISTANT_CONSENT_TEXT;

  const load = useCallback(() => {
    if (!userId) return;
    setLoading(true);
    void getAiAssistantStatus(userId, { fresh: true }).then((next) => {
      setStatus(next);
      setLoading(false);
    });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const revoke = useCallback(() => {
    if (!userId) return;
    Alert.alert(
      '¿Retirar el permiso del asistente?',
      'El asistente dejará de responderte hasta que lo vuelvas a aceptar. Tus conversaciones se quedan hasta que las borres.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Retirar',
          style: 'destructive',
          onPress: () => {
            setSaving(true);
            setError(null);
            void setAiAssistantConsent(userId, false)
              .then(() => router.replace('/(tabs)/chat'))
              .catch((reason) => setError(describeAiAssistantError(reason as ApiError)))
              .finally(() => setSaving(false));
          },
        },
      ],
    );
  }, [userId]);

  const grantedOn = formatDate(status?.consent.grantedAt ?? null);

  // Without a grant (revoked here or on another phone, or a new text) this
  // screen is where the client accepts it again.
  if (!loading && userId && status && status.available && !status.consent.granted) {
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
          <Text style={styles.headerTitle}>Privacidad</Text>
        </View>
        <AiAssistantConsentForm
          userId={userId}
          offerHealth={user?.connectedHealthSetupStatus === 'completed'}
          laterLabel="Volver"
          onDone={(accepted) => (accepted ? load() : router.back())}
        />
      </SafeAreaView>
    );
  }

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
        <Text style={styles.headerTitle}>Privacidad</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator color={aurora.muted} /> : null}
        {!loading && status?.consent.granted ? (
          <Text style={styles.state}>
            {grantedOn
              ? `Aceptaste el permiso del asistente el ${grantedOn}.`
              : 'Aceptaste el permiso del asistente.'}
          </Text>
        ) : null}

        <Text style={styles.body}>{text.intro}</Text>
        <Text style={styles.sectionTitle}>{text.dataTitle}</Text>
        {text.data.map((item) => (
          <View key={item} style={styles.point}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.pointText}>{item}</Text>
          </View>
        ))}
        <Text style={styles.sectionTitle}>{text.recipientTitle}</Text>
        <Text style={styles.body}>{text.recipient}</Text>

        <Pressable onPress={() => router.push('/ai-assistant/health')} accessibilityRole="button">
          <Text style={styles.link}>Datos de salud que puede leer</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openURL(AI_ASSISTANT_PRIVACY_URL)}
          accessibilityRole="link"
        >
          <Text style={styles.link}>{text.privacyLink}</Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {status?.consent.granted ? (
          <AuroraButton
            label="Retirar permiso"
            variant="outline"
            tone="rose"
            onPress={revoke}
            loading={saving}
            disabled={saving}
            style={styles.revoke}
          />
        ) : null}
      </ScrollView>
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
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
    state: { ...auroraFont('semibold'), fontSize: 14.5, lineHeight: 20, color: aurora.text },
    sectionTitle: { ...auroraFont('bold'), fontSize: 15, color: aurora.text, marginTop: 4 },
    body: { ...auroraFont('medium'), fontSize: 13.5, lineHeight: 19, color: aurora.muted },
    point: { flexDirection: 'row', gap: 8 },
    bullet: { ...auroraFont('bold'), fontSize: 13, lineHeight: 19, color: aurora.muted },
    pointText: {
      ...auroraFont('medium'),
      flex: 1,
      fontSize: 13.5,
      lineHeight: 19,
      color: aurora.muted,
    },
    link: { ...auroraFont('semibold'), fontSize: 13.5, color: aurora.tones.blue.ink },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
    revoke: { marginTop: 12 },
  });
};

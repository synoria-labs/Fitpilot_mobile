import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  clearCachedAiAssistantConversationMessages,
  getAiAssistantHealthConsent,
  setAiAssistantHealthConsent,
} from '../../src/services/aiAssistantHealth';
import { useAuthStore } from '../../src/store/authStore';
import { useAppTheme, useThemedStyles } from '../../src/theme';
import { auroraFont, getAuroraTokens } from '../../src/theme/aurora';
import { describeAiAssistantError } from '../../src/utils/aiAssistant';
import {
  AI_ASSISTANT_HEALTH_CATEGORIES,
  describeAiAssistantHealthConsent,
  isAiAssistantHealthTextOutdated,
  type AiAssistantHealthCategory,
  type AiAssistantHealthConsent,
} from '../../src/utils/aiAssistantHealth';
import type { ApiError } from '../../src/types';

/**
 * «Datos de salud»: which groups of health metrics the copilot may read.
 * Each group is off until the client turns it on and confirms; turning one
 * off takes effect at once.
 */
export default function AiAssistantHealthRoute() {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const userId = useAuthStore((state) => state.user?.id);
  const [consent, setConsent] = useState<AiAssistantHealthConsent | null>(null);
  const [saving, setSaving] = useState<AiAssistantHealthCategory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = describeAiAssistantHealthConsent(Platform.OS);
  const outdated = consent ? isAiAssistantHealthTextOutdated(consent) : false;

  const load = useCallback(async () => {
    try {
      setConsent(await getAiAssistantHealthConsent());
      setError(null);
    } catch (reason) {
      setError(describeAiAssistantError(reason as ApiError));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (category: AiAssistantHealthCategory, granted: boolean) => {
      setSaving(category);
      try {
        setConsent(await setAiAssistantHealthConsent(category, granted));
        setError(null);
        if (!granted && userId) {
          await clearCachedAiAssistantConversationMessages(String(userId));
        }
      } catch (reason) {
        setError(describeAiAssistantError(reason as ApiError));
        void load();
      } finally {
        setSaving(null);
      }
    },
    [load, userId],
  );

  const toggle = useCallback(
    (category: AiAssistantHealthCategory, object: string, next: boolean) => {
      if (!next) {
        void save(category, false);
        return;
      }
      const confirm = text.confirm(object);
      Alert.alert(confirm.title, confirm.message, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Permitir', onPress: () => void save(category, true) },
      ]);
    },
    [save, text],
  );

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
        <Text style={styles.headerTitle}>Datos de salud</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>{text.intro}</Text>
        <View style={styles.points}>
          {text.points.map((point) => (
            <View key={point} style={styles.point}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.pointText}>{point}</Text>
            </View>
          ))}
        </View>

        {consent === null && !error ? (
          <ActivityIndicator style={styles.loader} color={aurora.muted} />
        ) : null}

        {consent ? (
          <View style={styles.rows}>
            {AI_ASSISTANT_HEALTH_CATEGORIES.map((item) => {
              const granted =
                consent.categories.find((entry) => entry.category === item.category)?.granted ??
                false;
              return (
                <View key={item.category} style={styles.row}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{item.title}</Text>
                    <Text style={styles.rowDetail}>{item.detail}</Text>
                  </View>
                  {saving === item.category ? (
                    <ActivityIndicator color={aurora.muted} />
                  ) : (
                    <Switch
                      value={granted}
                      // An app with an older text can still turn a group off,
                      // never on: the client must see what the backend asks.
                      disabled={saving !== null || (outdated && !granted)}
                      onValueChange={(next) => toggle(item.category, item.object, next)}
                      accessibilityLabel={`${item.title}: ${item.detail}`}
                    />
                  )}
                </View>
              );
            })}
          </View>
        ) : null}

        {outdated ? (
          <Text style={styles.note}>
            Actualiza la app para activar más datos: el aviso de privacidad cambió.
          </Text>
        ) : null}

        {consent && !consent.hasHealthData ? (
          <View style={styles.empty}>
            <Text style={styles.note}>
              Aún no hay datos de Salud conectada en tu cuenta, así que el asistente no tendría
              qué leer. Conéctala primero.
            </Text>
            <Pressable
              onPress={() => router.push('/profile/connected-health')}
              accessibilityRole="button"
              hitSlop={6}
            >
              <Text style={styles.link}>Abrir Salud conectada</Text>
            </Pressable>
          </View>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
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
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 14 },
    intro: { ...auroraFont('medium'), fontSize: 14.5, lineHeight: 21, color: aurora.text },
    points: { gap: 8 },
    point: { flexDirection: 'row', gap: 8 },
    bullet: { ...auroraFont('bold'), fontSize: 13, lineHeight: 18, color: aurora.muted },
    pointText: {
      ...auroraFont('medium'),
      flex: 1,
      fontSize: 13,
      lineHeight: 18,
      color: aurora.muted,
    },
    loader: { marginTop: 12 },
    rows: { gap: 10 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.border,
      backgroundColor: aurora.surface,
      padding: 14,
    },
    rowText: { flex: 1, gap: 2 },
    rowTitle: { ...auroraFont('semibold'), fontSize: 15, color: aurora.text },
    rowDetail: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17, color: aurora.muted },
    empty: { gap: 6 },
    note: { ...auroraFont('medium'), fontSize: 13, lineHeight: 18, color: aurora.muted },
    link: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.blue.ink },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
  });
};

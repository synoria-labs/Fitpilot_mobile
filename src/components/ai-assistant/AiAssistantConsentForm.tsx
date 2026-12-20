import React, { useCallback, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AuroraButton } from '../aurora';
import { setAiAssistantConsent } from '../../services/aiAssistantConsent';
import { setAiAssistantHealthConsent } from '../../services/aiAssistantHealth';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { describeAiAssistantError } from '../../utils/aiAssistant';
import {
  AI_ASSISTANT_CONSENT_TEXT,
  AI_ASSISTANT_PRIVACY_URL,
} from '../../utils/aiAssistantConsent';
import {
  AI_ASSISTANT_HEALTH_CATEGORIES,
  describeAiAssistantHealthConsent,
  healthStoreName,
  type AiAssistantHealthCategory,
} from '../../utils/aiAssistantHealth';
import type { ApiError } from '../../types';

type Props = {
  userId: string;
  /**
   * Also offers the health groups, off by default. Only when the client
   * connected Apple Salud or Health Connect: otherwise there is nothing to read.
   */
  offerHealth?: boolean;
  /** Called once the consent is saved (true) or the client chose «Ahora no» (false). */
  onDone: (accepted: boolean) => void;
  /** Words of the secondary button; «Ahora no» by default. */
  laterLabel?: string;
};

/**
 * The copilot's consent: what it uses, who receives it and what the client
 * controls, with an unticked box they tick themselves. Nothing goes to the
 * AI provider until it is accepted. Shared by the last onboarding step and
 * the assistant's own door.
 */
export const AiAssistantConsentForm = ({ userId, offerHealth = false, onDone, laterLabel }: Props) => {
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const text = AI_ASSISTANT_CONSENT_TEXT;
  const healthText = describeAiAssistantHealthConsent(Platform.OS);
  const [checked, setChecked] = useState(false);
  const [health, setHealth] = useState<Record<AiAssistantHealthCategory, boolean>>({
    activity: false,
    sleep: false,
    heart: false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accept = useCallback(async () => {
    if (!checked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await setAiAssistantConsent(userId, true);
    } catch (reason) {
      setError(describeAiAssistantError(reason as ApiError));
      setSaving(false);
      return;
    }
    if (offerHealth) {
      // The health groups are extra: one that fails stays off and can be
      // turned on later in «Datos de salud que puede leer».
      const chosen = AI_ASSISTANT_HEALTH_CATEGORIES.filter((item) => health[item.category]);
      await Promise.all(
        chosen.map((item) =>
          setAiAssistantHealthConsent(item.category, true).catch(() => undefined),
        ),
      );
    }
    setSaving(false);
    onDone(true);
  }, [checked, health, offerHealth, onDone, saving, userId]);

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {text.title}
        </Text>
        <Text style={styles.intro}>{text.intro}</Text>

        <Section title={text.dataTitle} items={text.data} styles={styles} />

        <Text style={styles.sectionTitle}>{text.recipientTitle}</Text>
        <Text style={styles.body}>{text.recipient}</Text>

        <Section title={text.controlTitle} items={text.control} styles={styles} />

        {offerHealth ? (
          <View style={styles.healthBlock}>
            <Text style={styles.sectionTitle}>
              Datos de {healthStoreName(Platform.OS)} (opcional)
            </Text>
            <Text style={styles.body}>{healthText.intro}</Text>
            {healthText.points.map((point) => (
              <View key={point} style={styles.point}>
                <Text style={styles.bullet}>•</Text>
                <Text style={styles.pointText}>{point}</Text>
              </View>
            ))}
            {AI_ASSISTANT_HEALTH_CATEGORIES.map((item) => (
              <View key={item.category} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowDetail}>{item.detail}</Text>
                </View>
                <Switch
                  value={health[item.category]}
                  disabled={saving}
                  onValueChange={(next) =>
                    setHealth((current) => ({ ...current, [item.category]: next }))
                  }
                  accessibilityLabel={`${item.title}: ${item.detail}`}
                />
              </View>
            ))}
            <Text style={styles.note}>
              Solo se activan si aceptas el permiso de arriba. Puedes cambiarlos después en el
              asistente.
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => setChecked((value) => !value)}
          disabled={saving}
          accessibilityRole="checkbox"
          accessibilityState={{ checked, disabled: saving }}
          style={styles.checkRow}
        >
          <View style={[styles.checkbox, checked ? styles.checkboxChecked : null]}>
            {checked ? <Ionicons name="checkmark" size={16} color={aurora.onTone} /> : null}
          </View>
          <Text style={styles.checkText}>{text.checkbox}</Text>
        </Pressable>
        <Pressable
          onPress={() => void Linking.openURL(AI_ASSISTANT_PRIVACY_URL)}
          accessibilityRole="link"
          hitSlop={6}
        >
          <Text style={styles.link}>{text.privacyLink}</Text>
        </Pressable>

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      <View style={styles.footer}>
        <AuroraButton
          label={text.accept}
          onPress={() => void accept()}
          disabled={!checked || saving}
          loading={saving}
          accessibilityHint="Guarda tu consentimiento para usar el asistente"
        />
        <AuroraButton
          label={laterLabel ?? text.later}
          variant="ghost"
          tone="neutral"
          onPress={() => onDone(false)}
          disabled={saving}
        />
      </View>
    </View>
  );
};

type Styles = ReturnType<typeof createStyles>;

const Section = ({
  title,
  items,
  styles,
}: {
  title: string;
  items: readonly string[];
  styles: Styles;
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {items.map((item) => (
      <View key={item} style={styles.point}>
        <Text style={styles.bullet}>•</Text>
        <Text style={styles.pointText}>{item}</Text>
      </View>
    ))}
  </View>
);

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    root: { flex: 1 },
    content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 12 },
    title: { ...auroraFont('extrabold'), fontSize: 24, lineHeight: 30, color: aurora.text },
    intro: { ...auroraFont('medium'), fontSize: 15, lineHeight: 22, color: aurora.text },
    section: { gap: 6 },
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
    healthBlock: { gap: 8 },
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
    note: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17, color: aurora.muted },
    checkRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginTop: 8,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: aurora.border,
      backgroundColor: aurora.surface,
      padding: 14,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: aurora.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    checkboxChecked: {
      borderColor: aurora.tones.blue.tone,
      backgroundColor: aurora.tones.blue.tone,
    },
    checkText: {
      ...auroraFont('semibold'),
      flex: 1,
      fontSize: 13.5,
      lineHeight: 19,
      color: aurora.text,
    },
    link: { ...auroraFont('semibold'), fontSize: 13, color: aurora.tones.blue.ink },
    error: { ...auroraFont('medium'), fontSize: 13, color: aurora.tones.rose.ink },
    footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, gap: 6 },
  });
};

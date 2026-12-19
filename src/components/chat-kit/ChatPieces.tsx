import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemedStyles } from '../../theme';
import { auroraFont, useAurora } from '../../theme/aurora';
import { getChatIdentityTone, type ChatIdentity } from '../../utils/chatKit';
import { CHAT_AVATAR_GAP, createChatBubbleStyles } from './chatBubbleStyles';
import { ChatTypingDots } from './ChatTypingDots';

/**
 * What the other side sends, from the left edge: up to 84 % of the width for
 * a bubble, the whole width for a card. No avatar slot: the professional's
 * photo goes in the header above each group and the copilot has none.
 */
export const ChatReceivedRow: React.FC<{
  /** Cards take the whole width; bubbles stay narrower. */
  fill?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ fill = false, children, style }) => (
  <View style={[styles.receivedRow, fill ? styles.receivedRowFill : null, style]}>{children}</View>
);

/**
 * Above the first message of each group the professional sends: their photo
 * or initials, their name in blue and the time. The rest of the group shares it.
 */
export const ChatSenderHeader: React.FC<{
  avatar: React.ReactNode;
  name: string;
  time: string;
}> = ({ avatar, name, time }) => {
  const aurora = useAurora();
  return (
    <View
      style={styles.senderHeader}
      accessible
      accessibilityLabel={time ? `${name}, ${time}` : name}
    >
      {avatar}
      <Text numberOfLines={1} style={[styles.senderName, { color: aurora.tones.blue.ink }]}>
        {name}
      </Text>
      {time ? <Text style={[styles.senderTime, { color: aurora.faint }]}>{time}</Text> : null}
    </View>
  );
};

/** Time under your bubble or the copilot's answer; the care team chat adds the read ticks. */
export const ChatMessageMeta: React.FC<{
  side: 'sent' | 'received';
  failed?: boolean;
  children?: React.ReactNode;
  /** Anything that goes at the far end of the line, opposite the time. */
  trailing?: React.ReactNode;
  text: string;
}> = ({ side, failed = false, text, children, trailing }) => {
  const bubble = useThemedStyles(createChatBubbleStyles);
  return (
    <View style={[bubble.meta, trailing ? styles.metaSpread : null]}>
      <View style={styles.metaStart}>
        <Text
          style={[
            bubble.metaText,
            failed
              ? bubble.metaTextFailed
              : side === 'sent'
                ? bubble.metaTextSent
                : bubble.metaTextReceived,
          ]}
        >
          {text}
        </Text>
        {children}
      </View>
      {trailing}
    </View>
  );
};

/** "No se envió · Reintentar" under a bubble that did not go out; the same in both chats. */
export const ChatFailedRetry: React.FC<{ onPress: () => void; disabled?: boolean }> = ({
  onPress,
  disabled,
}) => {
  const aurora = useAurora();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="No se envió. Reintentar"
      accessibilityState={{ disabled: Boolean(disabled) }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.retry,
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Ionicons name="refresh" size={13} color={aurora.tones.rose.ink} />
      <Text style={[styles.retryText, { color: aurora.tones.rose.ink }]}>No se envió · Reintentar</Text>
    </Pressable>
  );
};

/**
 * Who is writing. With the professional, their photo and the three dots in a
 * white bubble; the copilot has no bubble, so only its violet dots show.
 */
export const ChatTypingBubble: React.FC<{
  identity: ChatIdentity;
  /** The professional's photo; the copilot shows none. */
  avatar?: React.ReactNode;
  label: string;
}> = ({ identity, avatar, label }) => {
  const bubble = useThemedStyles(createChatBubbleStyles);
  if (identity === 'copilot') {
    return (
      <View style={styles.typingPlain} accessibilityLiveRegion="polite">
        <ChatTypingDots identity={identity} label={label} />
      </View>
    );
  }
  return (
    <View style={styles.typingRow}>
      {avatar ?? null}
      <View style={[bubble.bubble, bubble.received]} accessibilityLiveRegion="polite">
        <ChatTypingDots identity={identity} label={label} />
      </View>
    </View>
  );
};

/** A suggestion to tap, in the colour of whoever answers. */
export const ChatSuggestionChip: React.FC<{
  identity: ChatIdentity;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}> = ({ identity, label, onPress, disabled, accessibilityLabel, accessibilityHint }) => {
  const aurora = useAurora();
  const tone = getChatIdentityTone(aurora, identity);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: tone.line, backgroundColor: tone.soft },
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.chipText, { color: tone.ink }]}>{label}</Text>
    </Pressable>
  );
};

/** An empty chat: a large avatar, one question and the suggestions. */
export const ChatEmptyState: React.FC<{
  avatar: React.ReactNode;
  title: string;
  copy: string;
  children?: React.ReactNode;
}> = ({ avatar, title, copy, children }) => {
  const aurora = useAurora();
  return (
    <View style={styles.empty}>
      {avatar}
      <Text style={[styles.emptyTitle, { color: aurora.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.emptyCopy, { color: aurora.muted }]}>{copy}</Text>
      {children ? <View style={styles.emptyChips}>{children}</View> : null}
    </View>
  );
};

/** The day between messages: "Hoy", "Ayer" or a date, with a hairline at each side. */
export const ChatDateChip: React.FC<{ label: string }> = ({ label }) => {
  const aurora = useAurora();
  if (!label) return null;
  return (
    <View style={styles.dateRow} accessibilityRole="header">
      <View style={[styles.dateLine, { backgroundColor: aurora.border }]} />
      <Text style={[styles.dateText, { color: aurora.faint }]}>{label}</Text>
      <View style={[styles.dateLine, { backgroundColor: aurora.border }]} />
    </View>
  );
};

/** The glass bar the composer of both chats sits on. */
export const useChatComposerBarStyle = (): ViewStyle => {
  const aurora = useAurora();
  return {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: aurora.border,
    backgroundColor: aurora.glass,
  };
};

const COMPOSER_BOTTOM = 14;
const ANDROID_NAV_BAR_FALLBACK_INSET = 16;

/**
 * Space under the composer: 14, plus the home indicator or navigation bar
 * while the keyboard is closed. The glass bar reaches the bottom edge.
 */
export const useChatComposerBottomPadding = (): number => {
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return (
    COMPOSER_BOTTOM +
    (isKeyboardVisible
      ? 0
      : Math.max(insets.bottom, Platform.OS === 'android' ? ANDROID_NAV_BAR_FALLBACK_INSET : 0))
  );
};

const styles = StyleSheet.create({
  receivedRow: { alignItems: 'flex-start' },
  receivedRowFill: { alignItems: 'stretch' },
  senderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CHAT_AVATAR_GAP,
    marginBottom: 6,
  },
  senderName: { ...auroraFont('extrabold'), fontSize: 14, lineHeight: 18, flexShrink: 1 },
  senderTime: { ...auroraFont('semibold'), fontSize: 12, lineHeight: 16 },
  metaSpread: { justifyContent: 'space-between' },
  metaStart: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  retry: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 4,
  },
  retryText: { ...auroraFont('bold'), fontSize: 12 },
  typingRow: { flexDirection: 'row', alignItems: 'center', gap: CHAT_AVATAR_GAP, marginTop: 2 },
  typingPlain: { alignSelf: 'flex-start', paddingVertical: 4 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  chipText: { ...auroraFont('semibold'), fontSize: 13 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 24,
    paddingHorizontal: 8,
  },
  emptyTitle: { ...auroraFont('extrabold'), fontSize: 20, lineHeight: 26, textAlign: 'center' },
  emptyCopy: {
    ...auroraFont('medium'),
    maxWidth: 300,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 },
  dateLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dateText: { ...auroraFont('bold'), fontSize: 11, lineHeight: 14 },
  emptyChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
});

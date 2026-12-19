import { StyleSheet } from 'react-native';
import type { AppTheme } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';

/** Avatar next to the professional's name above each group, and its gap. */
export const CHAT_AVATAR_SLOT = 26;
export const CHAT_AVATAR_GAP = 8;

/** Light blue of the client's own bubble, the only bubble in the copilot. */
const SENT_FILL = { light: '#e8effd', dark: 'rgba(96, 165, 250, 0.16)' } as const;

/**
 * The bubbles of both chats. Yours is light blue with blue text in both; the
 * professional's is white with a hairline. The copilot has no bubble: its
 * answers are plain text across the whole width, like ChatGPT and Claude.
 * Radius 22, padding 16 × 10, text 15 on 23.
 */
export const createChatBubbleStyles = (theme: AppTheme) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    bubble: {
      maxWidth: '84%',
      borderRadius: 22,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    sent: {
      alignSelf: 'flex-end',
      backgroundColor: theme.isDark ? SENT_FILL.dark : SENT_FILL.light,
    },
    received: {
      alignSelf: 'flex-start',
      flexShrink: 1,
      backgroundColor: aurora.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: aurora.border,
      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    },
    sending: { opacity: 0.7 },
    failed: {
      backgroundColor: aurora.tones.rose.soft,
      borderWidth: 1,
      borderColor: aurora.tones.rose.line,
    },
    text: { ...auroraFont('medium'), fontSize: 15, lineHeight: 23 },
    textSent: { color: aurora.tones.blue.ink },
    textReceived: { color: aurora.text },
    // A failed bubble is pale rose, and its text turns rose with it.
    textFailed: { color: aurora.tones.rose.ink },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      marginTop: 4,
    },
    metaText: { ...auroraFont('semibold'), fontSize: 11, lineHeight: 14 },
    // The time sits under the bubble, on the chat's ground: the same grey for all.
    metaTextSent: { color: aurora.faint },
    metaTextReceived: { color: aurora.faint },
    metaTextFailed: { color: aurora.faint },
  });
};

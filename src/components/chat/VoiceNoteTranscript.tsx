import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemedStyles, useAppTheme } from '../../theme';
import { auroraFont, getAuroraTokens, useAurora } from '../../theme/aurora';
import { transcribeChatVoiceNote } from '../../services/transcription';
import { describeTranscriptionError } from '../../utils/transcription';

// Texts already fetched in this session, so scrolling back costs nothing.
const transcriptCache = new Map<number, string>();

type Props = {
  attachmentId: number;
};

type State =
  | { kind: 'hidden' }
  | { kind: 'loading' }
  | { kind: 'shown'; text: string }
  | { kind: 'error'; message: string };

/** "Ver texto" under a voice note: asks the backend's Whisper for its text. */
export function VoiceNoteTranscript({ attachmentId }: Props) {
  const aurora = useAurora();
  const styles = useThemedStyles(createStyles);
  const [state, setState] = useState<State>({ kind: 'hidden' });

  const load = async () => {
    const cached = transcriptCache.get(attachmentId);
    if (cached !== undefined) {
      setState({ kind: 'shown', text: cached });
      return;
    }

    setState({ kind: 'loading' });
    try {
      const text = (await transcribeChatVoiceNote(attachmentId)).trim();
      if (text) transcriptCache.set(attachmentId, text);
      setState({ kind: 'shown', text });
    } catch (error) {
      setState({ kind: 'error', message: describeTranscriptionError(error) });
    }
  };

  if (state.kind === 'loading') {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={aurora.tones.blue.ink} />
        <Text style={styles.actionText}>Transcribiendo…</Text>
      </View>
    );
  }

  if (state.kind === 'shown') {
    return (
      <View style={styles.transcript}>
        <Text selectable style={[styles.transcriptText, !state.text && styles.muted]}>
          {state.text || 'No se entendió el audio.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ocultar texto de la nota de voz"
          onPress={() => setState({ kind: 'hidden' })}
          hitSlop={8}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>Ocultar texto</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      {state.kind === 'error' ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {state.message}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          state.kind === 'error' ? 'Reintentar transcripción' : 'Ver texto de la nota de voz'
        }
        onPress={() => void load()}
        hitSlop={8}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Ionicons name="document-text-outline" size={14} color={aurora.tones.blue.ink} />
        <Text style={styles.actionText}>
          {state.kind === 'error' ? 'Reintentar' : 'Ver texto'}
        </Text>
      </Pressable>
    </View>
  );
}

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    row: {
      minHeight: 32,
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
    },
    pressed: { opacity: 0.65 },
    actionText: { ...auroraFont('semibold'), fontSize: 12, color: aurora.tones.blue.ink },
    transcript: {
      marginTop: 4,
      borderLeftWidth: 2,
      borderLeftColor: aurora.tones.blue.line,
      paddingLeft: 10,
    },
    transcriptText: { ...auroraFont('medium'), fontSize: 14, lineHeight: 20, color: aurora.text },
    muted: { color: aurora.faint },
    errorText: { ...auroraFont('medium'), fontSize: 12, color: theme.colors.error },
  });
};

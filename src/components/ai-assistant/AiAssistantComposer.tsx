import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme, useThemedStyles } from '../../theme';
import { auroraFont, getAuroraTokens } from '../../theme/aurora';
import { AI_ASSISTANT_MAX_MESSAGE_LENGTH } from '../../utils/aiAssistant';
import { appendDictation } from '../../utils/transcription';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';
import { useChatComposerBarStyle } from '../chat-kit';
import { AiAssistantLiveVoiceIcon } from './AiAssistantLiveVoiceIcon';

type Props = {
  disabled: boolean;
  onSend: (text: string) => void;
  /** Space under the bar: the home indicator while the keyboard is closed. */
  bottomPadding: number;
  /** Opens the live voice conversation; without it the button isn't shown. */
  onLiveVoice?: () => void;
};

const WAVE_BARS = [0.42, 0.76, 0.36, 0.92, 0.58, 1, 0.48, 0.84, 0.52, 0.88, 0.34, 0.72];

const formatDuration = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${String(totalSeconds % 60).padStart(2, '0')}`;
};

/**
 * The same glass bar as the care team chat. With an empty input the button
 * dictates: the note becomes text in the input, and only Send sends it. When
 * the live voice conversation is available, its wave button sits right after
 * dictation, and dictation steps back to an outlined button.
 */
export const AiAssistantComposer: React.FC<Props> = ({
  disabled,
  onSend,
  bottomPadding,
  onLiveVoice,
}) => {
  const [text, setText] = useState('');
  const styles = useThemedStyles(createStyles);
  const { theme } = useAppTheme();
  const aurora = getAuroraTokens(theme.isDark);
  const barStyle = useChatComposerBarStyle();
  const dictation = useVoiceDictation((dictated) =>
    setText((current) => appendDictation(current, dictated).slice(0, AI_ASSISTANT_MAX_MESSAGE_LENGTH)),
  );
  const hasText = text.trim().length > 0;
  const canSend = !disabled && hasText;

  const submit = () => {
    if (!canSend) return;
    onSend(text);
    setText('');
  };

  if (dictation.phase === 'recording') {
    return (
      <View style={[barStyle, styles.centered, { paddingBottom: bottomPadding }]}>
        <Pressable
          onPress={dictation.cancel}
          accessibilityRole="button"
          accessibilityLabel="Cancelar dictado"
          style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
        >
          <Ionicons name="trash-outline" size={21} color={theme.colors.error} />
        </Pressable>
        <View
          style={styles.recordingStatus}
          accessible
          accessibilityLabel={`Grabando, ${formatDuration(dictation.durationMillis)}`}
          accessibilityLiveRegion="polite"
        >
          <View style={[styles.recordingDot, { backgroundColor: theme.colors.error }]} />
          <View style={styles.waveBars}>
            {WAVE_BARS.map((bar, index) => {
              const pulse = 0.62 + Math.sin(index + dictation.durationMillis / 220) * 0.28;
              const height = 8 + dictation.level * 26 * Math.max(0.25, bar + pulse);
              return (
                <View key={index} style={[styles.waveBar, { height: Math.min(30, height) }]} />
              );
            })}
          </View>
          <Text style={styles.recordingTime}>{formatDuration(dictation.durationMillis)}</Text>
        </View>
        <Pressable
          onPress={() => void dictation.stop()}
          accessibilityRole="button"
          accessibilityLabel="Terminar y transcribir"
          style={({ pressed }) => [styles.sendButton, pressed ? styles.pressed : null]}
        >
          <Ionicons name="checkmark" size={22} color={aurora.onTone} />
        </Pressable>
      </View>
    );
  }

  if (dictation.phase === 'transcribing') {
    return (
      <View style={[barStyle, styles.centered, { paddingBottom: bottomPadding }]}>
        <View style={styles.recordingStatus} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={aurora.tones.blue.ink} />
          <Text style={styles.transcribingText}>Transcribiendo tu audio…</Text>
        </View>
        <Pressable
          onPress={dictation.cancel}
          accessibilityRole="button"
          accessibilityLabel="Cancelar transcripción"
          style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
        >
          <Ionicons name="close" size={21} color={theme.colors.icon} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[barStyle, { paddingBottom: bottomPadding }]}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Pregunta sobre tu dieta o entreno"
        placeholderTextColor={aurora.faint}
        multiline
        maxLength={AI_ASSISTANT_MAX_MESSAGE_LENGTH}
        accessibilityLabel="Mensaje para el asistente"
        returnKeyType="default"
      />
      {hasText ? (
        <Pressable
          onPress={submit}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Enviar mensaje"
          accessibilityState={{ disabled: !canSend }}
          style={({ pressed }) => [
            styles.sendButton,
            !canSend ? styles.sendButtonDisabled : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons name="arrow-up" size={20} color={aurora.onTone} />
        </Pressable>
      ) : (
        <>
          <Pressable
            onPress={() => void dictation.start()}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Dictar mensaje"
            accessibilityHint="Graba tu voz y la convierte en texto antes de enviarla"
            accessibilityState={{ disabled }}
            style={({ pressed }) => [
              onLiveVoice ? styles.iconButton : styles.sendButton,
              disabled ? styles.sendButtonDisabled : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Ionicons
              name="mic-outline"
              size={22}
              color={onLiveVoice ? aurora.text : aurora.onTone}
            />
          </Pressable>
          {onLiveVoice ? (
            <Pressable
              onPress={onLiveVoice}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel="Conversación de voz"
              accessibilityHint="Habla con el asistente en vivo; la conversación queda escrita en este chat"
              accessibilityState={{ disabled }}
              style={({ pressed }) => [
                styles.liveVoiceButton,
                disabled ? styles.sendButtonDisabled : null,
                pressed ? styles.pressed : null,
              ]}
            >
              <AiAssistantLiveVoiceIcon size={22} color={aurora.onTone} />
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
};

const createStyles = (theme: ReturnType<typeof useAppTheme>['theme']) => {
  const aurora = getAuroraTokens(theme.isDark);
  return StyleSheet.create({
    centered: { alignItems: 'center' },
    input: {
      ...auroraFont('medium'),
      flex: 1,
      minHeight: 44,
      maxHeight: 130,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: aurora.borderStrong,
      backgroundColor: aurora.surface,
      color: aurora.text,
      fontSize: 15,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 12,
    },
    sendButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.tones.blue.tone,
    },
    liveVoiceButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: aurora.tones.violet.tone,
    },
    sendButtonDisabled: { opacity: 0.4 },
    pressed: { opacity: 0.85 },
    iconButton: {
      width: 44,
      height: 44,
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: aurora.borderStrong,
      borderRadius: 22,
      backgroundColor: aurora.surface,
    },
    recordingStatus: {
      minWidth: 0,
      minHeight: 46,
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderColor: aurora.tones.blue.line,
      borderRadius: 23,
      backgroundColor: aurora.tones.blue.soft,
      paddingHorizontal: 12,
    },
    recordingDot: { width: 9, height: 9, flexShrink: 0, borderRadius: 5 },
    waveBars: {
      minWidth: 0,
      height: 34,
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
    },
    waveBar: { width: 4, borderRadius: 2, backgroundColor: aurora.tones.blue.ink },
    recordingTime: {
      ...auroraFont('extrabold'),
      minWidth: 42,
      fontSize: 12,
      color: aurora.tones.blue.ink,
      textAlign: 'right',
    },
    transcribingText: {
      ...auroraFont('semibold'),
      flex: 1,
      fontSize: 14,
      color: aurora.tones.blue.ink,
    },
  });
};

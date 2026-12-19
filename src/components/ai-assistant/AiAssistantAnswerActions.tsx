import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAurora } from '../../theme/aurora';
import type { AiAssistantFeedbackRating, AiAssistantMessage } from '../../types/aiAssistant';
import { ChatSuggestionChip } from '../chat-kit';

const RATINGS: {
  rating: AiAssistantFeedbackRating;
  icon: 'thumbs-up' | 'thumbs-down';
  label: string;
}[] = [
  { rating: 'positive', icon: 'thumbs-up', label: 'Me sirvió esta respuesta' },
  { rating: 'negative', icon: 'thumbs-down', label: 'No me sirvió esta respuesta' },
];

/** Thumbs up or down, at the start of an answer's footer, before the IA tag and the time. */
export const AiAssistantRatingButtons: React.FC<{
  message: AiAssistantMessage;
  onRate: (messageId: string, rating: AiAssistantFeedbackRating) => void;
}> = React.memo(({ message, onRate }) => {
  const aurora = useAurora();
  return (
    <View style={styles.ratings}>
      {RATINGS.map(({ rating, icon, label }) => {
        const selected = message.feedback === rating;
        return (
          <Pressable
            key={rating}
            onPress={() => onRate(message.id, rating)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            hitSlop={8}
            style={({ pressed }) => [styles.rating, pressed ? styles.pressed : null]}
          >
            <Ionicons
              name={selected ? icon : `${icon}-outline`}
              size={17}
              color={selected ? aurora.tones.violet.tone : aurora.faint}
            />
          </Pressable>
        );
      })}
    </View>
  );
});
AiAssistantRatingButtons.displayName = 'AiAssistantRatingButtons';

type Props = {
  message: AiAssistantMessage;
  /** No new question while an answer is on its way. */
  disabled: boolean;
  onQuickReply: (text: string) => void;
};

/** Under the newest answer: its follow-up questions, as violet suggestions. */
export const AiAssistantAnswerActions: React.FC<Props> = React.memo(
  ({ message, disabled, onQuickReply }) => {
    const quickReplies = message.quickReplies ?? [];
    if (!quickReplies.length) return null;

    return (
      <View style={styles.quickReplies}>
        {quickReplies.map((reply) => (
          <ChatSuggestionChip
            key={reply}
            identity="copilot"
            label={reply}
            onPress={() => onQuickReply(reply)}
            disabled={disabled}
            accessibilityLabel={`Preguntar: ${reply}`}
          />
        ))}
      </View>
    );
  },
);
AiAssistantAnswerActions.displayName = 'AiAssistantAnswerActions';

const styles = StyleSheet.create({
  // The first icon lines up with the text above it; each button stays 36 wide.
  ratings: { flexDirection: 'row', gap: 2, marginVertical: -8, marginLeft: -10 },
  rating: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  quickReplies: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: -6,
    marginBottom: 10,
  },
  pressed: { opacity: 0.7 },
});

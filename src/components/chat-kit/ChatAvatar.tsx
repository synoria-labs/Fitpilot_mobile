import React from 'react';
import { Image, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { auroraFont, useAurora } from '../../theme/aurora';
import { getChatIdentityTone, type ChatIdentity } from '../../utils/chatKit';
import { CopilotMark } from './CopilotMark';

/** 26 next to a bubble, 40 in the header, 46 in the list, 56 in an empty chat. */
export type ChatAvatarSize = 26 | 40 | 46 | 56;

type Props = {
  identity: ChatIdentity;
  size: ChatAvatarSize;
  /** Care team only: the professional's photo, else their initials. */
  imageUri?: string | null;
  initials?: string;
};

const INITIALS_FONT: Record<ChatAvatarSize, number> = { 26: 10, 40: 14, 46: 15, 56: 18 };

/**
 * Who answers, recognisable at a glance: the professional's photo or initials
 * on blue, or the copilot's mark (the FitPilot logo
 * with a spark for its dot) on violet.
 */
export const ChatAvatar: React.FC<Props> = ({ identity, size, imageUri, initials }) => {
  const aurora = useAurora();
  const tone = getChatIdentityTone(aurora, identity);
  const shape = { width: size, height: size, borderRadius: size / 2 };

  return (
    <LinearGradient
      colors={tone.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.avatar, shape]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {identity === 'copilot' ? (
        <CopilotMark size={size} color={aurora.onTone} />
      ) : imageUri ? (
        <Image source={{ uri: imageUri }} style={shape} />
      ) : (
        <Text style={[styles.initials, { color: aurora.onTone, fontSize: INITIALS_FONT[size] }]}>{initials}</Text>
      )}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  avatar: {
    flexShrink: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { ...auroraFont('extrabold'), textTransform: 'uppercase' },
});

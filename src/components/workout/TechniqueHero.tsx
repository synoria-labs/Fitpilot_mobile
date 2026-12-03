import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useReducedMotion } from 'react-native-reanimated';
import { auroraFont, auroraHeroGradient } from '../../theme/aurora';
import { AuroraGlow } from '../aurora/AuroraBackdrop';

export type TechniqueHeroChip = {
  label: string;
  /** The first, sky-tinted chip; the rest stay neutral. */
  accent?: boolean;
};

type TechniqueHeroProps = {
  /** GIF or poster of the exercise; without one a barbell stands in. */
  imageUrl?: string | null;
  height: number;
  /** 0 when it crowns a card that already clips its corners. */
  radius?: number;
  chips?: TechniqueHeroChip[];
  /** `round`: a play disc with two lines beside it. `pill`: a single labelled button. */
  action: { variant: 'round'; eyebrow: string; label: string } | { variant: 'pill'; label: string };
  /** A quiet note in the bottom right corner. */
  caption?: string | null;
  onPress: () => void;
  accessibilityLabel: string;
  testID?: string;
};

const FRAME_MARGIN = 14;

/**
 * The way into an exercise's technique: a night card with drifting glows, the exercise's image
 * framed on the right and the play button on the left. It stays navy in both themes.
 */
export const TechniqueHero = ({
  imageUrl,
  height,
  radius = 26,
  chips = [],
  action,
  caption,
  onPress,
  accessibilityLabel,
  testID,
}: TechniqueHeroProps) => {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const frame = height - FRAME_MARGIN * 2;
  const showImage = !!imageUrl && !imageFailed;

  const handleLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onLayout={handleLayout}
      onPress={onPress}
      style={({ pressed }) => [
        styles.hero,
        { height, borderRadius: radius, transform: [{ scale: pressed ? 0.985 : 1 }] },
        radius > 0 ? styles.heroFloating : null,
      ]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }]}>
        <LinearGradient
          colors={auroraHeroGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {width > 0 ? (
          <View style={styles.glows}>
            <AuroraGlow
              color="#38bdf8"
              size={width * 0.75}
              left={width * 0.42}
              top={-height * 0.45}
              strength={0.55}
              duration={26000}
              still={reduceMotion}
            />
            <AuroraGlow
              color="#6366f1"
              size={width * 0.75}
              left={-width * 0.12}
              top={height * 0.2}
              strength={0.55}
              duration={32000}
              still={reduceMotion}
            />
          </View>
        ) : null}
      </View>

      <View pointerEvents="none" style={[styles.frame, { width: frame, height: frame }]}>
        {showImage ? (
          <Image
            source={{ uri: imageUrl }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            onError={() => setImageFailed(true)}
            style={styles.image}
          />
        ) : (
          <Ionicons name="barbell" size={Math.round(frame * 0.5)} color="rgba(255, 255, 255, 0.26)" />
        )}
      </View>

      {chips.length ? (
        <View pointerEvents="none" style={[styles.chips, { maxWidth: Math.max(width - frame - FRAME_MARGIN * 3, 0) }]}>
          {chips.map((chip) => (
            <View key={chip.label} style={[styles.chip, chip.accent ? styles.chipAccent : null]}>
              <Text numberOfLines={1} style={[styles.chipText, auroraFont('extrabold')]}>
                {chip.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View pointerEvents="none" style={styles.action}>
        {action.variant === 'round' ? (
          <>
            <LinearGradient colors={['#ffffff', '#d6e9ff']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.disc}>
              <Ionicons name="play" size={17} color="#0b1630" style={styles.playGlyph} />
            </LinearGradient>
            <View>
              <Text style={[styles.actionEyebrow, auroraFont('extrabold')]}>{action.eyebrow}</Text>
              <Text style={[styles.actionLabel, auroraFont('bold')]}>{action.label}</Text>
            </View>
          </>
        ) : (
          <LinearGradient colors={['#ffffff', '#d6e9ff']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.pill}>
            <Ionicons name="play" size={15} color="#0b1630" />
            <Text style={[styles.pillText, auroraFont('extrabold')]}>{action.label}</Text>
          </LinearGradient>
        )}
      </View>

      {caption ? (
        <Text
          numberOfLines={1}
          style={[styles.caption, auroraFont('semibold'), { maxWidth: Math.max(frame - 16, 0) }]}
        >
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hero: {
    alignSelf: 'stretch',
  },
  heroFloating: {
    boxShadow: '0px 26px 44px -26px rgba(10, 22, 48, 0.7)',
  },
  clip: {
    overflow: 'hidden',
  },
  glows: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.85,
  },
  frame: {
    position: 'absolute',
    top: FRAME_MARGIN,
    right: FRAME_MARGIN,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  chips: {
    position: 'absolute',
    left: FRAME_MARGIN,
    top: FRAME_MARGIN,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    height: 26,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  chipAccent: {
    backgroundColor: 'rgba(125, 211, 252, 0.14)',
    borderColor: 'rgba(125, 211, 252, 0.3)',
  },
  chipText: {
    fontSize: 11.5,
    letterSpacing: 0.4,
    color: '#eef3fb',
    fontVariant: ['tabular-nums'],
  },
  action: {
    position: 'absolute',
    left: FRAME_MARGIN,
    bottom: FRAME_MARGIN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  disc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 12px 24px -10px rgba(125, 211, 252, 0.8)',
  },
  playGlyph: {
    marginLeft: 2,
  },
  actionEyebrow: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: '#a5c8f5',
  },
  actionLabel: {
    marginTop: 1,
    fontSize: 13.5,
    lineHeight: 18,
    color: '#eef3fb',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 15,
    boxShadow: '0px 12px 24px -10px rgba(125, 211, 252, 0.8)',
  },
  pillText: {
    fontSize: 14,
    color: '#0b1630',
  },
  caption: {
    position: 'absolute',
    right: FRAME_MARGIN + 8,
    bottom: FRAME_MARGIN + 8,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    overflow: 'hidden',
    fontSize: 11,
    color: '#e2ecfb',
    backgroundColor: 'rgba(6, 12, 24, 0.55)',
  },
});

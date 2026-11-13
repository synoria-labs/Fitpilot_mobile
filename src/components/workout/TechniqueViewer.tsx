import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Pattern, Rect } from 'react-native-svg';
import Animated, { Easing, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { ExerciseMedia } from '../../types';
import { resolveTechniqueMedia, type ResolvedTechniqueMedia } from '../../utils/exerciseTechnique';
import { AURORA_SCRIM, AuroraButton, AuroraIconButton, AuroraSectionLabel } from '../aurora';
import { toSvgId } from '../aurora/AuroraBackdrop';
import { VideoPlayerModal, YouTubePlayerModal } from '../video';

type TechniqueMode = 'gif' | 'video' | null;

export type TechniqueViewerState = {
  media: ResolvedTechniqueMedia;
  mode: TechniqueMode;
  /** Opens the looping GIF when the exercise has one, and the video otherwise. */
  openPreview: () => void;
  openVideo: () => void;
  close: () => void;
};

// One modal has to be gone before the next one is presented, or iOS drops the second.
const HANDOFF_MS = 320;

/** What an exercise has to show its technique, and which of its viewers is open. */
export const useTechniqueViewer = (source: ExerciseMedia | null | undefined): TechniqueViewerState => {
  const media = useMemo(() => resolveTechniqueMedia(source), [source]);
  const [mode, setMode] = useState<TechniqueMode>(null);
  const modeRef = useRef<TechniqueMode>(null);
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: TechniqueMode) => {
    if (handoff.current) {
      clearTimeout(handoff.current);
      handoff.current = null;
    }
    modeRef.current = next;
    setMode(next);
  }, []);

  useEffect(
    () => () => {
      if (handoff.current) {
        clearTimeout(handoff.current);
      }
    },
    [],
  );

  const openVideo = useCallback(() => {
    if (modeRef.current !== 'gif') {
      show('video');
      return;
    }
    show(null);
    handoff.current = setTimeout(() => show('video'), HANDOFF_MS);
  }, [show]);
  const openPreview = useCallback(() => show(media.gifUrl ? 'gif' : 'video'), [media.gifUrl, show]);
  const close = useCallback(() => show(null), [show]);

  return { media, mode, openPreview, openVideo, close };
};

type TechniqueViewerProps = {
  state: TechniqueViewerState;
  exerciseName: string;
  /** English name: YouTube finds far more technique videos with it. */
  searchName?: string | null;
  description?: string | null;
  /** Where the exercise sits, above its name: «Técnica · ejercicio 1 de 4». */
  eyebrow?: string;
};

const GRID = 24;

/** The GIF's stage: a pale ground with a faint grid, so a cut-out figure does not float on white. */
const StageGrid = ({ width, height, color }: { width: number; height: number; color: string }) => {
  const gridId = toSvgId(useId());

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id={gridId} x="0" y="0" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
          <Path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} stroke={color} strokeWidth={1} fill="none" />
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill={`url(#${gridId})`} />
    </Svg>
  );
};

const TechniqueGifDialog = ({
  visible,
  gifUrl,
  exerciseName,
  description,
  eyebrow,
  onClose,
  onOpenVideo,
}: {
  visible: boolean;
  gifUrl: string;
  exerciseName: string;
  description?: string | null;
  eyebrow: string;
  onClose: () => void;
  onOpenVideo: () => void;
}) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const blue = aurora.tones.blue;
  const cardWidth = Math.min(width - 32, 420);
  const stageWidth = cardWidth - 32;
  const stageHeight = Math.round(Math.min(stageWidth * 0.83, 300));

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: AURORA_SCRIM }]}
        />
        <Animated.View
          accessibilityViewIsModal
          entering={reduceMotion ? undefined : FadeInDown.duration(420).easing(Easing.out(Easing.cubic))}
          style={[
            styles.card,
            {
              width: cardWidth,
              maxHeight: height - insets.top - insets.bottom - 32,
              backgroundColor: aurora.surface,
              borderColor: aurora.border,
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text numberOfLines={1} style={[styles.eyebrow, auroraFont('extrabold'), { color: blue.ink }]}>
                {eyebrow}
              </Text>
              <Text
                accessibilityRole="header"
                numberOfLines={2}
                style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}
              >
                {exerciseName}
              </Text>
            </View>
            <AuroraIconButton icon="close" accessibilityLabel="Cerrar" onPress={onClose} />
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View
              style={[
                styles.stage,
                {
                  height: stageHeight,
                  backgroundColor: aurora.isDark ? '#0b1528' : '#f3f7ff',
                  borderColor: aurora.border,
                },
              ]}
            >
              <StageGrid
                width={stageWidth}
                height={stageHeight}
                color={aurora.isDark ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.08)'}
              />
              <Image
                source={{ uri: gifUrl }}
                resizeMode="contain"
                accessibilityLabel={`Animación de ${exerciseName}`}
                style={styles.gif}
              />
              <View style={[styles.loopChip, { backgroundColor: aurora.surface, borderColor: blue.line }]}>
                <View style={[styles.loopDot, { backgroundColor: blue.tone }]} />
                <Text style={[styles.loopText, auroraFont('extrabold'), { color: blue.ink }]}>GIF · en bucle</Text>
              </View>
            </View>

            {description ? (
              <>
                <AuroraSectionLabel style={styles.descriptionLabel}>Descripción</AuroraSectionLabel>
                <Text style={[styles.description, auroraFont('medium'), { color: aurora.muted }]}>{description}</Text>
              </>
            ) : null}

            <AuroraButton
              label="Ver video de técnica"
              icon="play"
              variant="soft"
              height={50}
              onPress={onOpenVideo}
              style={styles.videoButton}
            />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

/**
 * Everything that plays an exercise's technique: the looping GIF with its description, the
 * catalogue video and, when the exercise has no video of its own, a YouTube search.
 */
export const TechniqueViewer = ({
  state,
  exerciseName,
  searchName,
  description,
  eyebrow = 'Técnica',
}: TechniqueViewerProps) => {
  const { media, mode, close, openVideo } = state;
  const showVideo = mode === 'video';

  return (
    <>
      {media.gifUrl ? (
        <TechniqueGifDialog
          visible={mode === 'gif'}
          gifUrl={media.gifUrl}
          exerciseName={exerciseName}
          description={description}
          eyebrow={eyebrow}
          onClose={close}
          onOpenVideo={openVideo}
        />
      ) : null}

      {!media.useYouTubeModal && media.videoUrl ? (
        <VideoPlayerModal visible={showVideo} videoUri={media.videoUrl} exerciseName={exerciseName} onClose={close} />
      ) : null}

      {media.useYouTubeModal ? (
        <YouTubePlayerModal
          visible={showVideo}
          exerciseName={exerciseName}
          searchName={searchName ?? undefined}
          youtubeUrl={media.videoUrl ?? undefined}
          onClose={close}
        />
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  card: {
    borderRadius: 30,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0px 40px 80px -40px rgba(6, 12, 24, 0.9)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingTop: 18,
    paddingLeft: 20,
    paddingRight: 16,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 4,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  body: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  stage: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  gif: {
    width: '100%',
    height: '100%',
  },
  loopChip: {
    position: 'absolute',
    left: 12,
    top: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  loopDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  loopText: {
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  descriptionLabel: {
    marginTop: 18,
    marginHorizontal: 4,
  },
  description: {
    marginTop: 6,
    marginHorizontal: 4,
    fontSize: 14.5,
    lineHeight: 23,
  },
  videoButton: {
    marginTop: 16,
  },
});

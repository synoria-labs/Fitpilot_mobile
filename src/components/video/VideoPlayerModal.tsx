import React, { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { auroraFont } from '../../theme/aurora';
import type { AuroraIconName } from '../aurora';
import { PLAYER_MUTED, PLAYER_NIGHT, PlayerSheet } from './PlayerSheet';

interface VideoPlayerModalProps {
  visible: boolean;
  videoUri: string;
  /** Title of what plays; an exercise by default, but recipes use the player too. */
  exerciseName: string;
  icon?: AuroraIconName;
  onClose: () => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({
  visible,
  videoUri,
  exerciseName,
  icon = 'barbell-outline',
  onClose,
}) => {
  const { width } = useWindowDimensions();
  const videoRef = useRef<VideoView>(null);

  const player = useVideoPlayer(visible ? videoUri : null, (player) => {
    player.loop = true;
    player.muted = false;
  });

  useEffect(() => {
    if (visible && player) {
      const timer = setTimeout(() => player.play(), 100);
      return () => clearTimeout(timer);
    }
  }, [visible, player]);

  useEffect(() => {
    if (!visible && player) {
      player.pause();
    }
  }, [visible, player]);

  const handleClose = useCallback(() => {
    player?.pause();
    onClose();
  }, [player, onClose]);

  // Entrar a fullscreen nativo (con rotación automática)
  const handleEnterFullscreen = useCallback(() => {
    videoRef.current?.enterFullscreen();
  }, []);

  // 16:9, a todo el ancho de la hoja.
  const videoHeight = width * (9 / 16);

  return (
    <PlayerSheet
      visible={visible}
      title={exerciseName}
      leading={<Ionicons name={icon} size={18} color="#93c5fd" />}
      action={{ icon: 'expand-outline', label: 'Pantalla completa', onPress: handleEnterFullscreen }}
      onClose={handleClose}
    >
      <View style={[styles.video, { height: videoHeight }]}>
        <LinearGradient colors={['#10203d', PLAYER_NIGHT]} style={StyleSheet.absoluteFill} />
        {player ? (
          <VideoView
            ref={videoRef}
            style={{ width, height: videoHeight }}
            player={player}
            nativeControls
            contentFit="contain"
          />
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={handleEnterFullscreen}
        style={({ pressed }) => [styles.expand, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
      >
        <Ionicons name="expand-outline" size={18} color={PLAYER_MUTED} />
        <Text style={[styles.expandText, auroraFont('bold')]}>Pantalla completa</Text>
      </Pressable>
    </PlayerSheet>
  );
};

const styles = StyleSheet.create({
  video: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  expand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    marginTop: 14,
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  expandText: {
    fontSize: 14,
    color: PLAYER_MUTED,
  },
});

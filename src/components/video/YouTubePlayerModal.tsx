import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { auroraFont } from '../../theme/aurora';
import { PLAYER_FAINT, PLAYER_NIGHT, PlayerSheet } from './PlayerSheet';

interface YouTubePlayerModalProps {
  visible: boolean;
  exerciseName: string;
  searchName?: string;
  youtubeUrl?: string | null;
  onClose: () => void;
}

const YOUTUBE_RED = '#ef4444';

/**
 * Builds a YouTube search URL from the exercise name.
 * Uses the English name (searchName) for better results since
 * YouTube has far more fitness content in English.
 * Falls back to exerciseName (Spanish) if searchName is not provided.
 */
const getYouTubeUrl = (
  exerciseName: string,
  searchName?: string,
  youtubeUrl?: string | null,
): string => {
  if (youtubeUrl) return youtubeUrl;
  const name = searchName || exerciseName;
  const query = encodeURIComponent(`${name} exercise tutorial proper form`);
  return `https://m.youtube.com/results?search_query=${query}`;
};

export const YouTubePlayerModal: React.FC<YouTubePlayerModalProps> = ({
  visible,
  exerciseName,
  searchName,
  youtubeUrl,
  onClose,
}) => {
  const { height } = useWindowDimensions();
  const [isLoading, setIsLoading] = useState(true);
  const webViewRef = useRef<WebView>(null);

  const url = getYouTubeUrl(exerciseName, searchName, youtubeUrl);

  const handleClose = useCallback(() => {
    setIsLoading(true);
    onClose();
  }, [onClose]);

  const handleOpenExternal = useCallback(() => {
    void Linking.openURL(url);
  }, [url]);

  return (
    <PlayerSheet
      visible={visible}
      title={exerciseName}
      leading={
        <View style={styles.badge}>
          <Ionicons name="play" size={11} color="#ffffff" />
        </View>
      }
      action={{ icon: 'open-outline', label: 'Abrir en YouTube', onPress: handleOpenExternal }}
      onClose={handleClose}
      // Tres cuartos de pantalla: YouTube necesita aire para sus resultados.
      style={{ height: height * 0.75 }}
    >
      <View style={styles.web}>
        {visible ? (
          <WebView
            ref={webViewRef}
            source={{ uri: url }}
            style={styles.webView}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            allowsFullscreenVideo
          />
        ) : null}

        {isLoading ? (
          <View accessibilityRole="progressbar" style={styles.loading}>
            <ActivityIndicator size="large" color={YOUTUBE_RED} />
            <Text style={[styles.loadingText, auroraFont('bold')]}>
              {youtubeUrl ? 'Cargando video...' : 'Buscando videos...'}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.hint}>
        <Ionicons name={youtubeUrl ? 'logo-youtube' : 'search-outline'} size={16} color={PLAYER_FAINT} />
        <Text style={[styles.hintText, auroraFont('semibold')]}>
          {youtubeUrl ? 'Video en YouTube' : 'Búsqueda automática en YouTube'}
        </Text>
      </View>
    </PlayerSheet>
  );
};

const styles = StyleSheet.create({
  badge: {
    width: 26,
    height: 18,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: YOUTUBE_RED,
  },
  web: {
    flex: 1,
    backgroundColor: '#0b0f17',
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: PLAYER_NIGHT,
  },
  loadingText: {
    fontSize: 14,
    color: '#cbd5e1',
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  hintText: {
    fontSize: 13,
    color: PLAYER_FAINT,
  },
});

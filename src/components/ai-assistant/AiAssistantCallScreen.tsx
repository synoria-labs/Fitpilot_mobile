import React, { useCallback, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { ChatAvatar } from '../chat-kit';
import { AiAssistantMessageParts } from './AiAssistantMessageParts';
import { useAiAssistantLiveCall } from '../../hooks/useAiAssistantLiveCall';
import { useAiAssistantStore } from '../../store/aiAssistantStore';
import { auroraFont } from '../../theme/aurora';
import { formatCallClock } from '../../utils/aiAssistantLive';

type Props = {
  /** The conversation the call starts from; null starts a new one. */
  conversationId: string | null;
};

const INK = '#f5f7fb';
const MUTED = 'rgba(245,247,251,0.68)';
const GROUND = '#060c18';
const VIOLET = '#8b5cf6';
const RED = '#ef4444';

/**
 * A live call with the copilot: voice, and the camera when the client turns
 * it on. Before the call it says what goes to Google and what is kept.
 */
export function AiAssistantCallScreen({ conversationId }: Props) {
  const call = useAiAssistantLiveCall(conversationId);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = React.useState<CameraType>('back');
  const cameraRef = useRef<CameraView>(null);
  const shared = useAiAssistantStore((state) =>
    conversationId
      ? Boolean(state.conversations.find((entry) => entry.id === conversationId)?.shared)
      : false,
  );
  const refreshConversations = useAiAssistantStore((state) => state.refreshConversations);
  const refreshActiveConversation = useAiAssistantStore((state) => state.refreshActiveConversation);

  const { setFrameSource } = call;
  // One small JPEG per tick, without shutter sound or flash of the preview.
  useEffect(() => {
    setFrameSource(async (maxSide) => {
      const camera = cameraRef.current;
      if (!camera) return null;
      const picture = await camera.takePictureAsync({
        quality: 0.5,
        exif: false,
        shutterSound: false,
      });
      if (!picture?.uri) return null;
      const context = ImageManipulator.manipulate(picture.uri);
      if ((picture.width ?? 0) >= (picture.height ?? 0)) {
        context.resize({ width: Math.min(maxSide, picture.width || maxSide) });
      } else {
        context.resize({ height: Math.min(maxSide, picture.height || maxSide) });
      }
      const image = await context.renderAsync();
      const saved = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
      return saved.base64 ?? null;
    });
    return () => setFrameSource(null);
  }, [setFrameSource]);

  const { duringPermissionPrompt } = call;
  const ensureCamera = useCallback(async () => {
    if (permission?.granted) return true;
    const answer = await duringPermissionPrompt(() => requestPermission());
    return answer.granted;
  }, [duringPermissionPrompt, permission?.granted, requestPermission]);

  const startCall = useCallback(
    async (video: boolean) => {
      // Without the camera the call still works with voice.
      const withCamera = video ? await ensureCamera() : false;
      void call.start({ video: withCamera });
    },
    [call, ensureCamera],
  );

  const toggleCamera = useCallback(async () => {
    if (call.cameraOn) {
      call.setCameraOn(false);
      return;
    }
    if (await ensureCamera()) call.setCameraOn(true);
  }, [call, ensureCamera]);

  const leave = useCallback(() => {
    const saved = call.result?.saved ? call.result.conversationId : null;
    void refreshConversations();
    if (saved && saved !== conversationId) {
      router.replace({ pathname: '/ai-assistant/[conversationId]', params: { conversationId: saved } });
      return;
    }
    if (saved) void refreshActiveConversation();
    router.back();
  }, [call.result, conversationId, refreshActiveConversation, refreshConversations]);

  const inCall = call.phase === 'live' || call.phase === 'reconnecting';
  const showCamera = inCall && call.cameraOn && Boolean(permission?.granted);

  if (call.phase === 'idle') {
    return (
      <SafeAreaView style={styles.root}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          hitSlop={12}
          style={styles.close}
        >
          <Ionicons name="close" size={26} color={INK} />
        </Pressable>
        <View style={styles.center}>
          <ChatAvatar identity="copilot" size={56} />
          <Text style={styles.title}>Llamar al asistente</Text>
          <Text style={styles.body}>
            Habla con el asistente en voz y, si quieres, muéstrale tu cámara: tu técnica, una etiqueta o tu
            plato.
          </Text>
          <Text style={styles.note}>
            Tu voz y las imágenes de la cámara se envían en tiempo real a Google (Gemini) para responderte. No
            guardamos el audio ni el video. Lo que se diga se guarda como texto en esta conversación
            {shared ? ', que compartes con tu profesional: podrá leerlo' : ''}.
          </Text>
          <Pressable
            onPress={() => void startCall(false)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed ? styles.pressed : null]}
          >
            <Ionicons name="call" size={20} color={INK} />
            <Text style={styles.primaryText}>Llamar</Text>
          </Pressable>
          <Pressable
            onPress={() => void startCall(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, pressed ? styles.pressed : null]}
          >
            <Ionicons name="videocam" size={20} color={INK} />
            <Text style={styles.primaryText}>Llamar con cámara</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (call.phase === 'ended' || call.phase === 'error') {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <ChatAvatar identity="copilot" size={56} />
          <Text style={styles.title}>
            {call.phase === 'error' ? 'No se pudo completar la llamada' : 'Llamada terminada'}
          </Text>
          <Text style={styles.body} accessibilityLiveRegion="polite">
            {call.phase === 'error'
              ? call.errorMessage
              : call.result?.saved
                ? 'Lo que se dijo quedó en el chat como texto.'
                : `Duró ${formatCallClock(call.elapsedSeconds)}.`}
          </Text>
          <Pressable
            onPress={leave}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed ? styles.pressed : null]}
          >
            <Text style={styles.primaryText}>Volver al chat</Text>
          </Pressable>
          {call.phase === 'error' ? (
            <Pressable
              onPress={() => void startCall(false)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondary, pressed ? styles.pressed : null]}
            >
              <Text style={styles.primaryText}>Intentar de nuevo</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const status =
    call.phase === 'starting'
      ? 'Conectando…'
      : call.phase === 'reconnecting'
        ? 'Reconectando…'
        : call.phase === 'ending'
          ? 'Terminando…'
          : call.endingSoon
            ? `Queda ${formatCallClock(call.remainingSeconds)}`
            : formatCallClock(call.elapsedSeconds);
  const ring = 1 + Math.min(0.35, call.assistantSpeaking ? 0.25 : call.userLevel * 0.5);

  return (
    <View style={styles.root}>
      {showCamera ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          mode="picture"
          animateShutter={false}
        />
      ) : null}
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Asistente FitPilot</Text>
          <Text style={[styles.headerStatus, call.endingSoon ? styles.warning : null]}>{status}</Text>
        </View>

        {showCamera ? (
          <View style={styles.flex} />
        ) : (
          <View style={[styles.flex, styles.center]}>
            <View
              style={[
                styles.ring,
                { transform: [{ scale: ring }], borderColor: call.assistantSpeaking ? VIOLET : MUTED },
              ]}
            >
              <ChatAvatar identity="copilot" size={56} />
            </View>
            {call.phase === 'starting' ? <ActivityIndicator color={INK} style={styles.spinner} /> : null}
          </View>
        )}

        {call.cards.length ? (
          <ScrollView style={styles.cards} contentContainerStyle={styles.cardsContent}>
            <AiAssistantMessageParts cards={call.cards} />
          </ScrollView>
        ) : null}

        <View style={styles.captions} accessibilityLiveRegion="polite">
          {call.phase === 'live' && !call.captions.length ? (
            <Text style={[styles.caption, styles.captionUser]}>
              Habla cuando quieras{call.videoAllowed ? ' o enciende la cámara para mostrarle algo' : ''}.
            </Text>
          ) : null}
          {call.captions.map((turn, index) => (
            <Text
              key={`${index}-${turn.role}`}
              style={[styles.caption, turn.role === 'user' ? styles.captionUser : null]}
              numberOfLines={3}
            >
              {turn.role === 'user' ? 'Tú: ' : ''}
              {turn.text}
            </Text>
          ))}
        </View>

        <View style={styles.controls}>
          <ControlButton
            icon={call.muted ? 'mic-off' : 'mic'}
            label={call.muted ? 'Activar micrófono' : 'Silenciar micrófono'}
            active={call.muted}
            onPress={() => call.setMuted(!call.muted)}
            disabled={!inCall}
          />
          {call.videoAllowed ? (
            <ControlButton
              icon={call.cameraOn ? 'videocam' : 'videocam-off'}
              label={call.cameraOn ? 'Apagar cámara' : 'Encender cámara'}
              active={!call.cameraOn}
              onPress={() => void toggleCamera()}
              disabled={!inCall}
            />
          ) : null}
          {showCamera ? (
            <ControlButton
              icon="camera-reverse-outline"
              label="Cambiar de cámara"
              onPress={() => setFacing((current) => (current === 'back' ? 'front' : 'back'))}
            />
          ) : null}
          <Pressable
            onPress={() => call.hangUp('hang_up')}
            accessibilityRole="button"
            accessibilityLabel="Colgar"
            disabled={call.phase === 'ending'}
            style={({ pressed }) => [styles.hangUp, pressed ? styles.pressed : null]}
          >
            <Ionicons name="call" size={26} color={INK} style={styles.hangUpIcon} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const ControlButton: React.FC<{
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}> = ({ icon, label, onPress, active, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ disabled: Boolean(disabled), selected: Boolean(active) }}
    style={({ pressed }) => [
      styles.control,
      active ? styles.controlActive : null,
      disabled ? styles.disabled : null,
      pressed ? styles.pressed : null,
    ]}
  >
    <Ionicons name={icon} size={24} color={active ? GROUND : INK} />
  </Pressable>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: GROUND },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 14, flex: 1 },
  close: { position: 'absolute', top: 56, right: 20, zIndex: 2 },
  title: { ...auroraFont('extrabold'), color: INK, fontSize: 22, textAlign: 'center', marginTop: 6 },
  body: { ...auroraFont('medium'), color: INK, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  note: { ...auroraFont('medium'), color: MUTED, fontSize: 12.5, lineHeight: 18, textAlign: 'center' },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    height: 52,
    borderRadius: 26,
    backgroundColor: VIOLET,
    marginTop: 8,
  },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  primaryText: { ...auroraFont('bold'), color: INK, fontSize: 16 },
  header: { alignItems: 'center', paddingTop: 12, gap: 2 },
  headerTitle: {
    ...auroraFont('extrabold'),
    color: INK,
    fontSize: 17,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 6,
  },
  headerStatus: {
    ...auroraFont('semibold'),
    color: INK,
    fontSize: 14,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 6,
  },
  warning: { color: '#fbbf24' },
  ring: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: { marginTop: 18 },
  cards: { maxHeight: 260, marginHorizontal: 16 },
  cardsContent: { paddingBottom: 8 },
  captions: { paddingHorizontal: 22, paddingVertical: 10, gap: 6, minHeight: 64 },
  caption: {
    ...auroraFont('semibold'),
    color: INK,
    fontSize: 15,
    lineHeight: 21,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  captionUser: { color: MUTED },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingVertical: 18,
  },
  control: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  controlActive: { backgroundColor: INK },
  hangUp: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: RED,
  },
  hangUpIcon: { transform: [{ rotate: '135deg' }] },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});

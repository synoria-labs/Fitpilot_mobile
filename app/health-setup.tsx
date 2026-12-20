import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { AuthBackdrop } from '../src/components/auth/AuthBackdrop';
import { withAlpha } from '../src/components/aurora/AuroraBackdrop';
import {
  AuroraButton,
  AuroraGlass,
  IconBadge,
  PulseHalo,
  type AuroraIconName,
} from '../src/components/aurora';
import { connectedHealthService } from '../src/services/connectedHealth';
import { markConnectedHealthSetupHandledForInstallation } from '../src/services/connectedHealthInstallation';
import { useAuthStore } from '../src/store/authStore';
import { auroraFont, useAurora, type AuroraTokens, type AuroraTone } from '../src/theme/aurora';
import {
  getConnectedHealthAuthorizationRecoveryMessage,
  getConnectedHealthAvailabilityCopy,
  getConnectedHealthPlatformLabel,
  isConnectedHealthAuthorizationNotApplied,
  isConnectedHealthAuthorizationPending,
} from '../src/utils/connectedHealthAuthorization';
import type { FitpilotHealthAvailability } from '../modules/fitpilot-health';

const valueProps: { icon: AuroraIconName; tone: AuroraTone; title: string; copy: string }[] = [
  {
    icon: 'moon-outline',
    tone: 'violet',
    title: 'Recuperación y descanso',
    copy: 'Sueño, HRV y FC en reposo para ajustar tu carga.',
  },
  {
    icon: 'flash-outline',
    tone: 'amber',
    title: 'Energía real',
    copy: 'Pasos y kcal activas para afinar tus objetivos.',
  },
  {
    icon: 'sparkles-outline',
    tone: 'rose',
    title: 'Recomendaciones',
    copy: 'Tu entrenador recibe señales para mejores ajustes.',
  },
];

// The rose-tinted ground the design gives this step, so it reads apart from the blue sign-in.
const HEALTH_GROUND = { light: '#f7f3f5', dark: '#12060b' } as const;

const SETTINGS_LABEL = Platform.OS === 'android' ? 'Abrir Health Connect' : 'Abrir ajustes';

export default function HealthSetupScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { refreshUser, user } = useAuthStore();
  const [availability, setAvailability] = useState<FitpilotHealthAvailability | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [shareWithTrainer, setShareWithTrainer] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permissionBlocked, setPermissionBlocked] = useState(false);
  const [needsAuthorizationRecovery, setNeedsAuthorizationRecovery] = useState(false);

  const isAvailable = availability?.available ?? false;
  const availabilityCopy = getConnectedHealthAvailabilityCopy(availability);
  const platformLabel = getConnectedHealthPlatformLabel(availability?.platform);
  const isBusy = isConnecting || isSkipping;
  const showSettingsAction = permissionBlocked || needsAuthorizationRecovery;
  const ground = aurora.isDark ? HEALTH_GROUND.dark : HEALTH_GROUND.light;
  const rose = aurora.tones.rose;

  const load = useCallback(async () => {
    try {
      const result = await connectedHealthService.isAvailable();
      setAvailability(result);
    } catch {
      setAvailability({ available: false, platform: 'unsupported', status: 'unsupported' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const finish = useCallback(async () => {
    if (!user?.id) {
      throw new Error('No fue posible identificar tu cuenta. Inicia sesión de nuevo.');
    }

    await markConnectedHealthSetupHandledForInstallation(user.id);
    await refreshUser();
    // The start route sends the client on to the copilot's step, or to the tabs.
    router.replace('/');
  }, [refreshUser, user?.id]);

  const handleConnect = async () => {
    setIsConnecting(true);
    setError(null);
    setPermissionBlocked(false);
    setNeedsAuthorizationRecovery(false);
    try {
      const status = await connectedHealthService.requestPermissions();
      if (isConnectedHealthAuthorizationNotApplied(status)) {
        // iOS: la hoja de Salud no se aplicó (se presentó en blanco y se cerró sola, o se
        // interrumpió). Ahora que el sync sube lo que sí puede leer, seguir de largo marcaría
        // el setup como completado con los permisos a medias o sin ninguno.
        setNeedsAuthorizationRecovery(true);
        setError(getConnectedHealthAuthorizationRecoveryMessage());
        return;
      }
      if (!status.granted.length) {
        // Sin permisos otorgados no tiene sentido sincronizar ni marcar como
        // completado: guiamos al usuario a concederlos en Health Connect.
        setPermissionBlocked(true);
        return;
      }
      await connectedHealthService.sync(30);
      await connectedHealthService.setSharing(shareWithTrainer).catch(() => undefined);
      await connectedHealthService.setSetupStatus('completed');
      await finish();
    } catch (err) {
      if (isConnectedHealthAuthorizationPending(err)) {
        // Ya pedimos autorización justo antes y la plataforma sigue sin aplicarla: el
        // mensaje crudo ("Authorization not determined") no le dice nada al usuario, así
        // que mostramos los pasos de recuperación y ofrecemos abrir los ajustes.
        setNeedsAuthorizationRecovery(true);
        setError(getConnectedHealthAuthorizationRecoveryMessage());
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo activar salud conectada. Intenta de nuevo.',
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSkip = async () => {
    setIsSkipping(true);
    setError(null);
    try {
      await connectedHealthService.setSetupStatus('skipped');
      await finish();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar tu preferencia. Intenta de nuevo.',
      );
    } finally {
      setIsSkipping(false);
    }
  };

  const openSettings = () => {
    void connectedHealthService.openSettings();
  };

  if (isLoading) {
    return (
      <View style={[styles.root, styles.centered, { backgroundColor: ground }]}>
        <AuthBackdrop width={width} height={height} palette="health" />
        <ActivityIndicator color={rose.tone} />
      </View>
    );
  }

  if (isConnecting) {
    return (
      <View style={[styles.root, styles.centered, { backgroundColor: ground }]}>
        <AuthBackdrop width={width} height={height} palette="health" />
        <View accessibilityRole="progressbar" accessibilityLiveRegion="polite" style={styles.connecting}>
          <ActivityIndicator size="large" color={rose.tone} />
          <Text style={[styles.connectingTitle, { color: aurora.text }]}>
            Conectando con {platformLabel}…
          </Text>
          <Text style={[styles.connectingCopy, { color: aurora.muted }]}>
            Acepta los permisos en la ventana del sistema. Solo leemos; nunca escribimos en tus datos.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: ground }]}>
      <AuthBackdrop width={width} height={height} palette="health" />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 34 }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(560)} style={styles.hero}>
          <HeartBadge aurora={aurora} />
          <Text style={[styles.eyebrow, { color: rose.ink }]}>Un paso más</Text>
          <Text accessibilityRole="header" style={[styles.title, { color: aurora.text }]}>
            Activa salud conectada
          </Text>
          <Text style={[styles.subtitle, { color: aurora.muted }]}>
            Conecta {platformLabel} para que tus métricas de recuperación y energía trabajen por
            ti. Solo lectura, tú mandas.
          </Text>
        </Animated.View>

        {isAvailable ? (
          <>
            <Animated.View entering={FadeInDown.duration(560).delay(80)} style={styles.propsSlot}>
              <AuroraGlass radius={24} padding={6} elevated>
                {valueProps.map((item) => (
                  <View key={item.title} style={styles.propRow}>
                    <IconBadge icon={item.icon} tone={item.tone} variant="solid" size={44} />
                    <View style={styles.flex}>
                      <Text style={[styles.propTitle, { color: aurora.text }]}>{item.title}</Text>
                      <Text style={[styles.propCopy, { color: aurora.muted }]}>{item.copy}</Text>
                    </View>
                  </View>
                ))}
              </AuroraGlass>
            </Animated.View>

            <Animated.View
              entering={FadeInDown.duration(560).delay(160)}
              style={[
                styles.consent,
                {
                  backgroundColor: aurora.surface,
                  borderColor: aurora.border,
                  boxShadow: aurora.shadow,
                },
              ]}
            >
              <View style={styles.flex}>
                <Text style={[styles.consentTitle, { color: aurora.text }]}>
                  Compartir con mi entrenador
                </Text>
                <Text style={[styles.consentCopy, { color: aurora.muted }]}>
                  Tu entrenador verá un resumen diario de tu actividad, sueño y recuperación.
                  Puedes desactivarlo cuando quieras.
                </Text>
              </View>
              <RoseSwitch
                value={shareWithTrainer}
                onChange={setShareWithTrainer}
                disabled={isBusy}
                accessibilityLabel="Compartir con mi entrenador"
                aurora={aurora}
              />
            </Animated.View>
          </>
        ) : (
          <StatusCard
            aurora={aurora}
            tone="amber"
            title={availabilityCopy.title}
            message={availabilityCopy.message}
          />
        )}

        {permissionBlocked ? (
          <StatusCard
            aurora={aurora}
            tone="amber"
            title="No se activó ningún permiso"
            message={`Abre ${platformLabel}, concede los permisos de FitPilot y vuelve a intentar la conexión.`}
          />
        ) : null}

        {error ? (
          <StatusCard
            aurora={aurora}
            tone="rose"
            title="No se pudo conectar"
            message={error}
          />
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: ground, paddingBottom: Math.max(insets.bottom + 12, 30) },
        ]}
      >
        {/* Content scrolling under the actions fades out instead of being cut off. */}
        <LinearGradient
          pointerEvents="none"
          colors={[withAlpha(ground, 0), ground]}
          style={styles.footerFade}
        />
        {isAvailable ? (
          <>
            <AuroraButton
              label="Conectar y activar"
              tone="rose"
              height={56}
              icon="link-outline"
              onPress={handleConnect}
              disabled={isBusy}
            />
            {showSettingsAction ? (
              <AuroraButton
                label={SETTINGS_LABEL}
                variant="outline"
                tone="neutral"
                height={54}
                icon="settings-outline"
                onPress={openSettings}
                disabled={isConnecting}
                style={styles.secondaryAction}
              />
            ) : null}
          </>
        ) : (
          <AuroraButton
            label={availabilityCopy.actionLabel ?? SETTINGS_LABEL}
            tone="rose"
            height={54}
            icon="settings-outline"
            onPress={openSettings}
            disabled={isBusy}
          />
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ahora no"
          accessibilityState={{ disabled: isBusy, busy: isSkipping }}
          onPress={() => {
            void handleSkip();
          }}
          disabled={isBusy}
          style={({ pressed }) => [styles.skip, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        >
          {isSkipping ? (
            <ActivityIndicator color={aurora.muted} />
          ) : (
            <Text style={[styles.skipText, { color: aurora.muted }]}>Ahora no</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

/** The rose tile with a beating heart-pulse, ringed by a halo, that opens the step. */
const HeartBadge = ({ aurora }: { aurora: AuroraTokens }) => {
  const reduceMotion = useReducedMotion();
  const beat = useSharedValue(1);
  const rose = aurora.tones.rose;

  useEffect(() => {
    if (reduceMotion) {
      beat.value = 1;
      return;
    }
    const ease = Easing.inOut(Easing.quad);
    // Two beats, then a rest: 1.6 s in all, like the design's `beat` keyframes.
    beat.value = withRepeat(
      withSequence(
        withTiming(1.12, { duration: 240, easing: ease }),
        withTiming(1, { duration: 240, easing: ease }),
        withTiming(1.07, { duration: 240, easing: ease }),
        withTiming(1, { duration: 240, easing: ease }),
        withTiming(1, { duration: 640 }),
      ),
      -1,
      false,
    );
  }, [beat, reduceMotion]);

  const glyphStyle = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  return (
    <View style={styles.heartSlot}>
      <PulseHalo radius={30} color={rose.soft} reach={12} />
      <LinearGradient
        colors={rose.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.heartTile, { boxShadow: `0px 24px 40px -18px ${rose.tone}` }]}
      >
        <Animated.View style={glyphStyle}>
          <Svg
            width={40}
            height={40}
            viewBox="0 0 24 24"
            fill="none"
            stroke={aurora.onTone}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            <Path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
          </Svg>
        </Animated.View>
      </LinearGradient>
    </View>
  );
};

type RoseSwitchProps = {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  aurora: AuroraTokens;
};

/** The design's switch: a rose gradient track when on, with a sprung thumb. */
const RoseSwitch = ({ value, onChange, disabled, accessibilityLabel, aurora }: RoseSwitchProps) => {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(value ? 20 : 0);

  useEffect(() => {
    offset.value = reduceMotion
      ? value ? 20 : 0
      : withTiming(value ? 20 : 0, { duration: 250, easing: Easing.bezier(0.34, 1.36, 0.64, 1) });
  }, [offset, reduceMotion, value]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      onPress={() => onChange(!value)}
      disabled={disabled}
      hitSlop={6}
      style={[styles.track, { backgroundColor: aurora.surface3, opacity: disabled ? 0.5 : 1 }]}
    >
      {value ? (
        <LinearGradient
          colors={aurora.tones.rose.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Animated.View style={[styles.thumb, thumbStyle]} />
    </Pressable>
  );
};

type StatusCardProps = {
  aurora: AuroraTokens;
  tone: 'amber' | 'rose';
  title?: string;
  message: string;
};

/** A notice on a surface ringed in its tone: why the connection can't go ahead, or what failed. */
const StatusCard = ({ aurora, tone, title, message }: StatusCardProps) => {
  const colors = aurora.tones[tone];

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.status,
        {
          backgroundColor: aurora.surface,
          borderColor: colors.line,
          boxShadow: `0px 0px 0px 4px ${colors.soft}, ${aurora.shadow}`,
        },
      ]}
    >
      <View style={[styles.statusIcon, { backgroundColor: colors.soft }]}>
        <Ionicons name="alert-circle-outline" size={20} color={colors.ink} />
      </View>
      <View style={styles.flex}>
        {title ? <Text style={[styles.statusTitle, { color: aurora.text }]}>{title}</Text> : null}
        <Text style={[styles.statusText, { color: aurora.muted }, title ? styles.statusTextSpaced : null]}>
          {message}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  hero: {
    alignItems: 'center',
  },
  heartSlot: {
    width: 92,
    height: 92,
  },
  heartTile: {
    width: 92,
    height: 92,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    ...auroraFont('extrabold'),
    marginTop: 22,
    fontSize: 11,
    letterSpacing: 1.76,
    textTransform: 'uppercase',
  },
  title: {
    ...auroraFont('extrabold'),
    marginTop: 6,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: -0.56,
    textAlign: 'center',
  },
  subtitle: {
    ...auroraFont('medium'),
    marginTop: 10,
    maxWidth: 320,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
  },
  propsSlot: {
    marginTop: 24,
  },
  propRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
  },
  propTitle: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    lineHeight: 20,
  },
  propCopy: {
    ...auroraFont('medium'),
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
  },
  consent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  consentTitle: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    lineHeight: 20,
  },
  consentCopy: {
    ...auroraFont('medium'),
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
  },
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    boxShadow: '0px 2px 6px rgba(15, 23, 42, 0.25)',
  },
  status: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  statusIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: {
    ...auroraFont('extrabold'),
    fontSize: 15,
    lineHeight: 20,
  },
  statusText: {
    ...auroraFont('medium'),
    fontSize: 13,
    lineHeight: 19.5,
  },
  statusTextSpaced: {
    marginTop: 4,
  },
  connecting: {
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 40,
  },
  connectingTitle: {
    ...auroraFont('extrabold'),
    fontSize: 18,
    lineHeight: 24,
    textAlign: 'center',
  },
  connectingCopy: {
    ...auroraFont('medium'),
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  footerFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -28,
    height: 28,
  },
  secondaryAction: {
    marginTop: 10,
  },
  skip: {
    height: 48,
    marginTop: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  skipText: {
    ...auroraFont('bold'),
    fontSize: 15,
  },
});

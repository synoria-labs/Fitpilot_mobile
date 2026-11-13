import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auroraFont, auroraHeroGradient } from '../../theme/aurora';
import { withAlpha } from './AuroraBackdrop';
import type { AuroraIconName } from './IconBadge';

export type AuroraNoticeConfig = {
  message: string;
  subtitle?: string;
  icon: AuroraIconName;
  /** Tint of the icon; sky by default. */
  iconColor?: string;
};

type AuroraNoticeProps = {
  visible: boolean;
  config: AuroraNoticeConfig | null;
  onHide: () => void;
  /** Milliseconds on screen before it leaves by itself. */
  duration?: number;
  placement?: 'top' | 'bottom';
  /** Distance from the edge it hangs from, past the safe area. */
  offset?: number;
};

const TRAVEL = 18;

/**
 * A short confirmation on the night surface («Serie completada», «Rangos guardados») that slips in
 * from its edge, stays a moment and leaves. It never takes touches.
 */
export const AuroraNotice = ({
  visible,
  config,
  onHide,
  duration = 1800,
  placement = 'top',
  offset = 12,
}: AuroraNoticeProps) => {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(0);
  const direction = placement === 'top' ? -1 : 1;

  useEffect(() => {
    if (!visible || !config) {
      shown.value = 0;
      return undefined;
    }

    shown.value = withTiming(1, { duration: reduceMotion ? 0 : 320, easing: Easing.out(Easing.cubic) });
    const timer = setTimeout(() => {
      shown.value = withTiming(0, { duration: reduceMotion ? 0 : 260 }, (finished) => {
        if (finished) {
          runOnJS(onHide)();
        }
      });
    }, duration);

    return () => clearTimeout(timer);
  }, [config, duration, onHide, reduceMotion, shown, visible]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [
      { translateY: (1 - shown.value) * TRAVEL * direction },
      { scale: 0.96 + shown.value * 0.04 },
    ],
  }));

  if (!config) {
    return null;
  }

  const iconColor = config.iconColor ?? '#7dd3fc';

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.container,
        placement === 'top' ? { top: insets.top + offset } : { bottom: insets.bottom + offset },
        animatedStyle,
      ]}
    >
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.card}>
        <LinearGradient
          colors={auroraHeroGradient}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.icon, { backgroundColor: withAlpha(iconColor, 0.14) }]}>
          <Ionicons name={config.icon} size={18} color={iconColor} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.message, auroraFont('extrabold')]}>{config.message}</Text>
          {config.subtitle ? (
            <Text style={[styles.subtitle, auroraFont('medium')]}>{config.subtitle}</Text>
          ) : null}
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    alignItems: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    overflow: 'hidden',
    boxShadow: '0px 24px 40px -22px rgba(10, 22, 48, 0.85)',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  message: {
    fontSize: 14,
    lineHeight: 19,
    color: '#eef3fb',
  },
  subtitle: {
    marginTop: 1,
    fontSize: 12.5,
    lineHeight: 17,
    color: '#a9bad3',
    fontVariant: ['tabular-nums'],
  },
});

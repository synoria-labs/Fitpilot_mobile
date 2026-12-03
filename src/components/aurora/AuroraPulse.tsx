import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const useLoop = (active: boolean, duration: number) => {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!active || reduceMotion) {
      cancelAnimation(progress);
      progress.value = 0;
      return undefined;
    }
    progress.value = 0;
    progress.value = withRepeat(withTiming(1, { duration, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(progress);
  }, [active, duration, progress, reduceMotion]);

  return progress;
};

type PulseHaloProps = {
  /** Radius of the surface it surrounds. */
  radius: number;
  color: string;
  active?: boolean;
  /** How far the halo travels before it fades out. */
  reach?: number;
};

/**
 * A halo that leaves the edge of its parent and fades, over and over: «something is running here».
 * Lay it as the first child of the surface it should surround.
 */
export const PulseHalo = ({ radius, color, active = true, reach = 14 }: PulseHaloProps) => {
  const progress = useLoop(active, 1600);

  const style = useAnimatedStyle(() => {
    const spread = progress.value * reach;
    return {
      top: -spread,
      left: -spread,
      right: -spread,
      bottom: -spread,
      borderRadius: radius + spread,
      opacity: active ? 0.42 * (1 - progress.value) : 0,
    };
  });

  return <Animated.View pointerEvents="none" style={[styles.halo, { backgroundColor: color }, style]} />;
};

type PingDotProps = {
  color: string;
  size?: number;
  /** A still dot when nothing is live. */
  live?: boolean;
};

/** A dot with a ring that pings outwards while something is live. */
export const PingDot = ({ color, size = 7, live = true }: PingDotProps) => {
  const progress = useLoop(live, 1800);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: live ? 0.8 * (1 - progress.value) : 0,
    transform: [{ scale: 0.6 + progress.value * 1.8 }],
  }));

  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.ring,
          { width: size, height: size, borderRadius: size / 2, borderColor: color },
          ringStyle,
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  halo: {
    position: 'absolute',
  },
  ring: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 2,
  },
});

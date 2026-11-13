import React, { useEffect } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const GROW_EASING = Easing.bezier(0.22, 1, 0.36, 1);

/** A bar (or a stack of them) that rises from the baseline once, when it first shows its numbers. */
export const GrowingStack = ({
  delay,
  children,
  style,
}: {
  delay: number;
  children?: React.ReactNode;
  style: StyleProp<ViewStyle>;
}) => {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(delay, withTiming(1, { duration: 800, easing: GROW_EASING }));
  }, [delay, progress, reduceMotion]);

  const growStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: progress.value }] }));

  return <Animated.View style={[style, styles.origin, growStyle]}>{children}</Animated.View>;
};

const styles = StyleSheet.create({
  origin: {
    transformOrigin: 'bottom',
  },
});

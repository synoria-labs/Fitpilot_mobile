import React, { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { clamp } from '../../utils/math';
import { toSvgId } from './AuroraBackdrop';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type AuroraRingKnob = {
  size: number;
  color: string;
  borderColor: string;
  borderWidth: number;
};

type AuroraRingProps = {
  /** 0–1 of the ring; null leaves only the track. */
  progress: number | null;
  size: number;
  stroke: number;
  /** Start and end of the arc's gradient. */
  colors: readonly [string, string];
  trackColor: string;
  /** How long the arc takes to reach a new value. */
  duration?: number;
  /** `linear` suits a clock that advances every second; `out` settles a score into place. */
  easing?: 'out' | 'linear';
  /** Starts empty and fills when it appears. */
  fillOnAppear?: boolean;
  /** A handle that rides the end of the arc. */
  knob?: AuroraRingKnob;
  /** Centred over the ring. */
  children?: React.ReactNode;
};

/** A ring that fills clockwise from the top in a gradient; the base of scores and countdowns. */
export const AuroraRing = ({
  progress,
  size,
  stroke,
  colors,
  trackColor,
  duration = 900,
  easing = 'out',
  fillOnAppear = false,
  knob,
  children,
}: AuroraRingProps) => {
  const reduceMotion = useReducedMotion();
  const gradientId = toSvgId(useId());
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const target = progress == null ? 0 : clamp(progress, 0, 1);
  const value = useSharedValue(fillOnAppear && !reduceMotion ? 0 : target);

  useEffect(() => {
    value.value = reduceMotion
      ? target
      : withTiming(target, {
          duration,
          easing: easing === 'linear' ? Easing.linear : Easing.out(Easing.cubic),
        });
  }, [duration, easing, reduceMotion, target, value]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - value.value),
  }));

  const knobSize = knob?.size ?? 0;
  const knobStyle = useAnimatedStyle(() => {
    const angle = value.value * 2 * Math.PI - Math.PI / 2;
    return {
      transform: [
        { translateX: size / 2 + radius * Math.cos(angle) - knobSize / 2 },
        { translateY: size / 2 + radius * Math.sin(angle) - knobSize / 2 },
      ],
    };
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={styles.svg}>
        <Defs>
          <SvgLinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors[0]} />
            <Stop offset="1" stopColor={colors[1]} />
          </SvgLinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={stroke} fill="none" />
        {progress != null ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={`url(#${gradientId})`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            fill="none"
            animatedProps={arcProps}
          />
        ) : null}
      </Svg>
      {knob && progress != null ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.knob,
            {
              width: knob.size,
              height: knob.size,
              borderRadius: knob.size / 2,
              backgroundColor: knob.color,
              borderColor: knob.borderColor,
              borderWidth: knob.borderWidth,
            },
            knobStyle,
          ]}
        />
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  svg: {
    position: 'absolute',
    transform: [{ rotate: '-90deg' }],
  },
  knob: {
    position: 'absolute',
    left: 0,
    top: 0,
    boxShadow: '0px 6px 14px -4px rgba(6, 12, 24, 0.45)',
  },
});

import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { AuroraGlassLayer } from './AuroraGlass';
import { PulseHalo } from './AuroraPulse';
import type { AuroraIconName } from './IconBadge';

type AuroraButtonProps = {
  label: string;
  onPress?: () => void;
  /**
   * `solid`: the tone's gradient, for the one main action. `soft`: a tinted fill. `outline`: a
   * surface with an edge. `ghost`: text only.
   */
  variant?: 'solid' | 'soft' | 'outline' | 'ghost';
  /** `neutral` reads as plain text; a tone tints edge and label. */
  tone?: AuroraTone | 'neutral';
  height?: number;
  icon?: AuroraIconName;
  /** A rounded badge with an icon at the far end; the label stays centred. */
  badgeIcon?: AuroraIconName;
  /** A dashed edge, for «add one more». Only with `outline`. */
  dashed?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Breathes a halo while the thing it controls is running. */
  pulsing?: boolean;
  /** One of a set of exclusive choices: announced as a radio, checked when `variant` is solid. */
  choice?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

const getFontSize = (height: number) =>
  height >= 56 ? 16 : height >= 54 ? 15.5 : height >= 50 ? 15 : height >= 48 ? 14.5 : 13.5;

/** The buttons of the Aurora screens: one gradient call to action and its quieter companions. */
export const AuroraButton = ({
  label,
  onPress,
  variant = 'solid',
  tone = 'blue',
  height = 52,
  icon,
  badgeIcon,
  dashed = false,
  loading = false,
  disabled = false,
  pulsing = false,
  choice = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: AuroraButtonProps) => {
  const aurora = useAurora();
  const colors = tone === 'neutral' ? null : aurora.tones[tone];
  const radius = Math.round(height * 0.32);
  const isSolid = variant === 'solid';
  const solidColors = colors ?? aurora.tones.blue;
  const inactive = disabled || loading;
  const textColor = isSolid ? aurora.onTone : colors ? colors.ink : aurora.text;
  const iconSize = height >= 54 ? 18 : 17;

  const surface: ViewStyle =
    variant === 'soft'
      ? {
          backgroundColor: colors ? colors.soft : aurora.surface2,
          borderWidth: 1,
          borderColor: colors ? colors.line : aurora.border,
        }
      : variant === 'outline'
        ? {
            backgroundColor: dashed ? 'transparent' : aurora.surface,
            borderWidth: dashed ? 1.5 : 1,
            borderStyle: dashed ? 'dashed' : 'solid',
            borderColor: colors ? colors.line : aurora.borderStrong,
          }
        : {};

  return (
    <Pressable
      testID={testID}
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading, ...(choice ? { checked: isSolid } : null) }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          borderRadius: radius,
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        isSolid && !disabled ? { boxShadow: `0px 16px 30px -16px ${solidColors.tone}` } : null,
        style,
      ]}
    >
      {pulsing && !inactive ? <PulseHalo radius={radius} color={solidColors.tone} /> : null}
      <View style={[styles.fill, { borderRadius: radius }, surface]}>
        {isSolid ? (
          <LinearGradient
            colors={solidColors.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {badgeIcon ? <View style={styles.badgeSpacer} /> : null}
        <View style={[styles.content, badgeIcon ? styles.contentCentered : null]}>
          {loading ? (
            <ActivityIndicator size="small" color={textColor} />
          ) : icon ? (
            <Ionicons name={icon} size={iconSize} color={textColor} />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              auroraFont(variant === 'ghost' && tone === 'neutral' ? 'bold' : 'extrabold'),
              { fontSize: getFontSize(height), color: textColor },
            ]}
          >
            {label}
          </Text>
        </View>
        {badgeIcon ? (
          <View style={styles.badge}>
            <Ionicons name={badgeIcon} size={18} color={textColor} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
};

type AuroraIconButtonProps = {
  icon: AuroraIconName;
  accessibilityLabel: string;
  onPress?: () => void;
  /**
   * `glass` floats over the aurora, `surface` sits on a sheet, `tone` steps through a list and
   * `onDark` lives on the night sheets of the players.
   */
  variant?: 'glass' | 'surface' | 'tone' | 'onDark';
  tone?: AuroraTone;
  disabled?: boolean;
  size?: number;
  iconSize?: number;
  /** Fills its row's height instead of staying square. */
  stretch?: boolean;
  testID?: string;
};

/** A 44-point square icon button. */
export const AuroraIconButton = ({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  tone = 'blue',
  disabled = false,
  size = 44,
  iconSize = 19,
  stretch = false,
  testID,
}: AuroraIconButtonProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];
  const radius = 14;

  const look: { box: ViewStyle; color: string } =
    variant === 'glass'
      ? { box: { boxShadow: aurora.shadow }, color: aurora.text }
      : variant === 'onDark'
        ? { box: { backgroundColor: 'rgba(255, 255, 255, 0.08)' }, color: '#eef3fb' }
        : variant === 'tone'
          ? disabled
            ? { box: { borderWidth: 1, borderColor: aurora.border }, color: aurora.borderStrong }
            : { box: { backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.line }, color: colors.ink }
          : {
              box: { backgroundColor: aurora.surface2, borderWidth: 1, borderColor: aurora.border },
              color: aurora.text,
            };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={size < 44 ? (44 - size) / 2 : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: stretch ? undefined : size, borderRadius: radius },
        stretch ? styles.iconButtonStretch : null,
        look.box,
        { transform: [{ scale: pressed ? 0.95 : 1 }] },
      ]}
    >
      {variant === 'glass' ? <AuroraGlassLayer radius={radius} /> : null}
      <Ionicons name={icon} size={iconSize} color={look.color} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    alignSelf: 'stretch',
  },
  fill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  content: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contentCentered: {
    flex: 1,
  },
  badgeSpacer: {
    width: 34,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonStretch: {
    alignSelf: 'stretch',
  },
});

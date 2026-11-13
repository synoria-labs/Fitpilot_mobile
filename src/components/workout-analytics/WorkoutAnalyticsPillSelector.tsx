import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { auroraFont, useAurora } from '../../theme/aurora';
import { formatInteger } from '../../utils/formatters';

type PillSelectorItem = {
  value: string;
  label: string;
  /** How many results the option holds, shown in a small badge; omit it while it is unknown. */
  count?: number | null;
};

interface WorkoutAnalyticsPillSelectorProps {
  items: readonly PillSelectorItem[];
  value: string;
  onChange: (nextValue: string) => void;
  accessibilityLabel?: string;
  /** Side padding of the screen: the row scrolls edge to edge and rests on this inset. */
  bleed?: number;
}

/** Fila deslizable de opciones excluyentes; la elegida lleva el degradado del módulo. */
export const WorkoutAnalyticsPillSelector: React.FC<WorkoutAnalyticsPillSelectorProps> = ({
  items,
  value,
  onChange,
  accessibilityLabel,
  bleed = 0,
}) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={{ marginHorizontal: -bleed }}
      contentContainerStyle={[styles.content, { paddingHorizontal: bleed }]}
    >
      {items.map((item) => {
        const isActive = item.value === value;
        const hasCount = item.count != null;

        return (
          <Pressable
            key={item.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: isActive }}
            accessibilityLabel={hasCount ? `${item.label}, ${formatInteger(item.count ?? 0)}` : item.label}
            onPress={() => onChange(item.value)}
            style={({ pressed }) => [
              styles.pill,
              hasCount ? styles.pillWithCount : null,
              isActive
                ? { boxShadow: `0px 10px 20px -12px ${blue.tone}` }
                : { backgroundColor: aurora.surface, borderWidth: 1, borderColor: aurora.borderStrong },
              { transform: [{ scale: pressed ? 0.97 : 1 }] },
            ]}
          >
            {isActive ? (
              <LinearGradient
                colors={blue.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[StyleSheet.absoluteFill, styles.fill]}
              />
            ) : null}
            <Text
              style={[
                styles.pillText,
                auroraFont(isActive ? 'extrabold' : 'bold'),
                { color: isActive ? aurora.onTone : aurora.text },
              ]}
            >
              {item.label}
            </Text>
            {hasCount ? (
              <View
                style={[
                  styles.count,
                  { backgroundColor: isActive ? 'rgba(255, 255, 255, 0.85)' : aurora.surface2 },
                ]}
              >
                <Text
                  style={[
                    styles.countText,
                    auroraFont('extrabold'),
                    // On the light badge the dark theme's pale ink would vanish.
                    { color: isActive ? (aurora.isDark ? aurora.onTone : blue.ink) : aurora.muted },
                  ]}
                >
                  {formatInteger(item.count ?? 0)}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 8,
    // Room for the chosen pill's shadow, which the row would clip.
    paddingBottom: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 15,
    borderRadius: 999,
  },
  pillWithCount: {
    paddingRight: 8,
  },
  fill: {
    borderRadius: 999,
  },
  pillText: {
    fontSize: 13,
  },
  count: {
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderRadius: 999,
  },
  countText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
});

export default WorkoutAnalyticsPillSelector;

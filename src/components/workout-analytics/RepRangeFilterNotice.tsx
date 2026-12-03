import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';

type RepRangeFilterNoticeProps = {
  /** Colour of the range in the charts, so the notice reads as the same thing. */
  color: string;
  /** The part that names the range, in the strong ink: «8–12 reps». */
  emphasis: string;
  /** Plain words before and after it. */
  before?: string;
  after?: string;
  onClear: () => void;
};

/** Says the screen only shows one rep range, and takes the filter off. */
export const RepRangeFilterNotice = ({ color, emphasis, before, after, onClear }: RepRangeFilterNoticeProps) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;

  return (
    <View
      style={[styles.notice, { backgroundColor: aurora.surface, borderColor: aurora.border, boxShadow: aurora.shadow }]}
    >
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={[styles.text, auroraFont('medium'), { color: aurora.muted }]}>
        {before}
        <Text style={[auroraFont('extrabold'), { color: aurora.text }]}>{emphasis}</Text>
        {after}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quitar el filtro de repeticiones"
        hitSlop={4}
        onPress={onClear}
        style={({ pressed }) => [
          styles.clear,
          { backgroundColor: blue.soft, transform: [{ scale: pressed ? 0.96 : 1 }] },
        ]}
      >
        <Text style={[styles.clearText, auroraFont('extrabold'), { color: blue.ink }]}>Quitar</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  clear: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  clearText: {
    fontSize: 12.5,
  },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { formatLocalShortWeekday, getLocalDayNumber } from '../../utils/date';

type AuroraDateTileProps = {
  /** A `YYYY-MM-DD` key or a date. */
  date: Date | string;
  /** Tinted with the module's tone: today, or the session under way. */
  highlighted?: boolean;
  /** Tone of the weekday; `slate` keeps it quiet. */
  weekdayTone?: AuroraTone;
  tone?: AuroraTone;
  height?: number;
};

/** A day as a small tile: the weekday above its number, at the start of a row. */
export const AuroraDateTile = ({
  date,
  highlighted = false,
  weekdayTone,
  tone = 'blue',
  height = 50,
}: AuroraDateTileProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];
  const weekdayColor =
    weekdayTone === 'slate' ? aurora.faint : aurora.tones[weekdayTone ?? tone].ink;

  return (
    <View
      style={[
        styles.tile,
        { height },
        highlighted
          ? { backgroundColor: colors.soft, borderColor: colors.line }
          : { backgroundColor: aurora.surface2, borderColor: aurora.border },
      ]}
    >
      <Text style={[styles.weekday, auroraFont('extrabold'), { color: weekdayColor }]}>
        {formatLocalShortWeekday(date)}
      </Text>
      <Text style={[styles.day, auroraFont('extrabold'), { color: aurora.text }]}>{getLocalDayNumber(date)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  tile: {
    width: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  day: {
    fontSize: 18,
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
  },
});

import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSlidingCapsuleStyle } from '../../hooks/useWeekStripMotion';
import { auroraFont, useAurora } from '../../theme/aurora';
import { getLocalDayNumber } from '../../utils/date';
import { getWeekdayLetter } from '../../utils/weekdayLetter';
import { SlantedCapsule, getSlantedCapsuleBox, slantShift } from '../aurora';

export type SplitStripDay = {
  dateKey: string;
  /** How the day stands: all done, a session under way, still to do, or rest. */
  mark: 'done' | 'active' | 'pending' | 'rest';
  isToday: boolean;
  /** What a screen reader says for the day. */
  label: string;
};

type SplitWeekStripProps = {
  days: SplitStripDay[];
  selectedDateKey: string | null;
  onSelect: (dateKey: string) => void;
  /** Width of the row as the screen lays it out; the measured one replaces it when it arrives. */
  width: number;
};

const STRIP_HEIGHT = 70;
const CAPSULE_WIDTH = 44;
const CAPSULE_BOX = getSlantedCapsuleBox(CAPSULE_WIDTH, STRIP_HEIGHT);
// A week fits across; a longer microcycle keeps this rhythm and scrolls.
const VISIBLE_DAYS = 7;

// Letter, number and mark follow the capsule's slant on the chosen day.
const LETTER_SHIFT = slantShift(-16);
const NUMBER_SHIFT = slantShift(2);
const MARK_SHIFT = slantShift(19);

/** The days of the microcycle in a row; the leaning capsule holds the chosen one. */
export const SplitWeekStrip = ({ days, selectedDateKey, onSelect, width }: SplitWeekStripProps) => {
  const aurora = useAurora();
  const scrollRef = useRef<ScrollView>(null);
  // A layout event can come late inside an entering animation (or not at all), so the row starts
  // from the width the screen gives it instead of collapsing to nothing while it waits.
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const rowWidth = measuredWidth > 0 ? measuredWidth : width;
  const blue = aurora.tones.blue;
  const column = rowWidth > 0 ? rowWidth / Math.min(Math.max(days.length, 1), VISIBLE_DAYS) : 0;
  const selectedIndex = days.findIndex((day) => day.dateKey === selectedDateKey);
  const scrolls = days.length > VISIBLE_DAYS;
  const capsuleStyle = useSlidingCapsuleStyle(
    selectedIndex >= 0 && column > 0 ? selectedIndex * column + column / 2 - CAPSULE_BOX.width / 2 : null,
  );

  // A long microcycle opens (and follows the choice) with the chosen day in view.
  useEffect(() => {
    if (!scrolls || column <= 0 || selectedIndex < 0) {
      return;
    }
    scrollRef.current?.scrollTo({
      x: Math.max(0, (selectedIndex - Math.floor(VISIBLE_DAYS / 2)) * column),
      animated: true,
    });
  }, [column, scrolls, selectedIndex]);

  const handleLayout = (event: LayoutChangeEvent) => setMeasuredWidth(event.nativeEvent.layout.width);

  return (
    <View onLayout={handleLayout} style={styles.strip}>
      <ScrollView
        ref={scrollRef}
        horizontal
        scrollEnabled={scrolls}
        showsHorizontalScrollIndicator={false}
        accessibilityRole="list"
        accessibilityLabel="Días del microciclo"
      >
        <View style={[styles.row, { width: column * days.length }]}>
          <Animated.View pointerEvents="none" style={[styles.capsule, capsuleStyle]}>
            <SlantedCapsule width={CAPSULE_WIDTH} height={STRIP_HEIGHT} colors={blue.gradient} shadow={blue.tone} />
          </Animated.View>

          {days.map((day) => {
            const selected = day.dateKey === selectedDateKey;
            const color = selected ? aurora.onTone : day.isToday ? blue.ink : aurora.text;
            const filled = day.mark === 'active' || (day.mark === 'pending' && day.isToday);

            return (
              <Pressable
                key={day.dateKey}
                accessibilityRole="button"
                accessibilityLabel={day.label}
                accessibilityState={{ selected }}
                onPress={() => onSelect(day.dateKey)}
                style={[styles.day, { width: column }]}
              >
                <Text style={[styles.letter, auroraFont('bold'), { color }, selected ? LETTER_SHIFT : null]}>
                  {getWeekdayLetter(day.dateKey) ?? ''}
                </Text>
                <Text style={[styles.number, auroraFont('extrabold'), { color }, selected ? NUMBER_SHIFT : null]}>
                  {getLocalDayNumber(day.dateKey)}
                </Text>
                <View style={[styles.markBox, selected ? MARK_SHIFT : null]}>
                  {day.mark === 'rest' ? (
                    <View style={[styles.rest, { backgroundColor: selected ? aurora.onTone : aurora.borderStrong }]} />
                  ) : day.mark === 'done' ? (
                    <View
                      style={[styles.dot, { backgroundColor: selected ? aurora.onTone : aurora.tones.emerald.tone }]}
                    />
                  ) : filled ? (
                    <View style={[styles.dot, { backgroundColor: color }]} />
                  ) : (
                    <View
                      style={[styles.dot, styles.ring, { borderColor: selected ? aurora.onTone : aurora.borderStrong }]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  strip: {
    height: STRIP_HEIGHT,
  },
  row: {
    flexDirection: 'row',
    height: STRIP_HEIGHT,
  },
  capsule: {
    position: 'absolute',
    left: 0,
    top: (STRIP_HEIGHT - CAPSULE_BOX.height) / 2,
  },
  day: {
    height: STRIP_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  letter: {
    fontSize: 11,
    lineHeight: 14,
    opacity: 0.85,
  },
  number: {
    fontSize: 16,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  markBox: {
    height: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  ring: {
    borderWidth: 1.5,
  },
  rest: {
    width: 10,
    height: 2,
    borderRadius: 1,
  },
});

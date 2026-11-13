import React, { useEffect } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import type {
  HistoricalWorkoutAnalyticsScopeKind,
  WorkoutAnalyticsContextItem,
  WorkoutAnalyticsContextPickerSection,
} from '../../utils/workoutAnalyticsContext';
import { formatLocalShortDateRange } from '../../utils/date';
import { AuroraSectionLabel, AuroraSheet, AuroraSheetHeader, IconBadge } from '../aurora';

interface WorkoutAnalyticsContextPickerModalProps {
  visible: boolean;
  scopeKind: HistoricalWorkoutAnalyticsScopeKind;
  sections: WorkoutAnalyticsContextPickerSection[];
  selectedId: string | null;
  /** The week, block or programme under way today; it carries the «En curso» tag. */
  currentId?: string | null;
  isLoading?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onRetry?: () => void;
  onSelect: (item: WorkoutAnalyticsContextItem) => void;
}

const SCOPE_TITLES: Record<HistoricalWorkoutAnalyticsScopeKind, string> = {
  program: 'Seleccionar programa',
  mesocycle: 'Seleccionar bloque',
  microcycle: 'Seleccionar microciclo',
};

/** A row of the list still on its way: three bars that breathe, each a beat after the last. */
const SkeletonRow = ({ index }: { index: number }) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0.55);

  useEffect(() => {
    if (reduceMotion) {
      pulse.value = 0.8;
      return undefined;
    }
    pulse.value = withDelay(
      index * 120,
      withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }), -1, true),
    );
    return () => cancelAnimation(pulse);
  }, [index, pulse, reduceMotion]);

  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      style={[styles.skeleton, { backgroundColor: aurora.surface2, borderColor: aurora.border }, style]}
    >
      <View style={[styles.skeletonBar, styles.skeletonTitle, { backgroundColor: aurora.surface3 }]} />
      <View style={[styles.skeletonBar, styles.skeletonSubtitle, { backgroundColor: aurora.surface3 }]} />
      <View style={[styles.skeletonBar, styles.skeletonDates, { backgroundColor: aurora.surface3 }]} />
    </Animated.View>
  );
};

/** Hoja para saltar a cualquier semana, bloque o programa del historial. */
export const WorkoutAnalyticsContextPickerModal: React.FC<WorkoutAnalyticsContextPickerModalProps> = ({
  visible,
  scopeKind,
  sections,
  selectedId,
  currentId = null,
  isLoading = false,
  errorMessage,
  onClose,
  onRetry,
  onSelect,
}) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const rose = aurora.tones.rose;
  const hasItems = sections.some((section) => section.data.length > 0);

  return (
    <AuroraSheet visible={visible} onClose={onClose} topInset={118} accessibilityLabel={SCOPE_TITLES[scopeKind]}>
      <AuroraSheetHeader
        title={SCOPE_TITLES[scopeKind]}
        subtitle="Salta a cualquier semana, bloque o programa de tu historial."
        onClose={onClose}
      />

      {errorMessage ? (
        <View accessibilityRole="alert" style={[styles.error, { backgroundColor: rose.soft, borderColor: rose.line }]}>
          <Ionicons name="alert-circle-outline" size={18} color={rose.ink} />
          <Text style={[styles.errorText, auroraFont('bold'), { color: rose.ink }]}>{errorMessage}</Text>
          {onRetry ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={({ pressed }) => [
                styles.retry,
                { backgroundColor: rose.ink, transform: [{ scale: pressed ? 0.96 : 1 }] },
              ]}
            >
              <Text style={[styles.retryText, auroraFont('extrabold'), { color: aurora.surface }]}>Reintentar</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <SectionList
        sections={hasItems ? sections : []}
        keyExtractor={(item) => item.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          isLoading ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Cargando historial">
              <Text style={[styles.loadingText, auroraFont('bold'), { color: aurora.faint }]}>
                Cargando historial...
              </Text>
              {[0, 1, 2, 3].map((index) => (
                <SkeletonRow key={index} index={index} />
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <IconBadge icon="time-outline" tone="blue" size={56} />
              <Text style={[styles.emptyTitle, auroraFont('extrabold'), { color: aurora.text }]}>
                No hay contextos históricos disponibles.
              </Text>
              {errorMessage ? null : (
                <Text style={[styles.emptyHint, auroraFont('medium'), { color: aurora.muted }]}>
                  Aparecerán aquí cuando termines tu primer microciclo.
                </Text>
              )}
            </View>
          )
        }
        renderSectionHeader={({ section }) => (
          <AuroraSectionLabel style={styles.sectionLabel}>{section.title}</AuroraSectionLabel>
        )}
        renderItem={({ item }) => {
          const isSelected = item.id === selectedId;
          const isCurrent = item.id === currentId;
          const dates = formatLocalShortDateRange(item.startDate, item.endDate) || 'Sin fechas';

          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={`${item.title}${isCurrent ? ', en curso' : ''}. ${item.subtitle}. ${dates}`}
              onPress={() => onSelect(item)}
              style={({ pressed }) => [
                styles.item,
                isSelected
                  ? { backgroundColor: blue.soft, borderColor: blue.line }
                  : { backgroundColor: aurora.surface2, borderColor: aurora.border },
                { transform: [{ scale: pressed ? 0.985 : 1 }] },
              ]}
            >
              <View style={styles.itemCopy}>
                <View style={styles.itemTitleRow}>
                  <Text numberOfLines={1} style={[styles.itemTitle, auroraFont('extrabold'), { color: aurora.text }]}>
                    {item.title}
                  </Text>
                  {isCurrent ? (
                    <View style={[styles.currentTag, { backgroundColor: blue.soft }]}>
                      <Text style={[styles.currentTagText, auroraFont('extrabold'), { color: blue.ink }]}>En curso</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={[styles.itemSubtitle, auroraFont('medium'), { color: aurora.muted }]}>
                  {item.subtitle}
                </Text>
                <Text style={[styles.itemDates, auroraFont('bold'), { color: aurora.faint }]}>{dates}</Text>
              </View>

              {isSelected ? (
                <LinearGradient colors={blue.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.mark}>
                  <Ionicons name="checkmark" size={16} color={aurora.onTone} />
                </LinearGradient>
              ) : (
                <View style={styles.mark}>
                  <Ionicons name="chevron-forward" size={16} color={aurora.faint} />
                </View>
              )}
            </Pressable>
          );
        }}
      />
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    marginHorizontal: 18,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  retry: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  retryText: {
    fontSize: 13,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingTop: 6,
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  sectionLabel: {
    marginTop: 18,
    marginBottom: 8,
    marginHorizontal: 2,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  itemCopy: {
    flex: 1,
    minWidth: 0,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemTitle: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
  },
  currentTag: {
    height: 20,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  currentTagText: {
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  itemSubtitle: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17,
  },
  itemDates: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  mark: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 14,
    marginBottom: 4,
    fontSize: 12.5,
  },
  skeleton: {
    marginTop: 6,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  skeletonBar: {
    borderRadius: 6,
  },
  skeletonTitle: {
    width: '46%',
    height: 13,
  },
  skeletonSubtitle: {
    width: '70%',
    height: 11,
    marginTop: 9,
  },
  skeletonDates: {
    width: '32%',
    height: 11,
    marginTop: 7,
  },
  empty: {
    alignItems: 'center',
    marginTop: 40,
  },
  emptyTitle: {
    marginTop: 14,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyHint: {
    maxWidth: 270,
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});

export default WorkoutAnalyticsContextPickerModal;

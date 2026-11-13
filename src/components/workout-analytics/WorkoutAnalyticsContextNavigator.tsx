import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import { formatLocalShortDateRange } from '../../utils/date';
import { AuroraGlass, AuroraIconButton } from '../aurora';

interface WorkoutAnalyticsContextNavigatorProps {
  scopeLabel: string;
  title: string;
  subtitle: string;
  startDate?: string | null;
  endDate?: string | null;
  isCurrent: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onResetToCurrent: () => void;
  onOpenPicker: () => void;
}

/**
 * Recorre el plan por semanas, bloques o programas: flechas para el vecino, el nombre para abrir
 * la lista completa y «Actual» para volver a lo que está en curso.
 */
export const WorkoutAnalyticsContextNavigator: React.FC<WorkoutAnalyticsContextNavigatorProps> = ({
  scopeLabel,
  title,
  subtitle,
  startDate,
  endDate,
  isCurrent,
  isLoading = false,
  errorMessage,
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext,
  onResetToCurrent,
  onOpenPicker,
}) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const blue = aurora.tones.blue;
  const dates = formatLocalShortDateRange(startDate, endDate) || 'Sin fechas';
  const helper = errorMessage
    ? errorMessage
    : isLoading
      ? 'Cargando histórico...'
      : 'Navega entre tus semanas, bloques y programas anteriores.';

  return (
    <AuroraGlass radius={24} padding={14}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={[styles.eyebrow, auroraFont('extrabold'), { color: blue.ink }]}>{scopeLabel}</Text>
          <Text
            style={[
              styles.helper,
              auroraFont('medium'),
              { color: errorMessage ? aurora.tones.amber.ink : aurora.faint },
            ]}
          >
            {helper}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isCurrent ? `${scopeLabel} actual` : `Volver al ${scopeLabel.toLowerCase()} actual`}
          accessibilityState={{ disabled: isCurrent, selected: isCurrent }}
          disabled={isCurrent}
          hitSlop={6}
          onPress={onResetToCurrent}
          style={({ pressed }) => [
            styles.current,
            isCurrent ? null : { backgroundColor: aurora.surface, borderWidth: 1, borderColor: blue.line },
            { transform: [{ scale: pressed ? 0.96 : 1 }] },
          ]}
        >
          {isCurrent ? (
            <LinearGradient
              colors={blue.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[StyleSheet.absoluteFill, styles.currentFill]}
            />
          ) : null}
          <Text style={[styles.currentText, auroraFont('extrabold'), { color: isCurrent ? aurora.onTone : blue.ink }]}>
            Actual
          </Text>
        </Pressable>
      </View>

      <View style={styles.row}>
        <AuroraIconButton
          variant="tone"
          icon="chevron-back"
          iconSize={18}
          stretch
          accessibilityLabel={`${scopeLabel} anterior`}
          disabled={!canGoPrevious}
          onPress={onPrevious}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${scopeLabel}: ${title}, ${dates}. Elegir otro`}
          onPress={onOpenPicker}
          style={({ pressed }) => [
            styles.selection,
            {
              backgroundColor: aurora.surface,
              borderColor: aurora.borderStrong,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
          ]}
        >
          {/* The key remounts the copy, so each context slides in from the side it came from. */}
          <Animated.View
            key={`${title}-${dates}`}
            entering={reduceMotion ? undefined : FadeInRight.duration(260)}
            style={styles.selectionCopy}
          >
            <Text numberOfLines={1} style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}>
              {title}
            </Text>
            <Text numberOfLines={1} style={[styles.subtitle, auroraFont('medium'), { color: aurora.muted }]}>
              {subtitle}
            </Text>
            <Text style={[styles.dates, auroraFont('bold'), { color: aurora.faint }]}>{dates}</Text>
          </Animated.View>
          <Ionicons name="chevron-down" size={18} color={aurora.faint} />
        </Pressable>

        <AuroraIconButton
          variant="tone"
          icon="chevron-forward"
          iconSize={18}
          stretch
          accessibilityLabel={`${scopeLabel} siguiente`}
          disabled={!canGoNext}
          onPress={onNext}
        />
      </View>
    </AuroraGlass>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  helper: {
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 17,
  },
  current: {
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  currentFill: {
    borderRadius: 999,
  },
  currentText: {
    fontSize: 12.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    marginTop: 12,
  },
  selection: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  selectionCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
  },
  subtitle: {
    marginTop: 1,
    fontSize: 12.5,
    lineHeight: 17,
  },
  dates: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
});

export default WorkoutAnalyticsContextNavigator;

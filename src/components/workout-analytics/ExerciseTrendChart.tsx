import React, { useEffect, useId, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { auroraFont, getRepRangeColor, useAurora } from '../../theme/aurora';
import type { DisplayHints, ExerciseDetailMetric, ExerciseTrendPoint, RepRangeBucket } from '../../types';
import { formatMetric, getMetricLabel, getMetricValue } from '../../utils/analyticsProfiles';
import { buildMonotonePath, getLineChartDomain } from '../../utils/chartScale';
import { formatLocalShortDate } from '../../utils/date';
import { clamp } from '../../utils/math';
import { formatRepRangeLabel } from '../../utils/workoutAnalytics';
import { toSvgId } from '../aurora/AuroraBackdrop';
import { GrowingStack } from './GrowingStack';

interface ExerciseTrendChartProps {
  series: ExerciseTrendPoint[];
  repRanges: RepRangeBucket[];
  /** Width the chart may take, axis values included. */
  width: number;
  metric?: ExerciseDetailMetric;
  displayHints?: DisplayHints | null;
}

// Room above the plot for the label of the latest record.
const TIP_ROOM = 34;
const PLOT_HEIGHT = 120;
const PLOT_TOP = TIP_ROOM + 12;
const PLOT_BOTTOM = PLOT_TOP + PLOT_HEIGHT;
const BAR_ROOM = 58;
const BAR_MAX = 44;
const SIDE = 12;
// Past this many sessions only the latest and the best keep their dot.
const DOT_LIMIT = 16;

const EMPTY_TEXT: Partial<Record<ExerciseDetailMetric, string>> = {
  best_weight: 'No hay registros de carga en este rango.',
  volume: 'No hay volumen registrado en este rango.',
  best_reps: 'No hay repeticiones registradas en este rango.',
  effort: 'No hay datos de esfuerzo registrados en este rango.',
  e1rm: 'No hay datos suficientes para estimar 1RM.',
  top_set_weight: 'No hay top sets registrados.',
  total_reps: 'No hay repeticiones registradas.',
  duration: 'No hay sesiones de cardio registradas en este rango.',
  calories: 'No hay calorías registradas en este rango.',
  distance: 'No hay distancia registrada en este rango.',
  best_hold_seconds: 'No hay series sostenidas registradas en este rango.',
  total_hold_seconds: 'No hay series sostenidas registradas en este rango.',
};

/** The line draws itself from left to right the first time it shows these numbers. */
const Reveal = ({ width, height, children }: { width: number; height: number; children: React.ReactNode }) => {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    progress.value = reduceMotion ? 1 : withTiming(1, { duration: 1100, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  }, [progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({ width: progress.value * width }));

  return (
    <Animated.View pointerEvents="none" style={[styles.reveal, { height }, style]}>
      <View style={{ width, height }}>{children}</View>
    </Animated.View>
  );
};

/**
 * Tendencia de una métrica del ejercicio: la línea sigue cada sesión, el último registro lleva su
 * etiqueta y el mejor queda marcado. Con la mejor carga, debajo va el volumen de cada sesión
 * repartido por rango de repeticiones.
 */
export const ExerciseTrendChart: React.FC<ExerciseTrendChartProps> = ({
  series,
  repRanges,
  width,
  metric = 'best_weight',
  displayHints,
}) => {
  const aurora = useAurora();
  const gradientId = toSvgId(useId());
  const [tipWidth, setTipWidth] = useState(0);
  const blue = aurora.tones.blue;
  // Sessions without a value for this metric (a plank logged in reps, before holds could be
  // timed) stay off the line instead of being drawn as zero.
  const points = series
    .map((point) => ({ point, value: getMetricValue(point, metric) }))
    .filter((entry): entry is { point: ExerciseTrendPoint; value: number } => entry.value != null);

  if (!points.length) {
    return (
      <View style={[styles.empty, { backgroundColor: aurora.surface2 }]}>
        <Text style={[styles.emptyText, auroraFont('medium'), { color: aurora.faint }]}>
          {EMPTY_TEXT[metric] ?? 'No hay registros en este rango.'}
        </Text>
      </View>
    );
  }

  const values = points.map((entry) => entry.value);
  const domain = getLineChartDomain(values);
  const topLabel = formatMetric(metric, Math.round(domain.max * 10) / 10).replace(' reps', '');
  const bottomLabel = formatMetric(metric, Math.round(domain.min * 10) / 10).replace(' reps', '');
  const gutter = clamp(Math.max(topLabel.length, bottomLabel.length) * 6 + 8, 34, 72);
  const plotWidth = Math.max(width - gutter, 120);
  const count = points.length;
  const coords = points.map((entry, index) => ({
    x: count === 1 ? plotWidth / 2 : SIDE + (index / (count - 1)) * (plotWidth - SIDE * 2),
    y: PLOT_BOTTOM - ((entry.value - domain.min) / (domain.max - domain.min || 1)) * PLOT_HEIGHT,
  }));
  const line = buildMonotonePath(coords);
  const first = coords[0];
  const last = coords[count - 1];
  const lastPoint = points[count - 1];
  // For effort a lower number is the harder session, so that is the one worth marking.
  const bestIndex = values.indexOf(metric === 'effort' ? Math.min(...values) : Math.max(...values));

  const showBars =
    metric === 'best_weight' && (displayHints ? displayHints.show_volume_bars : true);
  const stacks = showBars
    ? points.map(({ point }) => {
        const bucketed = repRanges
          .map((bucket, index) => ({
            id: bucket.id,
            color: getRepRangeColor(aurora, index),
            value: Math.max(0, point.rep_bucket_totals?.[bucket.id] ?? 0),
          }))
          .filter((segment) => segment.value > 0);
        // Volume the backend did not split by range keeps a neutral bar.
        const segments = bucketed.length
          ? bucketed
          : point.volume_kg > 0
            ? [{ id: 'all', color: aurora.borderStrong, value: point.volume_kg }]
            : [];
        return { segments, total: segments.reduce((sum, segment) => sum + segment.value, 0) };
      })
    : [];
  const maxVolume = Math.max(1, ...stacks.map((stack) => stack.total));
  const barWidth = clamp(((plotWidth - SIDE * 2) / count) * 0.55, 3, 14);
  const usedRanges = repRanges
    .map((bucket, index) => ({ bucket, color: getRepRangeColor(aurora, index) }))
    .filter(({ bucket }) => stacks.some((stack) => stack.segments.some((segment) => segment.id === bucket.id)));
  const height = PLOT_BOTTOM + (showBars ? BAR_ROOM : 14);
  const barBase = PLOT_BOTTOM + BAR_ROOM;
  const tip = `${formatMetric(metric, lastPoint.value)} · ${formatLocalShortDate(lastPoint.point.performed_on_date)}`;
  const tipLeft = clamp(last.x - tipWidth / 2, 0, Math.max(plotWidth - tipWidth, 0));
  const metricLabel = getMetricLabel(metric);

  return (
    <View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${metricLabel}: de ${formatMetric(metric, values[0])} a ${formatMetric(metric, lastPoint.value)} entre el ${formatLocalShortDate(points[0].point.performed_on_date)} y el ${formatLocalShortDate(lastPoint.point.performed_on_date)}`}
        style={{ width, height }}
      >
        <Svg width={plotWidth} height={height} style={StyleSheet.absoluteFill}>
          <Line
            x1={0}
            x2={plotWidth}
            y1={PLOT_TOP}
            y2={PLOT_TOP}
            stroke={aurora.borderStrong}
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          <Line x1={0} x2={plotWidth} y1={PLOT_BOTTOM} y2={PLOT_BOTTOM} stroke={aurora.borderStrong} strokeWidth={1} />
        </Svg>

        <Text style={[styles.axisValue, auroraFont('bold'), { top: PLOT_TOP - 8, width: gutter - 6, color: aurora.faint }]}>
          {topLabel}
        </Text>
        <Text
          style={[styles.axisValue, auroraFont('bold'), { top: PLOT_BOTTOM - 8, width: gutter - 6, color: aurora.faint }]}
        >
          {bottomLabel}
        </Text>

        {/* The key restarts the drawing when the metric or the period changes. */}
        <Reveal key={`${metric}-${count}-${values[0]}-${lastPoint.value}`} width={plotWidth} height={height}>
          <Svg width={plotWidth} height={height}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={blue.tone} stopOpacity={0.28} />
                <Stop offset="1" stopColor={blue.tone} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {count > 1 ? (
              <Path
                d={`${line} L ${last.x} ${PLOT_BOTTOM} L ${first.x} ${PLOT_BOTTOM} Z`}
                fill={`url(#${gradientId})`}
              />
            ) : null}
            <Path
              d={line}
              fill="none"
              stroke={blue.tone}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Reveal>

        {stacks.map((stack, index) => {
          const stackHeight = Math.round((stack.total / maxVolume) * BAR_MAX);
          if (stackHeight <= 0) {
            return null;
          }
          return (
            <GrowingStack
              key={`${points[index].point.performed_on_date}-${Math.round(stack.total)}`}
              delay={120 + index * 30}
              style={[
                styles.stack,
                { left: coords[index].x - barWidth / 2, top: barBase - stackHeight, width: barWidth, height: stackHeight },
              ]}
            >
              {/* The first range sits on the baseline, so the stack is laid from the last one down. */}
              {[...stack.segments].reverse().map((segment) => (
                <View key={segment.id} style={{ flex: segment.value, minHeight: 2, backgroundColor: segment.color }} />
              ))}
            </GrowingStack>
          );
        })}

        <Svg width={plotWidth} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          {coords.map((coord, index) => {
            const isLast = index === count - 1;
            const isBest = index === bestIndex && !isLast;
            const key = points[index].point.performed_on_date;

            if (isLast) {
              return (
                <React.Fragment key={key}>
                  <Circle cx={coord.x} cy={coord.y} r={12} fill={blue.tone} fillOpacity={0.22} />
                  <Circle cx={coord.x} cy={coord.y} r={9} fill={aurora.surface} />
                  <Circle cx={coord.x} cy={coord.y} r={7} fill={blue.tone} />
                </React.Fragment>
              );
            }
            if (isBest) {
              return (
                <React.Fragment key={key}>
                  <Circle cx={coord.x} cy={coord.y} r={8.5} fill={blue.tone} fillOpacity={0.12} />
                  <Circle cx={coord.x} cy={coord.y} r={4} fill={aurora.surface} stroke={blue.tone2} strokeWidth={3} />
                </React.Fragment>
              );
            }
            if (count > DOT_LIMIT) {
              return null;
            }
            return (
              <Circle key={key} cx={coord.x} cy={coord.y} r={2.5} fill={aurora.surface} stroke={blue.tone} strokeWidth={2} />
            );
          })}
        </Svg>

        <View
          onLayout={(event) => setTipWidth(event.nativeEvent.layout.width)}
          style={[
            styles.tip,
            {
              left: tipLeft,
              top: Math.max(last.y - 44, 0),
              backgroundColor: aurora.text,
              opacity: tipWidth > 0 ? 1 : 0,
            },
          ]}
        >
          <Text style={[styles.tipText, auroraFont('extrabold'), { color: aurora.surface }]}>{tip}</Text>
        </View>
      </View>

      <View style={[styles.dates, { paddingRight: gutter }]}>
        <Text style={[styles.date, auroraFont('bold'), { color: aurora.faint }]}>
          {formatLocalShortDate(points[0].point.performed_on_date)}
        </Text>
        {count > 1 ? (
          <Text style={[styles.date, auroraFont('bold'), { color: aurora.faint }]}>
            {formatLocalShortDate(lastPoint.point.performed_on_date)}
          </Text>
        ) : null}
      </View>

      {usedRanges.length ? (
        <View style={styles.legend}>
          <Text style={[styles.legendTitle, auroraFont('semibold'), { color: aurora.faint }]}>Volumen por rango:</Text>
          {usedRanges.map(({ bucket, color }) => (
            <View
              key={bucket.id}
              style={[styles.legendChip, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
            >
              <View style={[styles.legendDot, { backgroundColor: color }]} />
              <Text style={[styles.legendLabel, auroraFont('bold'), { color: aurora.muted }]}>
                {formatRepRangeLabel(bucket.label)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  reveal: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
  },
  axisValue: {
    position: 'absolute',
    right: 0,
    fontSize: 10.5,
    lineHeight: 15,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  stack: {
    position: 'absolute',
    gap: 2,
    borderRadius: 3,
    overflow: 'hidden',
  },
  tip: {
    position: 'absolute',
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 10,
    boxShadow: '0px 10px 20px -10px rgba(15, 23, 42, 0.6)',
  },
  tipText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  dates: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  date: {
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
  },
  legendTitle: {
    fontSize: 11.5,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 24,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendLabel: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: 20,
    paddingHorizontal: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
});

export default ExerciseTrendChart;

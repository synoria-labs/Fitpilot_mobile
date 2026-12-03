import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Skeleton } from '../../../src/components/common';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraDateTile,
  AuroraDetailHeader,
  AuroraGlass,
  AuroraPill,
  AuroraSectionLabel,
  AuroraSegmented,
  AuroraTopScrim,
  IconBadge,
  type AuroraSegmentOption,
} from '../../../src/components/aurora';
import { withAlpha } from '../../../src/components/aurora/AuroraBackdrop';
import { TechniqueHero } from '../../../src/components/workout/TechniqueHero';
import { TechniqueViewer, useTechniqueViewer } from '../../../src/components/workout/TechniqueViewer';
import { ExerciseTrendChart } from '../../../src/components/workout-analytics/ExerciseTrendChart';
import { RepRangeFilterNotice } from '../../../src/components/workout-analytics/RepRangeFilterNotice';
import { WorkoutAnalyticsPillSelector } from '../../../src/components/workout-analytics/WorkoutAnalyticsPillSelector';
import {
  DEFAULT_WORKOUT_ANALYTICS_RANGE,
  WORKOUT_ANALYTICS_RANGE_OPTIONS,
} from '../../../src/constants/workoutAnalytics';
import { getWorkoutAnalyticsExerciseDetail } from '../../../src/services/workoutAnalytics';
import { AURORA_FITS_TEXT, auroraFont, auroraType, getRepRangeColor, useAurora } from '../../../src/theme/aurora';
import type {
  ApiError,
  ExerciseDetailMetric,
  ExerciseTrendDetail,
  ExerciseTrendPoint,
  WorkoutAnalyticsRange,
  WorkoutAnalyticsScopeKind,
} from '../../../src/types';
import { formatLocalDate, formatLocalShortDate } from '../../../src/utils/date';
import { formatCount } from '../../../src/utils/formatters';
import { getDashboardContentWidth, getPrimaryScreenHorizontalPadding } from '../../../src/utils/layout';
import {
  formatCalories,
  formatDistance,
  formatRepRangeLabel,
  formatVolume,
  formatWeightKg,
  normalizeWorkoutAnalyticsRange,
} from '../../../src/utils/workoutAnalytics';
import {
  formatMetric,
  formatMetricContext,
  formatMetricValue,
  getAvailableMetrics,
  getDefaultMetric,
  getMetricChartSubtitle,
  getMetricLabel,
  getMetricValue,
  getPersonalBestPoint,
  getPointMetricContext,
  getPrimaryMetricPersonalBest,
  getProfileConfig,
  getProfileContextCopy,
  type ProfileConfig,
} from '../../../src/utils/analyticsProfiles';

const BACKDROP_HEIGHT = 560;
const RECORDS_PREVIEW = 3;

const RANGE_OPTIONS: readonly AuroraSegmentOption<WorkoutAnalyticsRange>[] = WORKOUT_ANALYTICS_RANGE_OPTIONS.map(
  (option) => ({ key: option.value, label: option.label }),
);

const SCOPE_LABELS: Record<Exclude<WorkoutAnalyticsScopeKind, 'range'>, string> = {
  microcycle: 'Microciclo',
  mesocycle: 'Bloque',
  program: 'Programa',
};

// Metrics whose value is a load, so the reps of that set read as «42.5 kg × 8».
const WEIGHT_METRICS = new Set<ExerciseDetailMetric>(['best_weight', 'top_set_weight']);

type SummaryStat = {
  label: string;
  value: string;
};

type RecordStat = {
  key: string;
  label: string;
  value: string;
  context?: string | null;
};

type RangeLook = {
  label: string;
  color: string;
};

const isPresent = <T,>(value: T | null): value is T => value !== null;

/** Splits «42.5 kg» into the figure and what follows it, so the figure can be set larger. */
const splitFigure = (text: string) => {
  const cut = text.indexOf(' ');
  return cut < 0 ? { figure: text, rest: '' } : { figure: text.slice(0, cut), rest: text.slice(cut) };
};

const formatEffort = (point: ExerciseTrendPoint) => {
  const figure = formatMetricValue(point.avg_effort, '');
  const type = point.planned_effort_type;
  return type === 'RIR' || type === 'RPE' ? `${type} ${figure}` : figure;
};

/** Lo que una sesión dejó registrado del ejercicio, empezando por la métrica principal de su perfil. */
const buildRecordStats = (point: ExerciseTrendPoint, profile: ProfileConfig): RecordStat[] => {
  const primary = profile.primaryMetric;
  const primaryContext = getPointMetricContext(point, primary);
  const primaryStat: RecordStat = {
    key: 'primary',
    label: getMetricLabel(primary),
    value: `${formatMetric(primary, getMetricValue(point, primary))}${
      WEIGHT_METRICS.has(primary) && primaryContext?.reps_exact ? ` × ${primaryContext.reps_exact}` : ''
    }`,
    context: WEIGHT_METRICS.has(primary)
      ? null
      : formatMetricContext(primary, primaryContext, { variant: 'record_detail' }),
  };

  if (profile.id === 'cardio_progression') {
    return [
      primaryStat,
      point.calories_burned != null && point.calories_burned > 0 && primary !== 'calories'
        ? { key: 'calories', label: 'Calorías', value: formatCalories(point.calories_burned) }
        : null,
      point.distance_meters != null && point.distance_meters > 0 && primary !== 'distance'
        ? { key: 'distance', label: 'Distancia', value: formatDistance(point.distance_meters) }
        : null,
      point.avg_effort != null ? { key: 'effort', label: 'Esfuerzo', value: formatEffort(point) } : null,
    ].filter(isPresent);
  }

  return [
    primaryStat,
    point.total_hold_seconds != null && point.total_hold_seconds > 0 && primary !== 'total_hold_seconds'
      ? { key: 'total_hold_seconds', label: 'Tiempo total', value: formatMetric('total_hold_seconds', point.total_hold_seconds) }
      : null,
    profile.id === 'isometric_hold' && point.best_weight_kg != null && point.best_weight_kg > 0
      ? { key: 'hold_weight', label: 'Lastre', value: formatWeightKg(point.best_weight_kg) }
      : null,
    point.volume_kg > 0 && primary !== 'volume'
      ? { key: 'volume', label: 'Volumen', value: formatVolume(point.volume_kg) }
      : null,
    point.best_reps != null && point.best_reps > 0 && primary !== 'best_reps'
      ? {
          key: 'best_reps',
          label: 'Mejor reps',
          value: formatMetric('best_reps', point.best_reps),
          context: formatMetricContext('best_reps', getPointMetricContext(point, 'best_reps'), {
            variant: 'record_detail',
          }),
        }
      : null,
    point.total_reps != null && point.total_reps > 0 && primary !== 'total_reps'
      ? { key: 'total_reps', label: 'Total reps', value: formatMetric('total_reps', point.total_reps) }
      : null,
    point.e1rm_kg != null && point.e1rm_kg > 0 && primary !== 'e1rm'
      ? { key: 'e1rm', label: '1RM est.', value: formatWeightKg(point.e1rm_kg) }
      : null,
    point.relative_intensity_pct != null
      ? { key: 'relative_intensity', label: 'Intensidad rel.', value: `${formatMetricValue(point.relative_intensity_pct, '')}%` }
      : null,
    point.avg_effort != null ? { key: 'effort', label: 'Esfuerzo', value: formatEffort(point) } : null,
    point.adherence_ratio != null
      ? { key: 'adherence', label: 'Adherencia', value: `${point.adherence_ratio.toFixed(2)}x` }
      : null,
    point.top_set_backoff_delta_kg != null
      ? { key: 'top_vs_backoff', label: 'Top vs backoff', value: formatWeightKg(point.top_set_backoff_delta_kg) }
      : null,
    point.backoff_volume_kg != null && point.backoff_volume_kg > 0
      ? { key: 'backoff_volume', label: 'Vol. backoff', value: formatVolume(point.backoff_volume_kg) }
      : null,
  ].filter(isPresent);
};

const RecordCard = ({
  point,
  profile,
  ranges,
  showRanges,
}: {
  point: ExerciseTrendPoint;
  profile: ProfileConfig;
  ranges: Map<string, RangeLook>;
  showRanges: boolean;
}) => {
  const aurora = useAurora();
  const stats = buildRecordStats(point, profile);
  // Las series de la sesión por rango, de mayor a menor volumen.
  const sessionRanges = showRanges
    ? Object.entries(point.rep_bucket_totals ?? {})
        .filter(([, volume]) => volume > 0)
        .sort((left, right) => right[1] - left[1])
        .map(([id, volume]) => ({ id, volume, look: ranges.get(id) }))
        .filter((entry): entry is { id: string; volume: number; look: RangeLook } => entry.look != null)
    : [];
  const mainRange =
    sessionRanges.length === 1
      ? sessionRanges[0].look
      : sessionRanges.length === 0 && showRanges && point.reps_bucket_id
        ? (ranges.get(point.reps_bucket_id) ?? null)
        : null;
  const title = formatLocalDate(point.performed_on_date, { weekday: 'long', day: 'numeric', month: 'long' });
  const year = point.performed_on_date.slice(0, 4);

  return (
    <AuroraCard padding={14} radius={22}>
      <View style={styles.recordHeader}>
        <AuroraDateTile date={point.performed_on_date} />
        <View style={styles.recordCopy}>
          <Text numberOfLines={1} style={[styles.recordTitle, auroraFont('extrabold'), { color: aurora.text }]}>
            {title.charAt(0).toUpperCase() + title.slice(1)}
          </Text>
          {year !== String(new Date().getFullYear()) ? (
            <Text style={[styles.recordSub, auroraFont('medium'), { color: aurora.faint }]}>{year}</Text>
          ) : null}
        </View>
        {sessionRanges.length > 1 ? (
          <AuroraPill label="Mixta" tone="slate" />
        ) : mainRange ? (
          <View style={[styles.rangePill, { backgroundColor: withAlpha(mainRange.color, aurora.isDark ? 0.2 : 0.12) }]}>
            <View style={[styles.rangeDot, { backgroundColor: mainRange.color }]} />
            <Text style={[styles.rangePillText, auroraFont('extrabold'), { color: aurora.text }]}>
              {mainRange.label}
            </Text>
          </View>
        ) : null}
      </View>

      {sessionRanges.length ? (
        <View style={styles.rangeChips}>
          {sessionRanges.map((entry) => (
            <View
              key={entry.id}
              style={[styles.rangeChip, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
            >
              <View style={[styles.rangeDot, { backgroundColor: entry.look.color }]} />
              <Text style={[styles.rangeChipText, auroraFont('bold'), { color: aurora.muted }]}>
                {entry.look.label} · {formatVolume(entry.volume)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.recordStats}>
        {stats.map((stat) => (
          <View key={stat.key} style={[styles.recordStat, { backgroundColor: aurora.surface2 }]}>
            <Text numberOfLines={1} style={[styles.recordStatLabel, auroraFont('bold'), { color: aurora.faint }]}>
              {stat.label}
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit={AURORA_FITS_TEXT}
              minimumFontScale={0.8}
              style={[styles.recordStatValue, auroraFont('extrabold'), { color: aurora.text }]}
            >
              {stat.value}
            </Text>
            {stat.context ? (
              <Text numberOfLines={1} style={[styles.recordStatContext, auroraFont('medium'), { color: aurora.faint }]}>
                {stat.context}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </AuroraCard>
  );
};

export default function ExerciseTrendDetailScreen() {
  const {
    exerciseId,
    range: rangeParam,
    scopeKind: scopeKindParam,
    repBucketId,
    macrocycleId,
    mesocycleId,
    microcycleId,
  } = useLocalSearchParams<{
    exerciseId: string;
    range?: string;
    scopeKind?: string;
    repBucketId?: string;
    macrocycleId?: string;
    mesocycleId?: string;
    microcycleId?: string;
  }>();
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const contentWidth = getDashboardContentWidth(width);
  const cardWidth = Math.min(width, contentWidth) - horizontalPadding * 2;
  const [range, setRange] = useState<WorkoutAnalyticsRange>(
    normalizeWorkoutAnalyticsRange(rangeParam, DEFAULT_WORKOUT_ANALYTICS_RANGE),
  );
  const scopeKind: WorkoutAnalyticsScopeKind =
    scopeKindParam === 'microcycle' ||
    scopeKindParam === 'mesocycle' ||
    scopeKindParam === 'program'
      ? scopeKindParam
      : 'range';
  const [selectedMetric, setSelectedMetric] = useState<ExerciseDetailMetric>('best_weight');
  const [detail, setDetail] = useState<ExerciseTrendDetail | null>(null);
  const [effectiveRepBucketId, setEffectiveRepBucketId] = useState<string | null>(repBucketId ?? null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAllRecords, setShowAllRecords] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const technique = useTechniqueViewer(detail?.exercise_media);

  useEffect(() => {
    setRange(normalizeWorkoutAnalyticsRange(rangeParam, DEFAULT_WORKOUT_ANALYTICS_RANGE));
  }, [rangeParam]);

  useEffect(() => {
    setEffectiveRepBucketId(repBucketId ?? null);
  }, [repBucketId]);

  const loadDetail = useCallback(
    async (options?: { refresh?: boolean }) => {
      if (!exerciseId) {
        return;
      }

      const isRefresh = options?.refresh ?? false;
      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const response = await getWorkoutAnalyticsExerciseDetail(exerciseId, range, undefined, {
          scopeKind,
          repBucketId: scopeKind === 'range' ? effectiveRepBucketId : null,
          macrocycleId: macrocycleId ?? null,
          mesocycleId: mesocycleId ?? null,
          microcycleId: microcycleId ?? null,
        });
        setDetail(response);
        setError(null);
        // La métrica elegida se conserva al cambiar de periodo mientras el ejercicio la tenga.
        setSelectedMetric((current) =>
          getAvailableMetrics(response).some((option) => option.key === current && option.available)
            ? current
            : getDefaultMetric(response),
        );
      } catch (loadError) {
        const apiError = loadError as ApiError;
        if (apiError.status === 422 && effectiveRepBucketId) {
          setEffectiveRepBucketId(null);
          setError(null);
          return;
        }
        setError(apiError.message || 'No fue posible cargar este ejercicio.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [effectiveRepBucketId, exerciseId, macrocycleId, mesocycleId, microcycleId, range, scopeKind],
  );

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrolled = event.nativeEvent.contentOffset.y > 4;
    setIsScrolled((current) => (current === scrolled ? current : scrolled));
  }, []);

  // Cada rango con su etiqueta y el color que le toca por su posición.
  const ranges = useMemo(
    () =>
      new Map<string, RangeLook>(
        (detail?.preferences.rep_ranges ?? []).map((bucket, index) => [
          bucket.id,
          { label: formatRepRangeLabel(bucket.label), color: getRepRangeColor(aurora, index) },
        ]),
      ),
    [aurora, detail?.preferences.rep_ranges],
  );
  const profile = getProfileConfig(detail?.analytics_profile);
  const supportsRepRanges = detail?.display_hints?.show_rep_range_buckets ?? profile.showRepRangeBuckets;
  const activeRange = supportsRepRanges && effectiveRepBucketId ? (ranges.get(effectiveRepBucketId) ?? null) : null;
  const hasEffortData = useMemo(
    () => (detail?.series ?? []).some((point) => point.avg_effort != null),
    [detail?.series],
  );
  const metricOptions = useMemo(
    () => getAvailableMetrics(detail).map((option) => ({ value: option.key, label: option.label })),
    [detail],
  );
  const personalBest = useMemo(() => getPrimaryMetricPersonalBest(detail), [detail]);
  const personalBestPoint = useMemo(() => getPersonalBestPoint(detail), [detail]);

  const summaryStats = useMemo<SummaryStat[]>(() => {
    if (!detail) {
      return [];
    }

    const sessions: SummaryStat = { label: 'Sesiones', value: `${detail.summary.total_sessions}` };
    const lastLogged: SummaryStat = {
      label: 'Última',
      value: detail.summary.last_logged_at ? formatLocalShortDate(detail.summary.last_logged_at) : '--',
    };

    if (profile.id === 'cardio_progression') {
      return [
        sessions,
        detail.summary.total_duration_minutes != null && detail.summary.total_duration_minutes > 0
          ? { label: 'Duración total', value: formatMetricValue(detail.summary.total_duration_minutes, 'min') }
          : null,
        detail.summary.total_calories_burned != null && detail.summary.total_calories_burned > 0
          ? { label: 'Calorías', value: formatCalories(detail.summary.total_calories_burned) }
          : null,
        detail.summary.total_distance_meters != null && detail.summary.total_distance_meters > 0
          ? { label: 'Distancia', value: formatDistance(detail.summary.total_distance_meters) }
          : null,
        lastLogged,
      ].filter(isPresent);
    }

    return [
      sessions,
      {
        label: 'Primera',
        value: detail.summary.first_logged_at ? formatLocalShortDate(detail.summary.first_logged_at) : '--',
      },
      lastLogged,
    ];
  }, [detail, profile.id]);

  const metricLabel = getMetricLabel(selectedMetric);
  const metricLower = metricLabel.toLowerCase();
  const scopeLabel = scopeKind === 'range' ? null : SCOPE_LABELS[scopeKind];
  const subtitle = scopeLabel
    ? `Evolución de ${metricLower} dentro del ${scopeLabel.toLowerCase()} seleccionado`
    : activeRange
      ? `Evolución de ${metricLower} en ${activeRange.label} reps a lo largo del tiempo`
      : `Evolución de ${metricLower} a lo largo del tiempo`;

  const usesYouTube = technique.media.useYouTubeModal;
  const hasYouTubeVideo = usesYouTube && !!technique.media.videoUrl;
  const techniqueAction = usesYouTube
    ? hasYouTubeVideo
      ? 'Abrir en YouTube'
      : 'Buscar en YouTube'
    : 'Reproducir técnica';
  const techniqueCaption = usesYouTube ? (hasYouTubeVideo ? 'Video en YouTube' : 'Búsqueda en YouTube') : 'Video del catálogo';

  // El récord del periodo: la cifra, las reps de esa serie y desde cuándo se sostiene.
  const bestText = splitFigure(formatMetricValue(personalBest.value, personalBest.unit));
  const bestContext = personalBest.context ?? getPointMetricContext(personalBestPoint, profile.primaryMetric);
  const bestReps = WEIGHT_METRICS.has(profile.primaryMetric) ? bestContext?.reps_exact : null;
  const bestPointValue = personalBestPoint ? getMetricValue(personalBestPoint, profile.primaryMetric) : null;
  const bestSince =
    personalBestPoint && bestPointValue != null && personalBest.value != null &&
    Math.abs(bestPointValue - personalBest.value) < 0.01
      ? `Desde el ${formatLocalShortDate(personalBestPoint.performed_on_date)}`
      : null;
  // Con todo el historial a la vista y sin filtros, el récord del periodo es el de siempre.
  const isAllTimeBest = scopeKind === 'range' && range === 'all' && !effectiveRepBucketId;
  const bestNote = [bestSince, bestSince && isAllTimeBest ? 'tu récord histórico' : null].filter(Boolean).join(' · ');

  const records = useMemo(() => (detail?.series ?? []).slice().reverse(), [detail?.series]);
  const visibleRecords = showAllRecords ? records : records.slice(0, RECORDS_PREVIEW);
  const shell = [styles.shell, { maxWidth: contentWidth, paddingHorizontal: horizontalPadding }];
  // Lo anterior se atenúa mientras llega el periodo o el filtro nuevo.
  const isStale = isLoading && detail != null;

  return (
    <View style={[styles.container, { backgroundColor: aurora.ground }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void loadDetail({ refresh: true })}
            tintColor={aurora.tones.blue.tone}
            progressViewOffset={insets.top}
          />
        }
      >
        <AuroraBackdrop width={width} height={BACKDROP_HEIGHT + insets.top} palette="training" />
        <View style={{ height: insets.top }} />

        <View style={shell}>
          <AuroraDetailHeader
            eyebrow="Ejercicio"
            title={detail?.exercise_name ?? 'Ejercicio'}
            subtitle={subtitle}
            backLabel="Volver a Entreno"
            onBack={() => router.back()}
          />

          {detail ? (
            <Animated.View entering={FadeInDown.duration(380)} style={styles.hero}>
              <TechniqueHero
                testID="exercise-detail-technique-button"
                imageUrl={technique.media.gifUrl ?? technique.media.posterUrl}
                height={196}
                action={{ variant: 'pill', label: techniqueAction }}
                caption={techniqueCaption}
                accessibilityLabel={`${techniqueAction}: ${detail.exercise_name}`}
                onPress={technique.openPreview}
              />
            </Animated.View>
          ) : !error ? (
            <View style={styles.hero}>
              <Skeleton width="100%" height={196} borderRadius={26} />
            </View>
          ) : null}

          {scopeLabel ? (
            <AuroraGlass radius={16} padding={14} style={styles.block}>
              <Text style={[styles.scopeEyebrow, auroraFont('extrabold'), { color: aurora.tones.blue.ink }]}>
                {scopeLabel}
              </Text>
              <Text style={[styles.scopeText, auroraFont('medium'), { color: aurora.muted }]}>
                Muestra la parte del plan que elegiste en Progreso.
              </Text>
            </AuroraGlass>
          ) : (
            <View style={styles.block}>
              <AuroraSegmented
                variant="tone"
                tone="blue"
                options={RANGE_OPTIONS}
                value={range}
                onChange={(next) => {
                  setRange(next);
                  setShowAllRecords(false);
                }}
                accessibilityLabel="Periodo"
              />
            </View>
          )}

          {scopeKind === 'range' && activeRange ? (
            <View style={styles.notice}>
              <RepRangeFilterNotice
                color={activeRange.color}
                emphasis={`Solo ${activeRange.label} reps.`}
                after=" Tendencia y registros de ese rango."
                onClear={() => setEffectiveRepBucketId(null)}
              />
            </View>
          ) : null}

          {error ? (
            <AuroraCard padding={18} radius={22} style={[styles.block, styles.errorCard]}>
              <IconBadge icon="cloud-offline-outline" tone="amber" size={44} />
              <View style={styles.errorCopy}>
                <Text style={[auroraType.headline, { color: aurora.text }]}>No pudimos cargar el ejercicio</Text>
                <Text style={[styles.errorText, auroraFont('medium'), { color: aurora.muted }]}>{error}</Text>
              </View>
              <AuroraButton
                label="Reintentar"
                variant="soft"
                height={44}
                onPress={() => void loadDetail()}
                style={styles.errorButton}
              />
            </AuroraCard>
          ) : null}

          {detail ? (
            <View style={{ opacity: isStale ? 0.5 : 1 }}>
              <View accessibilityLabel="Resumen del ejercicio" style={styles.summary}>
                <AuroraCard padding={16} radius={24} elevated style={styles.bestCard}>
                  <View pointerEvents="none" style={[styles.bestGlow, { backgroundColor: aurora.tones.blue.soft }]} />
                  <IconBadge icon="trophy-outline" tone="blue" variant="solid" size={48} />
                  <View style={styles.bestCopy}>
                    <Text style={[auroraType.label, { color: aurora.faint }]}>{personalBest.label} · PR</Text>
                    <Text style={[styles.bestValue, auroraFont('extrabold'), { color: aurora.text }]}>
                      {bestText.figure}
                      <Text style={[styles.bestUnit, auroraFont('bold'), { color: aurora.faint }]}>
                        {bestText.rest}
                        {bestReps ? ` × ${bestReps}` : ''}
                      </Text>
                    </Text>
                    {bestNote ? (
                      <Text style={[styles.bestNote, auroraFont('medium'), { color: aurora.faint }]}>{bestNote}</Text>
                    ) : null}
                  </View>
                  <View style={styles.bestPill}>
                    <AuroraPill label="PR" tone="blue" />
                  </View>
                </AuroraCard>

                <View style={styles.statRow}>
                  {summaryStats.map((stat) => (
                    <AuroraCard key={stat.label} padding={12} radius={20} style={styles.stat}>
                      <Text numberOfLines={1} style={[styles.statLabel, auroraFont('bold'), { color: aurora.faint }]}>
                        {stat.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit={AURORA_FITS_TEXT}
                        minimumFontScale={0.8}
                        style={[styles.statValue, auroraFont('extrabold'), { color: aurora.text }]}
                      >
                        {stat.value}
                      </Text>
                    </AuroraCard>
                  ))}
                </View>
              </View>

              <View style={styles.metric}>
                <AuroraSectionLabel style={styles.metricLabel}>Métrica</AuroraSectionLabel>
                <WorkoutAnalyticsPillSelector
                  items={metricOptions}
                  value={selectedMetric}
                  onChange={(value) => setSelectedMetric(value as ExerciseDetailMetric)}
                  accessibilityLabel="Métrica"
                  bleed={horizontalPadding}
                />
                {selectedMetric === 'effort' && !hasEffortData ? (
                  <Text style={[styles.metricHint, auroraFont('medium'), { color: aurora.faint }]}>
                    No hay datos de esfuerzo registrados en este rango.
                  </Text>
                ) : null}
              </View>

              <AuroraCard padding={18} radius={26} elevated style={styles.chartCard}>
                <Text accessibilityRole="header" style={[styles.chartTitle, auroraFont('extrabold'), { color: aurora.text }]}>
                  Tendencia de {metricLower}
                </Text>
                <Text style={[styles.chartSubtitle, auroraFont('medium'), { color: aurora.muted }]}>
                  {getMetricChartSubtitle(selectedMetric)}
                  {activeRange ? ` Solo considera series de ${activeRange.label} reps.` : ''}
                </Text>
                <View style={styles.chart}>
                  <ExerciseTrendChart
                    series={detail.series}
                    repRanges={detail.preferences.rep_ranges}
                    width={cardWidth - 38}
                    metric={selectedMetric}
                    displayHints={detail.display_hints}
                  />
                </View>
                <View style={[styles.profileHint, { backgroundColor: aurora.surface2 }]}>
                  <Text style={[styles.profileHintText, auroraFont('medium'), { color: aurora.muted }]}>
                    {getProfileContextCopy(detail.analytics_profile)}
                  </Text>
                </View>
              </AuroraCard>

              <View style={styles.records}>
                <View style={styles.recordsHeader}>
                  <Text accessibilityRole="header" style={[auroraType.title, { color: aurora.text }]}>
                    Registros
                  </Text>
                  <Text style={[styles.recordsCount, auroraFont('bold'), { color: aurora.faint }]}>
                    {formatCount(records.length, 'sesión', 'sesiones')}
                  </Text>
                </View>
                <Text style={[styles.recordsSubtitle, auroraFont('medium'), { color: aurora.faint }]}>
                  {activeRange
                    ? `Sesiones con series de ${activeRange.label} reps, de la más reciente a la más antigua.`
                    : 'Cada sesión del periodo, de la más reciente a la más antigua.'}
                </Text>

                {records.length ? (
                  <View style={styles.recordList}>
                    {visibleRecords.map((point) => (
                      <RecordCard
                        key={point.performed_on_date}
                        point={point}
                        profile={profile}
                        ranges={ranges}
                        showRanges={supportsRepRanges}
                      />
                    ))}
                  </View>
                ) : (
                  <AuroraCard padding={22} radius={24} style={styles.emptyCard}>
                    <Ionicons name="analytics-outline" size={34} color={aurora.faint} />
                    <Text style={[auroraType.headline, styles.emptyTitle, { color: aurora.text }]}>
                      Sin registros en este periodo
                    </Text>
                    <Text style={[styles.emptyText, auroraFont('medium'), { color: aurora.muted }]}>
                      {activeRange
                        ? `No hay series de ${activeRange.label} reps de este ejercicio. Quita el filtro o elige un periodo más amplio.`
                        : scopeLabel
                          ? 'Este ejercicio no tiene sesiones en esta parte del plan.'
                          : 'Elige un periodo más amplio para ver más sesiones de este ejercicio.'}
                    </Text>
                  </AuroraCard>
                )}

                {records.length > RECORDS_PREVIEW ? (
                  <AuroraButton
                    label={showAllRecords ? 'Mostrar menos' : `Ver los ${records.length} registros`}
                    variant="outline"
                    height={48}
                    onPress={() => setShowAllRecords((current) => !current)}
                    style={styles.recordsToggle}
                  />
                ) : null}
              </View>
            </View>
          ) : !error ? (
            <View style={styles.skeletons}>
              <Skeleton width="100%" height={96} borderRadius={24} />
              <View style={styles.statRow}>
                <Skeleton width={(cardWidth - 16) / 3} height={70} borderRadius={20} />
                <Skeleton width={(cardWidth - 16) / 3} height={70} borderRadius={20} />
                <Skeleton width={(cardWidth - 16) / 3} height={70} borderRadius={20} />
              </View>
              <Skeleton width="100%" height={320} borderRadius={26} />
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AuroraTopScrim height={insets.top} visible={isScrolled} />

      {detail ? <TechniqueViewer state={technique} exerciseName={detail.exercise_name} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  shell: {
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    marginTop: 16,
  },
  block: {
    marginTop: 16,
  },
  notice: {
    marginTop: 10,
  },
  scopeEyebrow: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  scopeText: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 19,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  errorCopy: {
    flex: 1,
    minWidth: 160,
  },
  errorText: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
  },
  errorButton: {
    alignSelf: 'auto',
    flexGrow: 1,
  },
  summary: {
    marginTop: 14,
    gap: 8,
  },
  bestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    overflow: 'hidden',
  },
  bestGlow: {
    position: 'absolute',
    right: -50,
    top: -70,
    width: 190,
    height: 190,
    borderRadius: 95,
  },
  bestCopy: {
    flex: 1,
    minWidth: 0,
  },
  bestValue: {
    marginTop: 4,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  bestUnit: {
    fontSize: 15,
    letterSpacing: 0,
  },
  bestNote: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  bestPill: {
    alignSelf: 'flex-start',
  },
  statRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  stat: {
    flexGrow: 1,
    flexBasis: '30%',
  },
  statLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  statValue: {
    marginTop: 6,
    fontSize: 19,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  metric: {
    marginTop: 22,
  },
  metricLabel: {
    marginBottom: 10,
    marginHorizontal: 4,
  },
  metricHint: {
    marginTop: 4,
    marginHorizontal: 4,
    fontSize: 12,
    lineHeight: 16,
  },
  chartCard: {
    marginTop: 8,
  },
  chartTitle: {
    fontSize: 16.5,
    lineHeight: 21,
  },
  chartSubtitle: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 18,
  },
  chart: {
    marginTop: 4,
  },
  profileHint: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  profileHintText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  records: {
    marginTop: 26,
  },
  recordsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  recordsCount: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  recordsSubtitle: {
    marginTop: 4,
    marginHorizontal: 4,
    fontSize: 12.5,
    lineHeight: 18,
  },
  recordList: {
    gap: 10,
    marginTop: 12,
  },
  recordsToggle: {
    marginTop: 10,
  },
  recordHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  recordCopy: {
    flex: 1,
    minWidth: 0,
  },
  recordTitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  recordSub: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  rangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  rangePillText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rangeDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  rangeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  rangeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  rangeChipText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  recordStats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  recordStat: {
    flexGrow: 1,
    flexBasis: '30%',
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderRadius: 12,
  },
  recordStatLabel: {
    fontSize: 10.5,
    lineHeight: 14,
  },
  recordStatValue: {
    marginTop: 2,
    fontSize: 13.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  recordStatContext: {
    marginTop: 1,
    fontSize: 10.5,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    alignItems: 'center',
    marginTop: 12,
  },
  emptyTitle: {
    marginTop: 10,
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  skeletons: {
    marginTop: 14,
    gap: 8,
  },
});

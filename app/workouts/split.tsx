import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Skeleton } from '../../src/components/common';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraCard,
  AuroraDetailHeader,
  AuroraGlass,
  AuroraTopScrim,
  IconBadge,
  type AuroraIconName,
} from '../../src/components/aurora';
import { SplitDayCard } from '../../src/components/workouts/SplitDayCard';
import { SplitWeekStrip, type SplitStripDay } from '../../src/components/workouts/SplitWeekStrip';
import { useWorkoutStore } from '../../src/store/workoutStore';
import { getWorkoutMacrocycleDetail } from '../../src/services/workoutAnalytics';
import { auroraFont, auroraType, useAurora } from '../../src/theme/aurora';
import { buildTrainingSplitView, type SplitDay } from '../../src/utils/trainingSplit';
import { buildProgramTimelineModel, findActionableSession } from '../../src/utils/programTimeline';
import { toast } from '../../src/store/toastStore';
import { formatLocalDate, formatLocalShortDateRange, getTodayDateKey } from '../../src/utils/date';
import { getDashboardContentWidth, getPrimaryScreenHorizontalPadding } from '../../src/utils/layout';
import type { ApiError, Macrocycle } from '../../src/types';

const BACKDROP_HEIGHT = 560;

const STRIP_STATUS_WORDS: Record<SplitStripDay['mark'], string> = {
  done: 'completado',
  active: 'en progreso',
  pending: 'pendiente',
  rest: 'descanso',
};

/** Un día de la tira reúne las sesiones de su fecha: hecho si todas lo están, activo si alguna va en curso. */
const buildStripDays = (days: SplitDay[]): SplitStripDay[] => {
  const byDate = new Map<string, SplitDay[]>();
  days.forEach((day) => {
    const sameDate = byDate.get(day.date);
    if (sameDate) {
      sameDate.push(day);
    } else {
      byDate.set(day.date, [day]);
    }
  });

  return Array.from(byDate.entries()).map(([dateKey, sessions]) => {
    const training = sessions.filter((session) => !session.isRestDay);
    const mark: SplitStripDay['mark'] = !training.length
      ? 'rest'
      : training.every((session) => session.status === 'completed')
        ? 'done'
        : training.some((session) => session.status === 'in_progress')
          ? 'active'
          : 'pending';
    const isToday = sessions.some((session) => session.isToday);
    const names = training.map((session) => session.name).join(' y ');

    return {
      dateKey,
      mark,
      isToday,
      label: `${formatLocalDate(dateKey, { weekday: 'long', day: 'numeric' })}${names ? `, ${names}` : ''}, ${STRIP_STATUS_WORDS[mark]}${isToday ? ', hoy' : ''}`,
    };
  });
};

const StateCard = ({
  icon,
  title,
  text,
  actionLabel,
  onAction,
}: {
  icon: AuroraIconName;
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) => {
  const aurora = useAurora();

  return (
    <AuroraCard padding={22} radius={24} style={styles.stateCard}>
      <IconBadge icon={icon} tone="blue" size={48} />
      <Text style={[auroraType.headline, styles.stateTitle, { color: aurora.text }]}>{title}</Text>
      <Text selectable style={[styles.stateText, auroraFont('medium'), { color: aurora.muted }]}>
        {text}
      </Text>
      {actionLabel && onAction ? (
        <AuroraButton label={actionLabel} variant="soft" height={44} onPress={onAction} style={styles.stateAction} />
      ) : null}
    </AuroraCard>
  );
};

export default function WorkoutSplitScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isFocused = useIsFocused();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const contentWidth = getDashboardContentWidth(width);

  const dashboardBootstrap = useWorkoutStore((state) => state.dashboardBootstrap);
  const workoutLogsVersion = useWorkoutStore((state) => state.workoutLogsVersion);
  const loadDashboardData = useWorkoutStore((state) => state.loadDashboardData);
  const startWorkout = useWorkoutStore((state) => state.startWorkout);

  const [macrocycle, setMacrocycle] = useState<Macrocycle | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [startingDayId, setStartingDayId] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const lastLoadedVersionRef = useRef<number | null>(null);
  const loadedProgramIdRef = useRef<string | null>(null);
  const didSeedExpansionRef = useRef(false);
  const scrollRef = useRef<ScrollView>(null);
  const listOffsetRef = useRef(0);
  const cardOffsetsRef = useRef<Record<string, number>>({});

  const todayDateKey = useMemo(() => getTodayDateKey(), []);
  const program = dashboardBootstrap?.program ?? null;
  const programId = program?.id ?? null;

  // Keep the live status fresh: load the bootstrap if missing and refresh it when
  // returning from a workout session (workoutLogsVersion changed).
  useEffect(() => {
    if (!isFocused) {
      return;
    }
    if (dashboardBootstrap && lastLoadedVersionRef.current === workoutLogsVersion) {
      return;
    }
    const versionAtCall = workoutLogsVersion;
    void loadDashboardData().then(() => {
      lastLoadedVersionRef.current = versionAtCall;
    });
  }, [dashboardBootstrap, isFocused, loadDashboardData, workoutLogsVersion]);

  const loadDetail = useCallback(async () => {
    if (!programId) {
      setMacrocycle(null);
      setIsLoadingDetail(false);
      return;
    }
    loadedProgramIdRef.current = programId;
    setIsLoadingDetail(true);
    setDetailError(null);
    try {
      const detail = await getWorkoutMacrocycleDetail(programId);
      setMacrocycle(detail);
    } catch (error) {
      loadedProgramIdRef.current = null;
      setDetailError((error as ApiError)?.message || 'No fue posible cargar tu split de entrenamiento.');
    } finally {
      setIsLoadingDetail(false);
    }
  }, [programId]);

  // Fetch the full macrocycle tree once per active program (structure is stable;
  // live status comes from the bootstrap instead).
  useEffect(() => {
    if (!isFocused || !programId || loadedProgramIdRef.current === programId) {
      return;
    }
    void loadDetail();
  }, [isFocused, programId, loadDetail]);

  // Frente de cola global (mismo cálculo que el dashboard) para bloquear el
  // inicio fuera de orden en el split.
  const actionableSession = useMemo(
    () => findActionableSession(buildProgramTimelineModel(dashboardBootstrap?.timeline).orderedPlannedSessions),
    [dashboardBootstrap],
  );
  const actionableTrainingDayId = actionableSession?.training_day_id ?? null;

  const splitView = useMemo(
    () => buildTrainingSplitView(dashboardBootstrap, macrocycle, todayDateKey, actionableTrainingDayId),
    [dashboardBootstrap, macrocycle, todayDateKey, actionableTrainingDayId],
  );
  const stripDays = useMemo(() => buildStripDays(splitView?.days ?? []), [splitView]);

  // Open "today" (or the first training day) the first time the split resolves.
  useEffect(() => {
    if (didSeedExpansionRef.current || !splitView) {
      return;
    }
    const target =
      splitView.days.find((day) => day.isToday && !day.isRestDay) ??
      splitView.days.find((day) => !day.isRestDay);
    if (target) {
      setExpandedId(target.trainingDayId);
    }
    setSelectedDateKey((splitView.days.find((day) => day.isToday) ?? target)?.date ?? null);
    didSeedExpansionRef.current = true;
  }, [splitView]);

  const toggleDay = useCallback((day: SplitDay) => {
    setExpandedId((current) => (current === day.trainingDayId ? null : day.trainingDayId));
    setSelectedDateKey(day.date);
  }, []);

  // Elegir un día en la tira abre su tarjeta y la trae a la vista.
  const selectDate = useCallback(
    (dateKey: string) => {
      setSelectedDateKey(dateKey);
      const sameDate = (splitView?.days ?? []).filter((day) => day.date === dateKey);
      const target = sameDate.find((day) => !day.isRestDay) ?? sameDate[0];
      if (!target) {
        return;
      }
      if (!target.isRestDay) {
        setExpandedId(target.trainingDayId);
      }
      const cardOffset = cardOffsetsRef.current[target.trainingDayId];
      if (cardOffset != null) {
        scrollRef.current?.scrollTo({
          y: Math.max(0, listOffsetRef.current + cardOffset - insets.top - 12),
          animated: true,
        });
      }
    },
    [insets.top, splitView],
  );

  const handleAction = useCallback(
    async (day: SplitDay) => {
      if (day.locked) {
        toast.info('Termina primero tu entrenamiento pendiente');
        return;
      }
      if (day.workoutLogId) {
        router.push({ pathname: '/workout/[id]', params: { id: day.workoutLogId } });
        return;
      }
      setStartingDayId(day.trainingDayId);
      try {
        const workoutLogId = await startWorkout(day.trainingDayId);
        if (workoutLogId) {
          router.push({ pathname: '/workout/[id]', params: { id: workoutLogId } });
        }
      } finally {
        setStartingDayId(null);
      }
    },
    [startWorkout],
  );

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrolled = event.nativeEvent.contentOffset.y > 4;
    setIsScrolled((current) => (current === scrolled ? current : scrolled));
  }, []);

  const subtitle = useMemo(() => {
    if (!splitView) {
      return 'Todos los días y ejercicios de tu microciclo.';
    }
    return (
      [splitView.microcycleName, formatLocalShortDateRange(splitView.startDate, splitView.endDate)]
        .filter(Boolean)
        .join(' · ') || 'Todos los días y ejercicios de tu microciclo.'
    );
  }, [splitView]);

  const hasBootstrap = !!dashboardBootstrap;
  const noProgram = hasBootstrap && !program;
  const isDetailPending = !!programId && !macrocycle;
  const isInitialLoading =
    !detailError && !noProgram && !splitView && (!hasBootstrap || isLoadingDetail || isDetailPending);
  const lastDayId = splitView?.days[splitView.days.length - 1]?.trainingDayId ?? null;

  const renderBody = () => {
    if (noProgram) {
      return (
        <StateCard
          icon="calendar-outline"
          title="Sin programa activo"
          text="Cuando tengas un programa de entrenamiento vigente, aquí verás tu split completo."
        />
      );
    }

    if (isInitialLoading) {
      return (
        <View accessibilityRole="progressbar" accessibilityLabel="Cargando tu split" style={styles.skeletons}>
          <Skeleton width="100%" height={186} borderRadius={26} />
          <Skeleton width="100%" height={110} borderRadius={24} />
          <Skeleton width="100%" height={110} borderRadius={24} />
          <Skeleton width="100%" height={110} borderRadius={24} />
        </View>
      );
    }

    if (detailError) {
      return (
        <StateCard
          icon="cloud-offline-outline"
          title="No pudimos cargar tu split"
          text={detailError}
          actionLabel="Reintentar"
          onAction={() => void loadDetail()}
        />
      );
    }

    if (!splitView || splitView.days.length === 0) {
      return (
        <StateCard
          icon="barbell-outline"
          title="Sin días en el microciclo"
          text="Tu microciclo actual todavía no tiene días de entrenamiento configurados."
        />
      );
    }

    const summary = [
      { label: 'Días', value: `${splitView.completedCount}`, total: ` / ${splitView.trainingDayCount}` },
      { label: 'Ejercicios', value: `${splitView.totalExercises}`, total: null },
      { label: 'Series', value: `${splitView.totalSets}`, total: null },
    ];

    return (
      <>
        <Animated.View entering={FadeInDown.duration(380)}>
          <AuroraGlass radius={26} elevated style={styles.summary}>
            <View accessibilityLabel="Resumen del microciclo" style={styles.summaryTiles}>
              {summary.map((item) => (
                <View
                  key={item.label}
                  accessible
                  accessibilityLabel={`${item.label}: ${item.value}${item.total ? ` de${item.total.replace(' /', '')}` : ''}`}
                  style={[styles.summaryTile, { backgroundColor: aurora.surface }]}
                >
                  <Text style={[auroraType.label, { color: aurora.faint }]}>{item.label}</Text>
                  <Text style={[styles.summaryValue, auroraFont('extrabold'), { color: aurora.text }]}>
                    {item.value}
                    {item.total ? (
                      <Text style={[styles.summaryTotal, auroraFont('bold'), { color: aurora.faint }]}>
                        {item.total}
                      </Text>
                    ) : null}
                  </Text>
                </View>
              ))}
            </View>
            <View style={styles.strip}>
              <SplitWeekStrip
                days={stripDays}
                selectedDateKey={selectedDateKey}
                onSelect={selectDate}
                width={Math.min(width, contentWidth) - horizontalPadding * 2 - SUMMARY_PADDING_X * 2}
              />
            </View>
          </AuroraGlass>
        </Animated.View>

        <View onLayout={(event) => (listOffsetRef.current = event.nativeEvent.layout.y)} style={styles.list}>
          {splitView.days.map((day, index) => (
            <Animated.View
              key={day.trainingDayId}
              entering={FadeInDown.delay(60 + index * 40).duration(380)}
              onLayout={(event) => (cardOffsetsRef.current[day.trainingDayId] = event.nativeEvent.layout.y)}
            >
              <SplitDayCard
                day={day}
                expanded={expandedId === day.trainingDayId}
                onToggle={() => toggleDay(day)}
                onAction={() => void handleAction(day)}
                isBusy={startingDayId === day.trainingDayId}
                pendingSessionName={actionableSession?.name}
                restNote={
                  day.trainingDayId === lastDayId
                    ? 'Recupera para empezar el siguiente microciclo.'
                    : 'Recupera para tu siguiente sesión.'
                }
              />
            </Animated.View>
          ))}
        </View>
      </>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: aurora.ground }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <AuroraBackdrop width={width} height={BACKDROP_HEIGHT + insets.top} palette="training" />
        <View style={{ height: insets.top }} />

        <View style={[styles.shell, { maxWidth: contentWidth, paddingHorizontal: horizontalPadding }]}>
          <AuroraDetailHeader
            eyebrow="Entrenamiento"
            title="Mi split"
            subtitle={subtitle}
            titleSize={26}
            onBack={() => router.back()}
            accessory={
              program?.name ? (
                <View style={[styles.program, { backgroundColor: aurora.tones.blue.soft }]}>
                  <Text numberOfLines={1} style={[styles.programText, auroraFont('bold'), { color: aurora.tones.blue.ink }]}>
                    {program.name}
                  </Text>
                </View>
              ) : null
            }
          />
          <View style={styles.body}>{renderBody()}</View>
        </View>
      </ScrollView>

      <AuroraTopScrim height={insets.top} visible={isScrolled} />
    </View>
  );
}

const SUMMARY_PADDING_X = 14;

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
  program: {
    maxWidth: 140,
    height: 30,
    marginTop: 8,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  programText: {
    fontSize: 12,
  },
  body: {
    marginTop: 18,
  },
  summary: {
    paddingTop: 16,
    paddingHorizontal: SUMMARY_PADDING_X,
    paddingBottom: 14,
  },
  summaryTiles: {
    flexDirection: 'row',
    gap: 6,
  },
  summaryTile: {
    flex: 1,
    padding: 12,
    borderRadius: 18,
  },
  summaryValue: {
    marginTop: 6,
    fontSize: 24,
    lineHeight: 27,
    fontVariant: ['tabular-nums'],
  },
  summaryTotal: {
    fontSize: 14,
  },
  strip: {
    marginTop: 14,
  },
  list: {
    gap: 10,
    marginTop: 18,
  },
  skeletons: {
    gap: 10,
  },
  stateCard: {
    alignItems: 'center',
  },
  stateTitle: {
    marginTop: 12,
    textAlign: 'center',
  },
  stateText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  stateAction: {
    alignSelf: 'center',
    marginTop: 14,
    paddingHorizontal: 12,
  },
});

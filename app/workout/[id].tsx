import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Skeleton } from '../../src/components/common';
import {
  AuroraBackdrop,
  AuroraButton,
  AuroraDetailHeader,
  AuroraGlass,
  AuroraNotice,
  AuroraTopScrim,
  IconBadge,
  SlantedCapsule,
  getSlantedCapsuleBox,
  slantShift,
  useSheetHandoff,
  type AuroraIconName,
} from '../../src/components/aurora';
import {
  AbandonSheet,
  CardioTimerModal,
  ExerciseCard,
  ExerciseSummaryRow,
  MovementTimerModal,
  PhaseSeparator,
  RestTimer,
  SessionSheet,
  type SessionSheetKind,
  type SessionSheetStat,
} from '../../src/components/workout';
import { useWorkoutExecutionController } from '../../src/hooks/useWorkoutExecutionController';
import { useWorkoutStore } from '../../src/store/workoutStore';
import { auroraFont, auroraType, useAurora, type AuroraTone } from '../../src/theme/aurora';
import type {
  AbandonReason,
  CurrentWorkoutState,
  DayExercise,
  ExercisePhase,
  ExerciseProgress,
} from '../../src/types';
import {
  formatLocalDate,
  formatLocalShortWeekday,
  getLocalDayNumber,
  parseServerTimestamp,
} from '../../src/utils/date';
import {
  estimateSessionMinutes,
  formatHoursMinutes,
  formatTime,
  getCardioEffectiveSets,
  getExerciseClassLabel,
} from '../../src/utils/formatters';
import { getDashboardContentWidth, getPrimaryScreenHorizontalPadding } from '../../src/utils/layout';
import { getDayExerciseByProgress, getExecutionKind } from '../../src/utils/workoutSession';

type SessionItem = {
  exercise: DayExercise;
  progress: ExerciseProgress;
  /** Index in the session's progress list, which the controller works with. */
  originalIndex: number;
  indexInPhase: number;
  totalInPhase: number;
};

type SessionPhase = {
  phase: ExercisePhase;
  items: SessionItem[];
  completedCount: number;
  isCompleted: boolean;
};

const PHASE_ORDER: Record<ExercisePhase, number> = { warmup: 0, main: 1, cooldown: 2 };
const BACKDROP_HEIGHT = 520;
const DAY_SECONDS = 86_400;
const CAPSULE_WIDTH = 44;
const CAPSULE_HEIGHT = 64;
const CAPSULE_SLOT = 50;
const CAPSULE_BOX = getSlantedCapsuleBox(CAPSULE_WIDTH, CAPSULE_HEIGHT);
// Weekday and number sit on the capsule's slant, measured from its centre.
const WEEKDAY_SHIFT = slantShift(-12);
const DAY_SHIFT = slantShift(9);

/** The session's exercises by phase, in the order the coach planned them. */
const buildPhases = (workout: CurrentWorkoutState): SessionPhase[] => {
  const entries = workout.exercises_progress
    .map((progress, originalIndex) => {
      const exercise = getDayExerciseByProgress(workout.training_day, progress);
      return exercise ? { exercise, progress, originalIndex } : null;
    })
    .filter((entry): entry is Omit<SessionItem, 'indexInPhase' | 'totalInPhase'> => entry != null)
    .sort(
      (left, right) =>
        PHASE_ORDER[left.exercise.phase] - PHASE_ORDER[right.exercise.phase] ||
        left.exercise.order_index - right.exercise.order_index,
    );

  const phases: SessionPhase[] = [];
  entries.forEach((entry) => {
    let phase = phases[phases.length - 1];
    if (!phase || phase.phase !== entry.exercise.phase) {
      phase = { phase: entry.exercise.phase, items: [], completedCount: 0, isCompleted: true };
      phases.push(phase);
    }
    phase.items.push({ ...entry, indexInPhase: phase.items.length + 1, totalInPhase: 0 });
    if (entry.progress.is_completed) {
      phase.completedCount += 1;
    } else {
      phase.isCompleted = false;
    }
  });
  phases.forEach((phase) => phase.items.forEach((item) => (item.totalInPhase = phase.items.length)));

  return phases;
};

const getTotalSets = (exercise: DayExercise) =>
  getExecutionKind(exercise) === 'cardio' ? getCardioEffectiveSets(exercise) : exercise.sets;

/** Time as the session reads it: a clock under a day, days and hours for one left open longer. */
const formatElapsed = (seconds: number) => {
  if (seconds < DAY_SECONDS) {
    return formatTime(seconds);
  }
  const days = Math.floor(seconds / DAY_SECONDS);
  return `${days} d ${Math.floor((seconds % DAY_SECONDS) / 3600)} h`;
};

const formatElapsedMinutes = (seconds: number) =>
  seconds < DAY_SECONDS ? formatHoursMinutes(seconds / 60) : `${Math.floor(seconds / DAY_SECONDS)} d`;

/** Time since the session started, ticking on its own so the rest of the screen stays still. */
const ElapsedClock = ({
  startedAtMs,
  note,
  style,
  noteStyle,
}: {
  startedAtMs: number;
  note: string | null;
  style: StyleProp<TextStyle>;
  noteStyle: StyleProp<TextStyle>;
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const seconds = Math.max(0, Math.floor((now - startedAtMs) / 1000));

  return (
    <Text style={style}>
      {formatElapsed(seconds)}
      {note && seconds < DAY_SECONDS ? <Text style={noteStyle}>{note}</Text> : null}
    </Text>
  );
};

const ProgressBar = ({ ratio }: { ratio: number }) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(ratio);

  useEffect(() => {
    value.value = reduceMotion
      ? ratio
      : withTiming(ratio, { duration: 600, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  }, [ratio, reduceMotion, value]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${Math.min(1, Math.max(0, value.value)) * 100}%` }));

  return (
    <View style={[styles.track, { backgroundColor: aurora.surface3 }]}>
      <Animated.View style={[styles.trackFill, fillStyle]}>
        <LinearGradient
          colors={aurora.tones.blue.gradient}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
};

/** The day of the session on the leaning capsule of the week strips: weekday above, number below. */
const DateCapsule = ({ date }: { date: string | Date }) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={formatLocalDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}
      style={styles.capsuleSlot}
    >
      <View pointerEvents="none" style={styles.capsule}>
        <SlantedCapsule width={CAPSULE_WIDTH} height={CAPSULE_HEIGHT} colors={blue.gradient} shadow={blue.tone} />
      </View>
      <Text style={[styles.capsuleWeekday, auroraFont('extrabold'), { color: aurora.onTone }, WEEKDAY_SHIFT]}>
        {formatLocalShortWeekday(date)}
      </Text>
      <Text style={[styles.capsuleDay, auroraFont('extrabold'), { color: aurora.onTone }, DAY_SHIFT]}>
        {getLocalDayNumber(date)}
      </Text>
    </View>
  );
};

const ModeBanner = ({
  tone,
  icon,
  title,
  text,
  actionLabel,
  isBusy,
  onAction,
}: {
  tone: AuroraTone;
  icon: AuroraIconName;
  title: string;
  text: string;
  actionLabel?: string;
  isBusy?: boolean;
  onAction?: () => void;
}) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];

  return (
    <View
      accessibilityRole="summary"
      style={[
        styles.banner,
        {
          backgroundColor: aurora.surface,
          borderColor: colors.line,
          boxShadow: `0px 0px 0px 4px ${colors.soft}, ${aurora.shadow}`,
        },
      ]}
    >
      <IconBadge icon={icon} tone={tone} size={38} />
      <View style={styles.bannerCopy}>
        <Text style={[styles.bannerTitle, auroraFont('extrabold'), { color: aurora.text }]}>{title}</Text>
        <Text style={[styles.bannerText, auroraFont('medium'), { color: aurora.muted }]}>{text}</Text>
      </View>
      {actionLabel && onAction ? (
        <AuroraButton
          label={actionLabel}
          tone={tone}
          height={40}
          loading={isBusy}
          onPress={onAction}
          style={styles.bannerAction}
        />
      ) : null}
    </View>
  );
};

export default function WorkoutSessionScreen() {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const horizontalPadding = getPrimaryScreenHorizontalPadding(width, height);
  const contentWidth = getDashboardContentWidth(width);
  const { id: workoutLogId } = useLocalSearchParams<{ id: string }>();
  const {
    currentWorkout,
    dashboardBootstrap,
    isLoading,
    isSavingSet,
    error,
    loadWorkoutState,
    reopenWorkout,
    saveSet,
    saveCardioBlock,
    saveMovementBlock,
    deleteSetGroup,
    deleteCardioBlock,
    deleteMovementBlock,
    closeWorkout,
    abandonWorkout,
    clearError,
  } = useWorkoutStore();

  const workoutTrainingDay = currentWorkout?.training_day ?? null;
  const [collapsedPhases, setCollapsedPhases] = useState<Set<ExercisePhase>>(new Set());
  const [sheet, setSheet] = useState<SessionSheetKind | null>(null);
  const [finishing, setFinishing] = useState(false);
  // The step that asks why the client stops, after «Abandonar entrenamiento».
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [abandonStatus, setAbandonStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const handoff = useSheetHandoff();
  const [footerHeight, setFooterHeight] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const activeCardRef = useRef<View>(null);
  const previousActiveIdRef = useRef<string | null>(null);

  const controller = useWorkoutExecutionController({
    workoutState: currentWorkout,
    isSavingSet,
    saveStrengthSet: saveSet,
    saveCardioBlock,
    saveMovementBlock,
    deleteStrengthSet: deleteSetGroup,
    deleteCardioBlock,
    deleteMovementBlock,
  });

  const {
    currentExerciseIndex,
    currentSetNumber,
    screenMode,
    isReviewMode,
    isLiveMode,
    isHistoricalEditMode,
    restTimerState,
    cardioTimerState,
    movementTimerState,
    toastState,
    executionInProgress,
    resolveExecution,
    actions,
  } = controller;

  useEffect(() => {
    setCollapsedPhases(new Set());
    previousActiveIdRef.current = null;

    if (workoutLogId) {
      void loadWorkoutState(workoutLogId);
    }
  }, [loadWorkoutState, workoutLogId]);

  useEffect(() => {
    // The abandon step reports its own failure inside the sheet.
    if (error && !abandonOpen) {
      Alert.alert('Error', error, [{ text: 'OK', onPress: clearError }]);
    }
  }, [abandonOpen, clearError, error]);

  const navigateToOrigin = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace('/(tabs)');
  }, []);

  const phases = useMemo(() => (currentWorkout ? buildPhases(currentWorkout) : []), [currentWorkout]);
  const activeProgress = currentWorkout?.exercises_progress[currentExerciseIndex];
  const activeExercise = getDayExerciseByProgress(workoutTrainingDay, activeProgress);
  const currentExercisePhase = activeExercise?.phase ?? null;
  const activeExerciseId = activeExercise?.id ?? null;
  // Changes only when a phase is finished or reopened, so a phase the client opened stays open.
  const completionKey = phases.map((phase) => `${phase.phase}:${phase.isCompleted ? 1 : 0}`).join('|');

  // Finished phases fold away, except the one being worked on.
  useEffect(() => {
    if (!completionKey) {
      return;
    }

    setCollapsedPhases(
      new Set(
        completionKey
          .split('|')
          .map((entry) => entry.split(':') as [ExercisePhase, string])
          .filter(([phase, completed]) => completed === '1' && phase !== currentExercisePhase)
          .map(([phase]) => phase),
      ),
    );
  }, [completionKey, currentExercisePhase]);

  // When another exercise takes the card, bring its top into view.
  useEffect(() => {
    if (!activeExerciseId) {
      return undefined;
    }
    const previous = previousActiveIdRef.current;
    previousActiveIdRef.current = activeExerciseId;
    if (!previous || previous === activeExerciseId) {
      return undefined;
    }

    const frame = requestAnimationFrame(() => {
      const card = activeCardRef.current;
      const content = contentRef.current;
      if (!card || !content) {
        return;
      }
      card.measureLayout(
        content,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }),
        () => undefined,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [activeExerciseId]);

  const togglePhase = useCallback((phase: ExercisePhase) => {
    setCollapsedPhases((previous) => {
      const next = new Set(previous);
      if (next.has(phase)) {
        next.delete(phase);
      } else {
        next.add(phase);
      }
      return next;
    });
  }, []);

  const handleDeleteSet = useCallback(
    (exerciseIndex: number, setNumber: number) => {
      if (!isHistoricalEditMode) {
        return;
      }

      const resolvedExecution = resolveExecution(exerciseIndex, setNumber);
      if (!resolvedExecution) {
        return;
      }

      const isSet = resolvedExecution.draft.kind === 'strength';
      Alert.alert(
        isSet ? 'Eliminar serie' : 'Eliminar bloque',
        `¿Quieres eliminar ${isSet ? 'la serie' : 'el bloque'} ${setNumber}? No se puede deshacer.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Eliminar',
            style: 'destructive',
            onPress: () => {
              void actions.deleteExecution(exerciseIndex, setNumber);
            },
          },
        ],
      );
    },
    [actions, isHistoricalEditMode, resolveExecution],
  );

  const handleReopen = useCallback(async () => {
    if (!workoutLogId || !isReviewMode) {
      return;
    }

    await reopenWorkout(workoutLogId);
  }, [isReviewMode, reopenWorkout, workoutLogId]);

  const handleCloseHistoricalWorkout = useCallback(async () => {
    if (isSavingSet || isLoading || !isHistoricalEditMode) {
      return;
    }

    const didCloseWorkout = await closeWorkout();
    if (didCloseWorkout) {
      navigateToOrigin();
    }
  }, [closeWorkout, isHistoricalEditMode, isLoading, isSavingSet, navigateToOrigin]);

  const handleFinishLiveWorkout = useCallback(async () => {
    setFinishing(true);
    const didCloseWorkout = await closeWorkout();
    setFinishing(false);
    if (didCloseWorkout) {
      setSheet(null);
      navigateToOrigin();
    }
  }, [closeWorkout, navigateToOrigin]);

  // The exit sheet gives way to the step that asks why.
  const openAbandonStep = useCallback(() => {
    setSheet(null);
    setAbandonStatus('idle');
    handoff.after(() => setAbandonOpen(true));
  }, [handoff]);

  const handleAbandonWorkout = useCallback(
    async (reason: AbandonReason, notes: string) => {
      setAbandonStatus('saving');
      const didAbandonWorkout = await abandonWorkout(reason, notes || undefined);
      if (didAbandonWorkout) {
        setAbandonOpen(false);
        setAbandonStatus('idle');
        navigateToOrigin();
        return;
      }
      setAbandonStatus('failed');
      clearError();
    },
    [abandonWorkout, clearError, navigateToOrigin],
  );

  // «Escribirle»: the session stays open and the chat with the coach opens.
  const handleMessageCoach = useCallback(() => {
    setAbandonOpen(false);
    handoff.after(() => router.navigate('/(tabs)/chat'));
  }, [handoff]);

  const handleGoBack = useCallback(() => {
    if (isReviewMode) {
      navigateToOrigin();
      return;
    }

    if (isHistoricalEditMode) {
      void handleCloseHistoricalWorkout();
      return;
    }

    setSheet('exit');
  }, [handleCloseHistoricalWorkout, isHistoricalEditMode, isReviewMode, navigateToOrigin]);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrolled = event.nativeEvent.contentOffset.y > 4;
    setIsScrolled((current) => (current === scrolled ? current : scrolled));
  }, []);

  const totals = useMemo(() => {
    const progressList = currentWorkout?.exercises_progress ?? [];
    return {
      sets: progressList.reduce((sum, progress) => sum + progress.total_sets, 0),
      doneSets: progressList.reduce((sum, progress) => sum + Math.min(progress.completed_sets, progress.total_sets), 0),
      exercises: progressList.length,
      doneExercises: progressList.filter((progress) => progress.is_completed).length,
    };
  }, [currentWorkout?.exercises_progress]);

  const isReady =
    currentWorkout != null &&
    workoutTrainingDay != null &&
    String(currentWorkout.workout_log.id) === String(workoutLogId);

  if (!isReady) {
    return (
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Cargando entrenamiento"
        style={[styles.container, { backgroundColor: aurora.ground }]}
      >
        <AuroraBackdrop width={width} height={BACKDROP_HEIGHT + insets.top} palette="training" />
        <View
          style={[
            styles.shell,
            styles.loading,
            { maxWidth: contentWidth, paddingHorizontal: horizontalPadding, paddingTop: insets.top + 18 },
          ]}
        >
          <View style={styles.loadingHeader}>
            <Skeleton width={44} height={44} borderRadius={14} />
            <View style={styles.loadingTitle}>
              <Skeleton width="38%" height={11} borderRadius={5} />
              <Skeleton width="72%" height={24} borderRadius={8} />
            </View>
          </View>
          <Skeleton width="100%" height={118} borderRadius={22} />
          <Skeleton width="100%" height={56} borderRadius={18} />
          <Skeleton width="100%" height={420} borderRadius={26} />
        </View>
      </View>
    );
  }

  const workoutLog = currentWorkout.workout_log;
  const workoutDate = workoutLog.performed_on_date || workoutTrainingDay.date || new Date();
  const microcycle = dashboardBootstrap?.microcycle_progress;
  const microcycleName =
    microcycle?.microcycle_id != null && String(microcycle.microcycle_id) === String(workoutTrainingDay.microcycle_id)
      ? microcycle.microcycle_name
      : null;
  const subtitle = [currentWorkout.training_day_focus, microcycleName].filter(Boolean).join(' · ');
  const startedAtMs = parseServerTimestamp(workoutLog.started_at);
  const completedAtMs = parseServerTimestamp(workoutLog.completed_at);
  const elapsedSeconds = startedAtMs != null ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)) : null;
  const durationMinutes =
    startedAtMs != null && completedAtMs != null && completedAtMs > startedAtMs
      ? Math.max(1, Math.round((completedAtMs - startedAtMs) / 60000))
      : null;
  const ratio = totals.sets > 0 ? totals.doneSets / totals.sets : 0;
  const percent = Math.round(ratio * 100);
  const estimate = `~${formatHoursMinutes(estimateSessionMinutes(totals.sets))}`;

  const eyebrow: { label: string; tone: AuroraTone } = isLiveMode
    ? { label: 'En curso', tone: 'blue' }
    : isReviewMode
      ? { label: 'Registro cerrado', tone: 'emerald' }
      : { label: 'Editando registro', tone: 'amber' };

  const footer: { label: string; icon: AuroraIconName; tone: AuroraTone; onPress: () => void } = isLiveMode
    ? { label: 'Finalizar entrenamiento', icon: 'arrow-forward', tone: 'blue', onPress: () => setSheet('finish') }
    : isReviewMode
      ? { label: 'Editar registro', icon: 'create-outline', tone: 'emerald', onPress: () => void handleReopen() }
      : {
          label: 'Guardar cambios y cerrar',
          icon: 'checkmark',
          tone: 'emerald',
          onPress: () => void handleCloseHistoricalWorkout(),
        };

  const sheetStats: SessionSheetStat[] = [
    { label: 'Series', value: `${totals.doneSets}/${totals.sets}` },
    { label: 'Ejercicios', value: `${totals.doneExercises}/${totals.exercises}` },
    { label: 'En curso', value: elapsedSeconds != null ? formatElapsedMinutes(elapsedSeconds) : '—' },
  ];

  const timerLabel = (exerciseIndex: number | null, setNumber: number | null, kind: 'cardio' | 'movement' | 'hold') => {
    const progress = exerciseIndex != null ? currentWorkout.exercises_progress[exerciseIndex] : undefined;
    const position = `${setNumber ?? 1} de ${Math.max(progress?.total_sets ?? 1, 1)}`;
    if (kind === 'hold') {
      return `Serie ${position} · sostenida`;
    }
    if (kind === 'cardio') {
      return `Cardio · bloque ${position}`;
    }
    const exercise = getDayExerciseByProgress(workoutTrainingDay, progress);
    return `${getExerciseClassLabel(exercise?.exercise?.exercise_class) ?? 'Movimiento'} · bloque ${position}`;
  };

  const renderActiveCard = (item: SessionItem) => {
    const resolved = resolveExecution(item.originalIndex, currentSetNumber);
    if (!resolved) {
      return null;
    }

    const index = item.originalIndex;
    const setNumber = resolved.draft.currentSetNumber;
    const common = {
      mode: screenMode,
      dayExercise: item.exercise,
      progress: item.progress,
      currentSetNumber: setNumber,
      exerciseNumber: item.indexInPhase,
      totalExercises: item.totalInPhase,
      setInProgress: executionInProgress[resolved.keyString] || false,
      isSavingSet,
      onAdvanceSet: isLiveMode
        ? () => void actions.advanceLiveExecution(index, setNumber, getTotalSets(item.exercise))
        : undefined,
      onSaveSet: isReviewMode ? undefined : () => void actions.saveExecution(index, setNumber),
      onSelectSet: (nextSetNumber: number) => actions.selectSet(index, nextSetNumber),
      onDeleteSet: isHistoricalEditMode ? (nextSetNumber: number) => handleDeleteSet(index, nextSetNumber) : undefined,
    };
    const { draft } = resolved;

    if (draft.kind === 'strength') {
      return (
        <ExerciseCard
          kind="strength"
          {...common}
          draft={draft}
          onStrengthMetricChange={(segmentIndex, field, delta) =>
            actions.changeStrengthMetric(index, segmentIndex, field, delta)
          }
          onStrengthMetricCommit={(segmentIndex, field, value) =>
            actions.commitStrengthMetric(index, segmentIndex, field, value)
          }
          onAddSegment={() => actions.addStrengthSegment(index)}
          onRemoveSegment={(segmentIndex) => actions.removeStrengthSegment(index, segmentIndex)}
        />
      );
    }

    if (draft.kind === 'cardio') {
      return (
        <ExerciseCard
          kind="cardio"
          {...common}
          draft={draft}
          onCardioMetricChange={(field, delta) => actions.changeCardioMetric(index, field, delta)}
          onCardioMetricCommit={(field, value) => actions.commitCardioMetric(index, field, value)}
        />
      );
    }

    return (
      <ExerciseCard
        kind="movement"
        {...common}
        draft={draft}
        onMovementMetricChange={(field, delta) => actions.changeMovementMetric(index, field, delta)}
        onMovementMetricCommit={(field, value) => actions.commitMovementMetric(index, field, value)}
      />
    );
  };

  const shell = [styles.shell, { maxWidth: contentWidth, paddingHorizontal: horizontalPadding }];
  // Room for the footer and, while it shows, the rest card floating over it.
  const contentBottom = footerHeight + 24 + (restTimerState.visible ? 110 : 0);

  return (
    <View style={[styles.container, { backgroundColor: aurora.ground }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: contentBottom }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        <AuroraBackdrop width={width} height={BACKDROP_HEIGHT + insets.top} palette="training" />
        <View style={{ height: insets.top }} />

        <View ref={contentRef} collapsable={false} style={shell}>
          <AuroraDetailHeader
            align="center"
            eyebrow={eyebrow.label}
            tone={eyebrow.tone}
            status={isLiveMode ? 'live' : 'still'}
            title={currentWorkout.training_day_name}
            subtitle={subtitle || null}
            titleSize={24}
            backLabel={isLiveMode ? 'Salir del entrenamiento' : 'Volver'}
            onBack={handleGoBack}
            accessory={<DateCapsule date={workoutDate} />}
          />

          <Animated.View entering={FadeInDown.duration(420)}>
            <AuroraGlass radius={22} elevated style={styles.progressCard}>
              <View
                accessible
                accessibilityLabel={`Avance de la sesión: ${totals.doneSets} de ${totals.sets} series, ${totals.doneExercises} de ${totals.exercises} ejercicios completos`}
                style={styles.progressBody}
              >
                <View style={styles.progressRow}>
                  <View>
                    <Text style={[auroraType.label, { color: aurora.faint }]}>Series hechas</Text>
                    <Text style={[styles.progressValue, auroraFont('extrabold'), { color: aurora.text }]}>
                      {totals.doneSets}
                      <Text style={[styles.progressTotal, auroraFont('bold'), { color: aurora.faint }]}>
                        {` / ${totals.sets}`}
                      </Text>
                    </Text>
                  </View>
                  <View style={styles.progressTime}>
                    <Text style={[auroraType.label, styles.alignEnd, { color: aurora.faint }]}>
                      {isLiveMode ? 'En curso' : 'Duración'}
                    </Text>
                    {isLiveMode && startedAtMs != null ? (
                      <ElapsedClock
                        startedAtMs={startedAtMs}
                        note={` de ${estimate}`}
                        style={[styles.progressClock, auroraFont('extrabold'), { color: aurora.text }]}
                        noteStyle={[styles.progressNote, auroraFont('bold'), { color: aurora.faint }]}
                      />
                    ) : (
                      <Text style={[styles.progressClock, auroraFont('extrabold'), { color: aurora.text }]}>
                        {durationMinutes != null ? formatHoursMinutes(durationMinutes) : isLiveMode ? estimate : '—'}
                      </Text>
                    )}
                  </View>
                </View>
                <ProgressBar ratio={ratio} />
                <Text style={[styles.progressCaption, auroraFont('semibold'), { color: aurora.muted }]}>
                  {percent} % · {totals.doneExercises} de {totals.exercises} ejercicios completos
                </Text>
              </View>
            </AuroraGlass>
          </Animated.View>

          {isReviewMode ? (
            <ModeBanner
              tone="emerald"
              icon="eye-outline"
              title="Ver registro"
              text="Este entrenamiento está cerrado. Reábrelo solo si necesitas corregir series."
              actionLabel="Editar"
              isBusy={isLoading}
              onAction={() => void handleReopen()}
            />
          ) : isHistoricalEditMode ? (
            <ModeBanner
              tone="amber"
              icon="create-outline"
              title="Edición histórica"
              text="Los cambios se guardan en este registro y se cierra al salir."
            />
          ) : null}

          {phases.map((phase, phaseIndex) => {
            const isCollapsed = collapsedPhases.has(phase.phase);

            return (
              <View key={phase.phase} style={phaseIndex === 0 ? styles.firstPhase : styles.phase}>
                <PhaseSeparator
                  phase={phase.phase}
                  isCollapsed={isCollapsed}
                  isCompleted={phase.isCompleted}
                  isCurrent={phase.phase === currentExercisePhase}
                  onToggle={() => togglePhase(phase.phase)}
                  completedCount={phase.completedCount}
                  totalCount={phase.items.length}
                />
                {isCollapsed ? null : (
                  <View style={styles.items}>
                    {phase.items.map((item) =>
                      item.originalIndex === currentExerciseIndex ? (
                        <View key={`card-${item.exercise.id}`} ref={activeCardRef} collapsable={false}>
                          {renderActiveCard(item)}
                        </View>
                      ) : (
                        <ExerciseSummaryRow
                          key={`row-${item.exercise.id}`}
                          dayExercise={item.exercise}
                          progress={item.progress}
                          exerciseNumber={item.indexInPhase}
                          totalExercises={item.totalInPhase}
                          onPress={() => actions.activateExercise(item.originalIndex)}
                        />
                      ),
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>

      <AuroraTopScrim height={insets.top} visible={isScrolled} />

      <RestTimer
        visible={restTimerState.visible}
        initialSeconds={restTimerState.initialSeconds}
        nextLabel={restTimerState.nextLabel}
        bottomOffset={footerHeight + 12}
        onComplete={actions.dismissRestTimer}
        onSkip={actions.dismissRestTimer}
      />

      <View
        onLayout={(event) => setFooterHeight(Math.round(event.nativeEvent.layout.height))}
        style={[
          styles.footer,
          { borderTopColor: aurora.border, paddingBottom: Math.max(insets.bottom, 14) + 12 },
        ]}
      >
        <BlurView
          intensity={aurora.isDark ? 40 : 30}
          tint={aurora.isDark ? 'dark' : 'light'}
          experimentalBlurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
          blurReductionFactor={Platform.OS === 'android' ? 2 : undefined}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: aurora.glass }]} />
        <View style={[styles.shell, { maxWidth: contentWidth }]}>
          <AuroraButton
            label={footer.label}
            badgeIcon={footer.icon}
            tone={footer.tone}
            height={58}
            loading={!isLiveMode && isLoading}
            disabled={isSavingSet}
            onPress={footer.onPress}
          />
        </View>
      </View>

      <CardioTimerModal
        visible={cardioTimerState.visible}
        exerciseName={cardioTimerState.exerciseName}
        kindLabel={timerLabel(cardioTimerState.exerciseIndex, cardioTimerState.setNumber, 'cardio')}
        plannedDurationSeconds={cardioTimerState.plannedDurationSeconds}
        remainingSeconds={cardioTimerState.remainingSeconds}
        elapsedSeconds={cardioTimerState.elapsedSeconds}
        isComplete={cardioTimerState.isComplete}
        isSaving={isSavingSet}
        onFinish={() => void actions.finishCardioExecutionFromTimer()}
      />

      <MovementTimerModal
        visible={movementTimerState.visible}
        kind={movementTimerState.kind}
        exerciseName={movementTimerState.exerciseName}
        kindLabel={timerLabel(movementTimerState.exerciseIndex, movementTimerState.setNumber, movementTimerState.kind)}
        plannedDurationSeconds={movementTimerState.plannedDurationSeconds}
        remainingSeconds={movementTimerState.remainingSeconds}
        elapsedSeconds={movementTimerState.elapsedSeconds}
        isComplete={movementTimerState.isComplete}
        isSaving={isSavingSet}
        onFinish={() => void actions.finishMovementExecutionFromTimer()}
      />

      <SessionSheet
        kind={sheet}
        stats={sheetStats}
        finishing={finishing}
        onClose={() => setSheet(null)}
        onSaveAndExit={() => {
          setSheet(null);
          navigateToOrigin();
        }}
        onAbandon={openAbandonStep}
        onFinish={() => void handleFinishLiveWorkout()}
      />

      <AbandonSheet
        visible={abandonOpen}
        sessionName={currentWorkout.training_day_name}
        doneSets={totals.doneSets}
        totalSets={totals.sets}
        elapsedSeconds={elapsedSeconds}
        saving={abandonStatus === 'saving'}
        failed={abandonStatus === 'failed'}
        onClose={() => setAbandonOpen(false)}
        onAbandon={(reason, notes) => void handleAbandonWorkout(reason, notes)}
        onMessageCoach={handleMessageCoach}
      />

      <AuroraNotice visible={toastState.visible} config={toastState.config} onHide={actions.hideToast} />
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
  loading: {
    gap: 14,
  },
  loadingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  loadingTitle: {
    flex: 1,
    gap: 8,
  },
  capsuleSlot: {
    width: CAPSULE_SLOT,
    height: CAPSULE_HEIGHT,
  },
  capsule: {
    position: 'absolute',
    left: (CAPSULE_SLOT - CAPSULE_BOX.width) / 2,
    top: (CAPSULE_HEIGHT - CAPSULE_BOX.height) / 2,
  },
  capsuleWeekday: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 13,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.6,
    textAlign: 'center',
    textTransform: 'uppercase',
    opacity: 0.85,
  },
  capsuleDay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 29,
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  progressCard: {
    marginTop: 16,
  },
  progressBody: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressValue: {
    marginTop: 5,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  progressTotal: {
    fontSize: 14,
    letterSpacing: 0,
  },
  progressTime: {
    flexShrink: 1,
    alignItems: 'flex-end',
  },
  alignEnd: {
    textAlign: 'right',
  },
  progressClock: {
    marginTop: 5,
    fontSize: 20,
    lineHeight: 24,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  progressNote: {
    fontSize: 12,
  },
  track: {
    height: 8,
    marginTop: 12,
    borderRadius: 4,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressCaption: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  bannerCopy: {
    flex: 1,
    minWidth: 0,
  },
  bannerTitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  bannerText: {
    marginTop: 3,
    fontSize: 12.5,
    lineHeight: 18,
  },
  bannerAction: {
    alignSelf: 'center',
    flexShrink: 0,
  },
  firstPhase: {
    marginTop: 20,
  },
  phase: {
    marginTop: 12,
  },
  items: {
    gap: 10,
    marginTop: 10,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
});

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { getWorkoutSetTypeDefinition, usesSegmentedWorkoutCapture } from '../../constants/workoutSetTypes';
import { AURORA_FITS_TEXT, auroraFont, useAurora } from '../../theme/aurora';
import type { DayExercise, ExerciseProgress, WorkoutScreenMode } from '../../types';
import {
  formatDurationSeconds,
  formatRepsTarget,
  formatTime,
  formatZoneLabel,
  getEffortSeed,
  getExerciseClassLabel,
  getExerciseName,
  getMovementMetricLabel,
  isEditableEffortType,
  isPlyometricExercise,
  isTimedMovementExercise,
  isTimedStrengthExercise,
  shouldShowStrengthEffort,
} from '../../utils/formatters';
import { formatExercisePrescription } from '../../utils/trainingSplit';
import {
  isExecutionLogged,
  type CardioExecutionDraft,
  type MovementExecutionDraft,
  type StrengthExecutionDraft,
  type WorkoutSetSegmentDraft,
} from '../../utils/workoutSession';
import { AuroraButton, PulseHalo, type AuroraIconName } from '../aurora';
import {
  describeSetChip,
  getAdaptiveGuidanceCopy,
  getEffortTargetLabel,
  getExerciseTag,
  getExecutionUnit,
} from './exercisePresentation';
import { MetricTile } from './MetricTile';
import { TechniqueHero } from './TechniqueHero';
import { TechniqueViewer, useTechniqueViewer } from './TechniqueViewer';

type StrengthMetricField = 'reps' | 'seconds' | 'weight' | 'effort';
type CardioMetricField = 'duration' | 'calories' | 'distance' | 'effort';
type MovementMetricField = 'duration' | 'contacts' | 'height_cm' | 'distance_cm';

type ExerciseCardBaseProps = {
  mode: WorkoutScreenMode;
  dayExercise: DayExercise;
  progress: ExerciseProgress;
  currentSetNumber: number;
  /** Position within its phase. */
  exerciseNumber: number;
  totalExercises: number;
  /** The set or block on screen was started and is waiting for «Finalizar». */
  setInProgress: boolean;
  isSavingSet?: boolean;
  /** Starts the set, and finishes it on the second press. Live sessions only. */
  onAdvanceSet?: () => void;
  /** Saves the set on screen as it is: a correction, or one more in a session being edited. */
  onSaveSet?: () => void;
  onSelectSet?: (setNumber: number) => void;
  onDeleteSet?: (setNumber: number) => void;
};

type StrengthExerciseCardProps = ExerciseCardBaseProps & {
  kind: 'strength';
  draft: StrengthExecutionDraft;
  onStrengthMetricChange: (segmentIndex: number, field: StrengthMetricField, delta: number) => void;
  onStrengthMetricCommit: (segmentIndex: number, field: StrengthMetricField, value: number) => void;
  onAddSegment?: () => void;
  onRemoveSegment?: (segmentIndex: number) => void;
};

type CardioExerciseCardProps = ExerciseCardBaseProps & {
  kind: 'cardio';
  draft: CardioExecutionDraft;
  onCardioMetricChange: (field: CardioMetricField, delta: number) => void;
  onCardioMetricCommit: (field: CardioMetricField, value: number) => void;
};

type MovementExerciseCardProps = ExerciseCardBaseProps & {
  kind: 'movement';
  draft: MovementExecutionDraft;
  onMovementMetricChange: (field: MovementMetricField, delta: number) => void;
  onMovementMetricCommit: (field: MovementMetricField, value: number) => void;
};

type ExerciseCardProps = StrengthExerciseCardProps | CardioExerciseCardProps | MovementExerciseCardProps;

const CHIPS_PER_ROW = 4;

const chunk = <T,>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

/** Tiles side by side; four or more go two to a row so each keeps buttons wide enough to tap. */
const TileGrid = ({ tiles }: { tiles: React.ReactElement[] }) => {
  const rows = chunk(tiles, tiles.length > 3 ? 2 : Math.max(tiles.length, 1));

  return (
    <View style={styles.tileGrid}>
      {rows.map((row, index) => (
        <View key={index} style={styles.tileRow}>
          {row}
        </View>
      ))}
    </View>
  );
};

/**
 * The exercise being worked on: its technique on top, what the coach asks for, the numbers of the
 * set on screen with their buttons, every set as a chip and the one action that moves it forward.
 * A closed session shows the same card read-only.
 */
export const ExerciseCard: React.FC<ExerciseCardProps> = (props) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const { dayExercise, progress, currentSetNumber, mode } = props;
  const technique = useTechniqueViewer(dayExercise.exercise);
  const blue = aurora.tones.blue;
  const emerald = aurora.tones.emerald;
  const exercise = dayExercise.exercise;
  const name = exercise ? getExerciseName(exercise) : progress.exercise_name;
  const description = exercise?.description_es?.trim() || exercise?.description_en?.trim() || null;
  const unit = getExecutionUnit(dayExercise);
  const isReview = mode === 'review';
  const isLive = mode === 'live';
  const isSaving = props.isSavingSet ?? false;
  const editable = !isReview;
  const totalSets = Math.max(progress.total_sets, 1);
  const isLastSet = currentSetNumber >= totalSets;
  const isLogged = isExecutionLogged(dayExercise, progress, currentSetNumber);
  const isRunning = isLive && props.setInProgress && !isLogged;
  const guidance = props.kind === 'strength' && !isReview ? getAdaptiveGuidanceCopy(dayExercise) : null;
  const setTypeDefinition = getWorkoutSetTypeDefinition(dayExercise.set_type);
  const isHold = props.kind === 'strength' && isTimedStrengthExercise(dayExercise);
  const isSegmented = props.kind === 'strength' && usesSegmentedWorkoutCapture(dayExercise.set_type);
  const asksEffort = props.kind === 'strength' && shouldShowStrengthEffort(dayExercise);
  const effortIsLogged = asksEffort && isEditableEffortType(dayExercise.effort_type);

  const kindLabel =
    props.kind === 'cardio'
      ? 'Cardio'
      : props.kind === 'movement'
        ? (getExerciseClassLabel(exercise?.exercise_class) ?? 'Movimiento')
        : isHold
          ? `Sostener ${formatDurationSeconds(dayExercise.duration_seconds ?? 0)} por serie`
          : setTypeDefinition.label;
  const meta = [kindLabel, formatExercisePrescription(dayExercise), `descanso ${formatTime(props.draft.restSeconds)}`]
    .filter(Boolean)
    .join(' · ');

  // A logged set is corrected with one tap; a new one, in a live session, is started and finished.
  const action: { label: string; icon: AuroraIconName; tone: 'blue' | 'emerald'; onPress?: () => void } | null =
    isReview
      ? null
      : isLive && !isLogged
        ? isRunning
          ? {
              label: isLastSet ? 'Finalizar ejercicio' : `Finalizar ${unit.name}`,
              icon: 'checkmark',
              tone: 'blue',
              onPress: props.onAdvanceSet,
            }
          : {
              label: `Iniciar ${isLastSet && totalSets > 1 ? unit.last : unit.name}`,
              icon: 'play',
              tone: 'blue',
              onPress: props.onAdvanceSet,
            }
        : { label: `Guardar ${unit.name}`, icon: 'checkmark', tone: 'emerald', onPress: props.onSaveSet };

  const note = isReview
    ? `Toca ${unit.one} para ver lo que registraste.`
    : isRunning
      ? props.kind === 'strength'
        ? `Serie ${currentSetNumber} en curso. Al terminar, ajusta ${
            isHold ? 'el tiempo y el peso' : `reps, peso${effortIsLogged ? ` y el ${dayExercise.effort_type} que sentiste` : ''}`
          }.`
        : `Bloque ${currentSetNumber} en curso. Al terminar, ajusta lo que hiciste.`
      : progress.is_completed && isLogged
        ? `${isLive ? 'Ejercicio completo. ' : ''}Toca ${unit.one} para ${unit.fix}.`
        : null;

  const buildStrengthTiles = (draft: StrengthExecutionDraft, segment: WorkoutSetSegmentDraft, segmentIndex: number) => {
    if (props.kind !== 'strength') {
      return [];
    }
    const id = `${draft.key.dayExerciseId}-${draft.currentSetNumber}-${segmentIndex}`;
    const repsTarget = formatRepsTarget(dayExercise.reps_min, dayExercise.reps_max);
    const tiles: React.ReactElement[] = [
      isHold ? (
        <MetricTile
          key="seconds"
          field="seconds"
          metricId={`seconds-${id}`}
          label={`Tiempo ${formatTime(dayExercise.duration_seconds ?? 0)}`}
          hint="meta por serie"
          noun="segundos"
          value={segment.duration_seconds}
          step={5}
          editable={editable}
          disabled={isSaving}
          formatDisplay={formatTime}
          onAdjust={(delta) => props.onStrengthMetricChange(segmentIndex, 'seconds', delta)}
          onCommit={(value) => props.onStrengthMetricCommit(segmentIndex, 'seconds', value)}
        />
      ) : (
        <MetricTile
          key="reps"
          field="reps"
          metricId={`reps-${id}`}
          label={repsTarget ? `Reps ${repsTarget}` : 'Reps'}
          noun="repeticiones"
          value={segment.reps_completed}
          step={1}
          editable={editable}
          disabled={isSaving}
          onAdjust={(delta) => props.onStrengthMetricChange(segmentIndex, 'reps', delta)}
          onCommit={(value) => props.onStrengthMetricCommit(segmentIndex, 'reps', value)}
        />
      ),
      <MetricTile
        key="weight"
        field="weight"
        metricId={`weight-${id}`}
        label="Peso (kg)"
        hint={editable ? '±2.5 kg' : undefined}
        noun="peso"
        value={segment.weight_kg}
        step={2.5}
        editable={editable}
        disabled={isSaving}
        onAdjust={(delta) => props.onStrengthMetricChange(segmentIndex, 'weight', delta)}
        onCommit={(value) => props.onStrengthMetricCommit(segmentIndex, 'weight', value)}
      />,
    ];

    if (effortIsLogged) {
      // The draft says what the client reported; a set nobody rated stays empty instead of
      // showing the prescription as if it had been felt.
      const effort = segment.effort_value;
      tiles.push(
        <MetricTile
          key="effort"
          accent
          field="effort"
          metricId={`effort-${id}`}
          label={getEffortTargetLabel(dayExercise)}
          hint={effort == null ? 'Opcional' : 'Lo que sentiste'}
          noun={dayExercise.effort_type}
          value={effort}
          step={0.5}
          editable={editable}
          disabled={isSaving}
          // Nothing is prefilled: the first tap lands on the end of the target range.
          emptySeed={(delta) => getEffortSeed(dayExercise, delta)}
          onAdjust={(delta) => props.onStrengthMetricChange(segmentIndex, 'effort', delta)}
          onCommit={(value) => props.onStrengthMetricCommit(segmentIndex, 'effort', value)}
        />,
      );
    } else if (asksEffort) {
      tiles.push(<MetricTile key="effort" label="Intensidad" text={getEffortTargetLabel(dayExercise)} hint="del plan" />);
    }

    return tiles;
  };

  const buildCardioTiles = (draft: CardioExecutionDraft) => {
    if (props.kind !== 'cardio') {
      return [];
    }
    const id = `${draft.key.dayExerciseId}-${draft.currentSetNumber}`;
    return [
      <MetricTile
        key="duration"
        field="duration"
        metricId={`duration-${id}`}
        label="Duración (min)"
        noun="minutos"
        value={draft.durationSeconds / 60}
        step={1}
        editable={editable}
        disabled={isSaving}
        onAdjust={(delta) => props.onCardioMetricChange('duration', delta)}
        onCommit={(value) => props.onCardioMetricCommit('duration', value)}
      />,
      <MetricTile
        key="distance"
        field="distance"
        metricId={`distance-${id}`}
        label="Distancia (m)"
        noun="distancia"
        value={draft.distanceMeters}
        step={100}
        editable={editable}
        disabled={isSaving}
        onAdjust={(delta) => props.onCardioMetricChange('distance', delta)}
        onCommit={(value) => props.onCardioMetricCommit('distance', value)}
      />,
      <MetricTile
        key="calories"
        field="calories"
        metricId={`calories-${id}`}
        label="Calorías"
        noun="calorías"
        value={draft.caloriesBurned}
        step={10}
        editable={editable}
        disabled={isSaving}
        onAdjust={(delta) => props.onCardioMetricChange('calories', delta)}
        onCommit={(value) => props.onCardioMetricCommit('calories', value)}
      />,
      <MetricTile key="zone" label="Zona" text={formatZoneLabel(dayExercise.intensity_zone) ?? '—'} hint="del plan" />,
    ];
  };

  const buildMovementTiles = (draft: MovementExecutionDraft) => {
    if (props.kind !== 'movement') {
      return [];
    }
    const id = `${draft.key.dayExerciseId}-${draft.currentSetNumber}`;

    if (isPlyometricExercise(dayExercise)) {
      const reachField = draft.metricType === 'distance_cm' ? 'distance_cm' : 'height_cm';
      const contactsTarget = formatRepsTarget(dayExercise.reps_min, dayExercise.reps_max);
      return [
        <MetricTile
          key="contacts"
          field="contacts"
          metricId={`contacts-${id}`}
          label={contactsTarget ? `Contactos ${contactsTarget}` : 'Contactos'}
          noun="contactos"
          value={draft.contactsCompleted}
          step={1}
          editable={editable}
          disabled={isSaving}
          onAdjust={(delta) => props.onMovementMetricChange('contacts', delta)}
          onCommit={(value) => props.onMovementMetricCommit('contacts', value)}
        />,
        <MetricTile
          key="reach"
          field={reachField}
          metricId={`reach-${id}`}
          label={getMovementMetricLabel(dayExercise)}
          noun="centímetros"
          value={reachField === 'distance_cm' ? draft.distanceCm : draft.heightCm}
          step={1}
          editable={editable}
          disabled={isSaving}
          onAdjust={(delta) => props.onMovementMetricChange(reachField, delta)}
          onCommit={(value) => props.onMovementMetricCommit(reachField, value)}
        />,
      ];
    }

    if (isTimedMovementExercise(dayExercise, draft.durationSeconds)) {
      return [
        <MetricTile
          key="duration"
          field="duration"
          metricId={`duration-${id}`}
          label="Duración (min)"
          noun="minutos"
          value={draft.durationSeconds != null ? draft.durationSeconds / 60 : null}
          step={1}
          editable={editable}
          disabled={isSaving}
          onAdjust={(delta) => props.onMovementMetricChange('duration', delta)}
          onCommit={(value) => props.onMovementMetricCommit('duration', value)}
        />,
        <MetricTile key="blocks" label="Bloques" text={`${dayExercise.sets}`} hint="del plan" />,
      ];
    }

    return [
      <MetricTile key="done" label="Cumplimiento" text={isLogged ? 'Hecho' : 'Por hacer'} hint="sin medidas" />,
      <MetricTile key="blocks" label="Bloques" text={`${dayExercise.sets}`} hint="del plan" />,
    ];
  };

  const chips = Array.from({ length: totalSets }, (_, index) => {
    const setNumber = index + 1;
    return { setNumber, ...describeSetChip(dayExercise, progress, setNumber) };
  });
  const firstPending = chips.find((chip) => !chip.done)?.setNumber ?? totalSets + 1;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(420)}
      style={[
        styles.card,
        { backgroundColor: aurora.surface },
        isReview
          ? { borderColor: aurora.border, boxShadow: aurora.shadowLg }
          : { borderColor: blue.line, boxShadow: `0px 0px 0px 4px ${blue.soft}, ${aurora.shadowLg}` },
      ]}
    >
      <TechniqueHero
        testID="exercise-technique-button"
        imageUrl={technique.media.gifUrl ?? technique.media.posterUrl}
        height={170}
        radius={0}
        chips={[{ label: `${props.exerciseNumber}/${props.totalExercises}` }, { label: getExerciseTag(dayExercise), accent: true }]}
        action={{
          variant: 'round',
          eyebrow: 'Técnica',
          label: technique.media.gifUrl ? 'Ver video y GIF' : 'Ver video',
        }}
        accessibilityLabel={`Ver la técnica de ${name}`}
        onPress={technique.openPreview}
      />

      <View style={styles.body}>
        <Text accessibilityRole="header" style={[styles.name, auroraFont('extrabold'), { color: aurora.text }]}>
          {name}
        </Text>
        <Text style={[styles.meta, auroraFont('medium'), { color: aurora.faint }]}>{meta}</Text>

        {guidance ? (
          <View style={[styles.guidance, { backgroundColor: blue.soft, borderColor: blue.line }]}>
            <Ionicons name="trending-up" size={18} color={blue.ink} style={styles.guidanceIcon} />
            <View style={styles.guidanceCopy}>
              <Text style={[styles.guidanceTitle, auroraFont('extrabold'), { color: blue.ink }]}>{guidance.title}</Text>
              {guidance.reason ? (
                <Text style={[styles.guidanceReason, auroraFont('medium'), { color: aurora.muted }]}>
                  {guidance.reason}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {props.kind === 'strength' && isSegmented ? (
          <View style={styles.segments}>
            <Text style={[styles.segmentHint, auroraFont('medium'), { color: aurora.muted }]}>
              {setTypeDefinition.captureHint}
            </Text>
            {props.draft.currentSegments.map((segment, segmentIndex) => (
              <View key={`${props.draft.currentSetNumber}-${segment.segment_index}`}>
                <View style={styles.segmentHeader}>
                  <Text style={[styles.segmentTitle, auroraFont('extrabold'), { color: aurora.faint }]}>
                    Segmento {segmentIndex + 1}
                  </Text>
                  {editable &&
                  segmentIndex > 0 &&
                  props.draft.currentSegments.length > setTypeDefinition.minimumSegments &&
                  props.onRemoveSegment ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Quitar el segmento ${segmentIndex + 1}`}
                      hitSlop={10}
                      disabled={isSaving}
                      onPress={() => props.onRemoveSegment?.(segmentIndex)}
                    >
                      <Text style={[styles.segmentRemove, auroraFont('extrabold'), { color: aurora.tones.rose.ink }]}>
                        Quitar
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
                <TileGrid tiles={buildStrengthTiles(props.draft, segment, segmentIndex)} />
              </View>
            ))}
            {editable && props.onAddSegment ? (
              <AuroraButton
                label="Agregar segmento"
                icon="add"
                variant="outline"
                dashed
                height={44}
                disabled={isSaving}
                onPress={props.onAddSegment}
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.tiles}>
            <TileGrid
              tiles={
                props.kind === 'strength'
                  ? buildStrengthTiles(props.draft, props.draft.currentSegments[0], 0)
                  : props.kind === 'cardio'
                    ? buildCardioTiles(props.draft)
                    : buildMovementTiles(props.draft)
              }
            />
          </View>
        )}

        <View accessibilityLabel={`${unit.title}s del ejercicio`} style={styles.chips}>
          {chunk(chips, CHIPS_PER_ROW).map((row, rowIndex) => (
            <View key={rowIndex} style={styles.chipRow}>
              {row.map((chip) => {
                const isCurrent = chip.setNumber === currentSetNumber;
                // Sets are logged in order: beyond the first one still to do there is nothing to open.
                const isLocked = !chip.done && chip.setNumber > firstPending;
                const titleColor = chip.done ? emerald.ink : isCurrent ? blue.ink : aurora.faint;

                return (
                  <Pressable
                    key={chip.setNumber}
                    accessibilityRole="button"
                    accessibilityLabel={`${unit.title} ${chip.setNumber}: ${chip.done ? 'registrada' : 'objetivo'} ${chip.main}, ${chip.sub}`}
                    accessibilityState={{ selected: isCurrent, disabled: isLocked }}
                    disabled={isLocked || !props.onSelectSet || isSaving}
                    onPress={() => props.onSelectSet?.(chip.setNumber)}
                    style={({ pressed }) => [
                      styles.chip,
                      chip.done
                        ? {
                            backgroundColor: emerald.soft,
                            borderColor: isCurrent ? emerald.ink : emerald.line,
                            borderWidth: isCurrent ? 1.5 : 1,
                            boxShadow: isCurrent ? `0px 0px 0px 3px ${emerald.soft}` : undefined,
                          }
                        : isCurrent
                          ? {
                              backgroundColor: aurora.surface,
                              borderColor: blue.tone,
                              borderWidth: 1.5,
                              boxShadow: `0px 0px 0px 3px ${blue.soft}`,
                            }
                          : {
                              backgroundColor: aurora.surface2,
                              borderColor: aurora.borderStrong,
                              borderStyle: 'dashed',
                              opacity: 0.85,
                            },
                      { transform: [{ scale: pressed ? 0.97 : 1 }] },
                    ]}
                  >
                    {isCurrent && isRunning ? <PulseHalo radius={14} color={blue.tone} reach={10} /> : null}
                    <View style={styles.chipHeader}>
                      <Text style={[styles.chipTitle, auroraFont('extrabold'), { color: titleColor }]}>
                        {unit.letter}
                        {chip.setNumber}
                      </Text>
                      {chip.done ? <Ionicons name="checkmark" size={13} color={emerald.ink} /> : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit={AURORA_FITS_TEXT}
                      minimumFontScale={0.8}
                      style={[styles.chipMain, auroraFont('extrabold'), { color: aurora.text }]}
                    >
                      {chip.main}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit={AURORA_FITS_TEXT}
                      minimumFontScale={0.8}
                      style={[styles.chipSub, auroraFont('bold'), { color: chip.done ? emerald.ink : aurora.faint }]}
                    >
                      {chip.sub}
                    </Text>
                  </Pressable>
                );
              })}
              {/* Fillers keep the chips of a short last row as wide as the rest. */}
              {Array.from({ length: CHIPS_PER_ROW - row.length }, (_, index) =>
                rowIndex > 0 ? <View key={`filler-${index}`} style={styles.chipFiller} /> : null,
              )}
            </View>
          ))}
        </View>

        <View style={styles.indicator}>
          <Text style={[styles.indicatorText, auroraFont('bold'), { color: aurora.faint }]}>
            {unit.title} {currentSetNumber} de {totalSets}
          </Text>
          <Text style={[styles.indicatorText, auroraFont('bold'), { color: aurora.faint }]}>
            Descanso {formatTime(props.draft.restSeconds)}
          </Text>
        </View>

        {action ? (
          <AuroraButton
            label={action.label}
            icon={action.icon}
            tone={action.tone}
            height={54}
            pulsing={isRunning}
            loading={isSaving}
            disabled={!action.onPress}
            onPress={action.onPress}
            style={styles.action}
          />
        ) : null}

        {props.onDeleteSet && isLogged ? (
          <AuroraButton
            label={`Eliminar ${unit.this}`}
            icon="trash-outline"
            variant="outline"
            tone="rose"
            height={44}
            disabled={isSaving}
            onPress={() => props.onDeleteSet?.(currentSetNumber)}
            style={styles.remove}
          />
        ) : null}

        {note ? (
          <View style={[styles.note, { backgroundColor: aurora.surface2 }]}>
            <Text style={[styles.noteText, auroraFont('medium'), { color: aurora.muted }]}>{note}</Text>
          </View>
        ) : null}
      </View>

      <TechniqueViewer
        state={technique}
        exerciseName={name}
        searchName={exercise?.name_en}
        description={description}
        eyebrow={`Técnica · ejercicio ${props.exerciseNumber} de ${props.totalExercises}`}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  body: {
    padding: 16,
  },
  name: {
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  meta: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  guidance: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
  },
  guidanceIcon: {
    marginTop: 1,
  },
  guidanceCopy: {
    flex: 1,
    minWidth: 0,
  },
  guidanceTitle: {
    fontSize: 14,
    lineHeight: 19,
  },
  guidanceReason: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 18,
  },
  tiles: {
    marginTop: 14,
  },
  tileGrid: {
    gap: 8,
  },
  tileRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segments: {
    gap: 12,
    marginTop: 14,
  },
  segmentHint: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  segmentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  segmentTitle: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  segmentRemove: {
    fontSize: 12.5,
  },
  chips: {
    gap: 6,
    marginTop: 14,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    flex: 1,
    minWidth: 0,
    minHeight: 66,
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  chipFiller: {
    flex: 1,
  },
  chipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipTitle: {
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  chipMain: {
    marginTop: 4,
    fontSize: 13.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  chipSub: {
    marginTop: 1,
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  indicatorText: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  action: {
    marginTop: 10,
  },
  remove: {
    marginTop: 8,
  },
  note: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
  },
  noteText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
});

export default ExerciseCard;

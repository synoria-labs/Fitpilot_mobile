import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { formatCount, getExercisePhaseLabel } from '../../utils/formatters';
import type { SplitDay, SplitDayStatus } from '../../utils/trainingSplit';
import { AuroraButton, AuroraDateTile, AuroraPill, type AuroraIconName } from '../aurora';

interface SplitDayCardProps {
  day: SplitDay;
  expanded: boolean;
  onToggle: () => void;
  onAction: () => void;
  isBusy?: boolean;
  /** The session that has to be done first, named in the hint of a locked day. */
  pendingSessionName?: string | null;
  /** Line under «Descanso» on a rest day. */
  restNote?: string;
}

const STATUS: Record<SplitDayStatus, { label: string; tone: AuroraTone }> = {
  completed: { label: 'Completado', tone: 'emerald' },
  in_progress: { label: 'En progreso', tone: 'blue' },
  abandoned: { label: 'Abandonado', tone: 'amber' },
  rest: { label: 'Descanso', tone: 'slate' },
  pending: { label: 'Pendiente', tone: 'slate' },
};

const ACTION_ICONS: Record<string, AuroraIconName> = {
  'Ver registro': 'eye-outline',
  Retomar: 'refresh',
};

/** Un día del microciclo: qué toca, cómo va y, al abrirlo, sus ejercicios y la acción del día. */
export const SplitDayCard: React.FC<SplitDayCardProps> = ({
  day,
  expanded,
  onToggle,
  onAction,
  isBusy = false,
  pendingSessionName,
  restNote = 'Día de recuperación.',
}) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const status = STATUS[day.status];
  const weekdayTone: AuroraTone = day.isToday ? 'blue' : day.status === 'completed' ? 'emerald' : 'slate';
  const frame = day.isToday
    ? { borderColor: blue.line, boxShadow: `0px 0px 0px 4px ${blue.soft}, ${aurora.shadow}` }
    : { borderColor: aurora.border, boxShadow: aurora.shadow };

  if (day.isRestDay) {
    return (
      <View
        accessible
        accessibilityLabel={`Día ${day.dayNumber}, descanso${day.isToday ? ', hoy' : ''}`}
        style={[styles.card, styles.restCard, frame, { backgroundColor: aurora.surface2 }]}
      >
        <AuroraDateTile date={day.date} height={52} highlighted={day.isToday} weekdayTone={weekdayTone} />
        <View style={styles.copy}>
          <Text style={[styles.name, auroraFont('extrabold'), { color: aurora.text }]}>Descanso</Text>
          <Text style={[styles.focus, auroraFont('medium'), { color: aurora.muted }]}>{restNote}</Text>
        </View>
        <AuroraPill label={status.label} tone={status.tone} />
      </View>
    );
  }

  const showBody = expanded;

  return (
    <View style={[styles.card, frame, { backgroundColor: aurora.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Día ${day.dayNumber}, ${day.name}, ${status.label.toLowerCase()}${day.isToday ? ', hoy' : ''}`}
        accessibilityState={{ expanded: showBody }}
        onPress={onToggle}
        style={({ pressed }) => [styles.header, pressed ? { backgroundColor: aurora.surface2 } : null]}
      >
        <AuroraDateTile date={day.date} height={52} highlighted={day.isToday} weekdayTone={weekdayTone} />
        <View style={styles.copy}>
          <View style={styles.eyebrowRow}>
            <Text style={[styles.eyebrow, auroraFont('extrabold'), { color: aurora.faint }]}>
              Día {day.dayNumber}
              {day.sessionLabel ? ` · ${day.sessionLabel}` : ''}
            </Text>
            {day.isToday ? (
              <LinearGradient colors={blue.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.today}>
                <Text style={[styles.todayText, auroraFont('extrabold'), { color: aurora.onTone }]}>Hoy</Text>
              </LinearGradient>
            ) : null}
          </View>
          <Text numberOfLines={2} style={[styles.name, auroraFont('extrabold'), { color: aurora.text }]}>
            {day.name}
          </Text>
          {day.focus ? (
            <Text numberOfLines={1} style={[styles.focus, auroraFont('medium'), { color: aurora.muted }]}>
              {day.focus}
            </Text>
          ) : null}
          <View style={styles.metaRow}>
            <AuroraPill label={status.label} tone={status.tone} />
            <Text style={[styles.meta, auroraFont('semibold'), { color: aurora.faint }]}>
              {formatCount(day.exerciseCount, 'ejercicio', 'ejercicios')} · {formatCount(day.totalSets, 'serie', 'series')}
            </Text>
          </View>
        </View>
        <Ionicons name={showBody ? 'chevron-up' : 'chevron-down'} size={18} color={aurora.faint} />
      </Pressable>

      {showBody ? (
        <Animated.View entering={FadeIn.duration(240)} style={styles.body}>
          {day.exercises.length > 0 ? (
            <View style={[styles.exercises, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}>
              {day.exercises.map((exercise, index) => (
                <View key={exercise.id} style={styles.exercise}>
                  <View style={[styles.exerciseIndex, { backgroundColor: blue.soft }]}>
                    <Text style={[styles.exerciseIndexText, auroraFont('extrabold'), { color: blue.ink }]}>
                      {index + 1}
                    </Text>
                  </View>
                  <View style={styles.copy}>
                    <Text numberOfLines={2} style={[styles.exerciseName, auroraFont('bold'), { color: aurora.text }]}>
                      {exercise.name}
                    </Text>
                    <Text style={[styles.prescription, auroraFont('medium'), { color: aurora.faint }]}>
                      {exercise.phase === 'main' ? '' : `${getExercisePhaseLabel(exercise.phase)} · `}
                      {exercise.prescription}
                    </Text>
                  </View>
                  {exercise.setTypeLabel ? <AuroraPill label={exercise.setTypeLabel} tone="amber" /> : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.empty, auroraFont('medium'), { color: aurora.faint }]}>
              Sin ejercicios planificados para este día.
            </Text>
          )}

          {day.locked ? (
            <>
              <AuroraButton
                label={day.actionLabel}
                icon="lock-closed"
                variant="soft"
                tone="neutral"
                height={50}
                disabled
                style={styles.action}
              />
              <Text style={[styles.lockedHint, auroraFont('medium'), { color: aurora.muted }]}>
                {pendingSessionName
                  ? `Completa antes tu entrenamiento pendiente: ${pendingSessionName}.`
                  : 'Completa antes tus entrenamientos pendientes.'}
              </Text>
            </>
          ) : (
            <AuroraButton
              label={day.actionLabel}
              icon={ACTION_ICONS[day.actionLabel] ?? 'play'}
              variant={day.status === 'completed' ? 'outline' : 'solid'}
              tone={day.status === 'completed' ? 'neutral' : 'blue'}
              height={50}
              loading={isBusy}
              onPress={onAction}
              style={styles.action}
            />
          )}
        </Animated.View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  restCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    fontVariant: ['tabular-nums'],
  },
  today: {
    height: 18,
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderRadius: 999,
  },
  todayText: {
    fontSize: 10,
    letterSpacing: 0.4,
  },
  name: {
    marginTop: 2,
    fontSize: 16,
    lineHeight: 21,
  },
  focus: {
    marginTop: 1,
    fontSize: 12.5,
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  meta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  body: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  exercises: {
    padding: 4,
    borderRadius: 18,
    borderWidth: 1,
  },
  exercise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  exerciseIndex: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseIndexText: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  exerciseName: {
    fontSize: 14,
    lineHeight: 18,
  },
  prescription: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    fontSize: 13,
    lineHeight: 19,
  },
  action: {
    marginTop: 12,
  },
  lockedHint: {
    marginTop: 8,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
});

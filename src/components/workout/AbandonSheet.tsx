import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, Keyframe, useReducedMotion } from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AbandonReason } from '../../types';
import { formatHoursMinutes } from '../../utils/formatters';
import { AuroraButton, AuroraSheet, type AuroraIconName } from '../aurora';

type ReasonOption = {
  id: AbandonReason;
  label: string;
  description: string;
  icon: AuroraIconName;
};

// The backend's abandon_reason values, in the order the client reads them.
const REASONS: ReasonOption[] = [
  { id: 'time', label: 'Falta de tiempo', description: 'No me alcanzó el tiempo para terminar', icon: 'time-outline' },
  { id: 'injury', label: 'Lesión o dolor', description: 'Sentí molestia o riesgo de lesión', icon: 'bandage-outline' },
  { id: 'fatigue', label: 'Fatiga extrema', description: 'Mi cuerpo necesitaba descanso', icon: 'battery-dead-outline' },
  { id: 'motivation', label: 'Sin motivación', description: 'No me sentía con ganas hoy', icon: 'sad-outline' },
  { id: 'schedule', label: 'Conflicto de agenda', description: 'Surgió algo importante', icon: 'calendar-outline' },
  {
    id: 'other',
    label: 'Otra razón',
    description: 'Cuéntalo en las notas',
    icon: 'ellipsis-horizontal-circle-outline',
  },
];

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

// A notice or a button that appears rises into place.
const RISE = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 8 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: EASE_OUT },
}).duration(350);

// The check of the picked reason pops in.
const POP = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.4 }] },
  70: { opacity: 1, transform: [{ scale: 1.12 }], easing: EASE_OUT },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: EASE_OUT },
}).duration(320);

type AbandonSheetProps = {
  visible: boolean;
  /** The session's name, as its header shows it. */
  sessionName: string;
  doneSets: number;
  totalSets: number;
  /** Seconds since the session started; null when its start is unknown. */
  elapsedSeconds: number | null;
  /** The log is being marked as abandoned: everything waits. */
  saving: boolean;
  /** The last attempt failed. */
  failed: boolean;
  /** «Continuar entrenando» and the veil: back to the session. */
  onClose: () => void;
  onAbandon: (reason: AbandonReason, notes: string) => void;
  /** «Escribirle»: the chat with the coach. */
  onMessageCoach: () => void;
};

/**
 * The step after «Abandonar entrenamiento»: why the client stops. Every set was saved when it was
 * logged and abandoning only closes the log, so the copy says nothing is lost. Notes stay optional;
 * «Abandonar» waits for a reason.
 */
export const AbandonSheet = ({
  visible,
  sessionName,
  doneSets,
  totalSets,
  elapsedSeconds,
  saving,
  failed,
  onClose,
  onAbandon,
  onMessageCoach,
}: AbandonSheetProps) => {
  const aurora = useAurora();
  const reduceMotion = useReducedMotion();
  const [reason, setReason] = useState<AbandonReason | null>(null);
  const [notes, setNotes] = useState('');
  const [notesFocused, setNotesFocused] = useState(false);

  // Each time the step opens it starts with nothing picked.
  useEffect(() => {
    if (visible) {
      setReason(null);
      setNotes('');
    }
  }, [visible]);

  const { blue, rose, slate } = aurora.tones;
  const minutes = elapsedSeconds != null ? Math.max(1, Math.floor(elapsedSeconds / 60)) : null;
  // «Otra razón» points at the notes until something is written there.
  const notesHighlighted = notesFocused || (reason === 'other' && !notes.trim());
  const enter = <T,>(animation: T) => (reduceMotion ? undefined : animation);

  return (
    <AuroraSheet visible={visible} onClose={onClose} dismissable={!saving} accessibilityLabel="Abandonar entrenamiento">
      <ScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text accessibilityRole="header" style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}>
          Abandonar entrenamiento
        </Text>
        <Text style={[styles.text, auroraFont('medium'), { color: aurora.muted }]}>
          <Text style={[auroraFont('bold'), { color: aurora.text }]}>{sessionName}</Text>
          {` · llevas ${doneSets} de ${totalSets} series${minutes != null ? ` en ${formatHoursMinutes(minutes)}` : ''}.`}
          {doneSets > 0 ? ' Lo que ya registraste se queda guardado.' : ''}
        </Text>

        <Text style={[styles.question, auroraFont('extrabold'), { color: aurora.text }]}>
          ¿Por qué abandonas el entrenamiento?
        </Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="¿Por qué abandonas el entrenamiento?" style={styles.grid}>
          {REASONS.map((option) => {
            const selected = reason === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityLabel={`${option.label}. ${option.description}`}
                accessibilityState={{ checked: selected, disabled: saving }}
                disabled={saving}
                onPress={() => setReason(option.id)}
                style={({ pressed }) => [
                  styles.tile,
                  selected
                    ? { backgroundColor: blue.soft, borderColor: blue.tone, boxShadow: `0px 0px 0px 3px ${blue.soft}` }
                    : { backgroundColor: aurora.surface2, borderColor: aurora.border },
                  { opacity: saving ? 0.55 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
                ]}
              >
                <View style={styles.tileTop}>
                  <View
                    style={[
                      styles.badge,
                      selected
                        ? { boxShadow: `0px 8px 16px -10px ${blue.tone}` }
                        : { backgroundColor: slate.soft },
                    ]}
                  >
                    {selected ? (
                      <LinearGradient
                        colors={blue.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[StyleSheet.absoluteFill, styles.badgeFill]}
                      />
                    ) : null}
                    <Ionicons name={option.icon} size={17} color={selected ? aurora.onTone : slate.ink} />
                  </View>
                  {selected ? (
                    <Animated.View entering={enter(POP)} style={styles.mark}>
                      <LinearGradient
                        colors={blue.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[StyleSheet.absoluteFill, styles.markFill]}
                      />
                      <Ionicons name="checkmark" size={13} color={aurora.onTone} />
                    </Animated.View>
                  ) : (
                    <View style={[styles.mark, styles.markEmpty, { borderColor: aurora.borderStrong }]} />
                  )}
                </View>
                <Text style={[styles.tileLabel, auroraFont('extrabold'), { color: aurora.text }]}>{option.label}</Text>
                <Text style={[styles.tileText, auroraFont('medium'), { color: aurora.muted }]}>
                  {option.description}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {reason === 'injury' && !saving ? (
          <Animated.View
            entering={enter(RISE)}
            style={[styles.callout, { backgroundColor: rose.soft, borderColor: rose.line }]}
          >
            <Ionicons name="chatbubble-outline" size={18} color={rose.ink} />
            <Text style={[styles.calloutText, auroraFont('semibold'), { color: aurora.text }]}>
              Si el dolor sigue, cuéntaselo a tu entrenador.
            </Text>
            <AuroraButton
              label="Escribirle"
              variant="outline"
              tone="rose"
              height={44}
              accessibilityLabel="Escribirle a tu entrenador"
              onPress={onMessageCoach}
              style={styles.calloutButton}
            />
          </Animated.View>
        ) : null}

        <Text style={[styles.notesLabel, auroraFont('extrabold'), { color: aurora.text }]}>
          Notas adicionales <Text style={[auroraFont('semibold'), { color: aurora.faint }]}>(opcional)</Text>
        </Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          editable={!saving}
          multiline
          textAlignVertical="top"
          accessibilityLabel="Notas adicionales, opcional"
          placeholder={reason === 'other' ? 'Cuéntanos qué pasó…' : 'Describe más detalles si lo deseas…'}
          placeholderTextColor={aurora.faint}
          onFocus={() => setNotesFocused(true)}
          onBlur={() => setNotesFocused(false)}
          style={[
            styles.notes,
            auroraFont('medium'),
            {
              color: aurora.text,
              backgroundColor: aurora.surface2,
              borderColor: notesHighlighted ? blue.tone : aurora.borderStrong,
              boxShadow: notesHighlighted ? `0px 0px 0px 4px ${blue.soft}` : undefined,
              opacity: saving ? 0.55 : 1,
            },
          ]}
        />

        {failed && !saving ? (
          <Animated.View
            entering={enter(RISE)}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[styles.error, { backgroundColor: rose.soft, borderColor: rose.line }]}
          >
            <Ionicons name="alert-circle-outline" size={18} color={rose.ink} style={styles.errorIcon} />
            <View style={styles.errorCopy}>
              <Text style={[styles.errorTitle, auroraFont('extrabold'), { color: rose.ink }]}>
                No fue posible abandonar el entrenamiento
              </Text>
              <Text style={[styles.errorText, auroraFont('medium'), { color: aurora.muted }]}>
                Revisa tu conexión e inténtalo de nuevo.
              </Text>
            </View>
          </Animated.View>
        ) : null}

        <View style={styles.actions}>
          <AuroraButton
            label="Continuar entrenando"
            variant="soft"
            tone="neutral"
            height={52}
            disabled={saving}
            onPress={onClose}
            style={styles.continue}
          />
          {reason ? (
            <Animated.View entering={enter(RISE)} style={styles.abandon}>
              <AuroraButton
                label={saving ? 'Abandonando…' : 'Abandonar'}
                icon="log-out-outline"
                tone="rose"
                height={52}
                loading={saving}
                onPress={() => onAbandon(reason, notes.trim())}
              />
            </Animated.View>
          ) : (
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel="Abandonar"
              accessibilityHint="Elige un motivo para poder abandonar."
              accessibilityState={{ disabled: true }}
              style={[styles.abandon, styles.locked, { backgroundColor: aurora.surface3, borderColor: aurora.border }]}
            >
              <Ionicons name="log-out-outline" size={17} color={aurora.faint} />
              <Text style={[styles.lockedText, auroraFont('extrabold'), { color: aurora.faint }]}>Abandonar</Text>
            </View>
          )}
        </View>
        {reason ? null : (
          <Text style={[styles.hint, auroraFont('semibold'), { color: aurora.faint }]}>
            Elige un motivo para poder abandonar.
          </Text>
        )}
      </ScrollView>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  title: {
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  text: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 21,
  },
  question: {
    marginTop: 16,
    fontSize: 15,
    lineHeight: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 11,
    borderRadius: 18,
    borderWidth: 1,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeFill: {
    borderRadius: 11,
  },
  mark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markFill: {
    borderRadius: 10,
  },
  markEmpty: {
    borderWidth: 2,
  },
  tileLabel: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 18,
  },
  tileText: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 15,
  },
  callout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    paddingVertical: 8,
    paddingRight: 8,
    paddingLeft: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  calloutText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  calloutButton: {
    flexShrink: 0,
  },
  notesLabel: {
    marginTop: 14,
    fontSize: 13,
    lineHeight: 18,
  },
  notes: {
    height: 60,
    marginTop: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 14,
    lineHeight: 19.5,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorCopy: {
    flex: 1,
    minWidth: 0,
  },
  errorTitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  errorText: {
    marginTop: 2,
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  continue: {
    flex: 1.25,
  },
  abandon: {
    flex: 1,
  },
  locked: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 17,
    borderWidth: 1,
  },
  lockedText: {
    fontSize: 15,
  },
  hint: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AURORA_FITS_TEXT, auroraFont, useAurora } from '../../theme/aurora';
import {
  formatWorkoutMetricValue,
  normalizeWorkoutMetricValue,
  sanitizeWorkoutMetricDraft,
  type WorkoutMetricField,
} from '../../utils/workoutMetricInputs';

type MetricTileProps = {
  /** The target the label carries: «Reps 8–12», «Peso (kg)», «RIR 2». */
  label: string;
  /** A line under the value: the step of the buttons, or what the value means. */
  hint?: string;
  /** The effort tile: tinted label and edge, because it asks for what the client felt. */
  accent?: boolean;
} & (
  | {
      /** A value the client does not log (the heart-rate zone, a percentage of 1RM). */
      text: string;
    }
  | {
      field: WorkoutMetricField;
      /** Changes with the set or segment on screen, so a half-typed value never leaks across. */
      metricId: string;
      value: number | null | undefined;
      step: number;
      /** Read-only in a closed session. */
      editable: boolean;
      /** Saving in progress: the controls wait. */
      disabled?: boolean;
      /** What the buttons adjust, for screen readers: «repeticiones», «peso». */
      noun: string;
      /** How the value reads while it is not being typed: «0:45» for 45 seconds. */
      formatDisplay?: (value: number) => string;
      /** First value of a metric that is still empty. */
      emptySeed?: (delta: number) => number | null;
      onAdjust: (delta: number) => void;
      onCommit: (value: number) => void;
    }
);

const INTEGER_FIELDS: ReadonlySet<WorkoutMetricField> = new Set(['reps', 'contacts', 'seconds', 'calories', 'distance']);

/**
 * One number of a set: its target as the label, the value large, and a pair of buttons to nudge
 * it. The value is also a field, for typing a load straight in.
 */
export const MetricTile = (props: MetricTileProps) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;
  const isStatic = 'text' in props;
  const field = isStatic ? 'reps' : props.field;
  const value = isStatic ? null : props.value;
  const metricId = isStatic ? '' : props.metricId;
  const [draft, setDraft] = useState(() => formatWorkoutMetricValue(field, value));
  const [focused, setFocused] = useState(false);
  const metricIdRef = useRef(metricId);

  useEffect(() => {
    if (metricIdRef.current !== metricId) {
      metricIdRef.current = metricId;
      setDraft(formatWorkoutMetricValue(field, value));
      setFocused(false);
      return;
    }

    if (!focused) {
      setDraft(formatWorkoutMetricValue(field, value));
    }
  }, [field, focused, metricId, value]);

  const onCommit = isStatic ? undefined : props.onCommit;
  const onAdjust = isStatic ? undefined : props.onAdjust;
  const emptySeed = isStatic ? undefined : props.emptySeed;

  const commit = useCallback(() => {
    const normalized = normalizeWorkoutMetricValue(field, draft);
    if (normalized == null) {
      setDraft(formatWorkoutMetricValue(field, value));
      return;
    }

    onCommit?.(normalized);
    setDraft(formatWorkoutMetricValue(field, normalized));
  }, [draft, field, onCommit, value]);

  const adjust = useCallback(
    (delta: number) => {
      const base =
        normalizeWorkoutMetricValue(field, focused ? draft : value) ?? normalizeWorkoutMetricValue(field, value);

      if (base == null) {
        // Nothing logged yet: the first tap lands on the value the target suggests.
        const seeded = emptySeed?.(delta);
        if (seeded != null) {
          onCommit?.(seeded);
          setDraft(formatWorkoutMetricValue(field, seeded));
        }
        return;
      }

      const next = Math.max(0, base + delta);
      if (focused) {
        onCommit?.(next);
      } else {
        onAdjust?.(delta);
      }
      setDraft(formatWorkoutMetricValue(field, next));
    },
    [draft, emptySeed, field, focused, onAdjust, onCommit, value],
  );

  const frame = [
    styles.tile,
    { backgroundColor: aurora.surface2, borderColor: props.accent ? blue.line : aurora.border },
  ];
  const label = (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit={AURORA_FITS_TEXT}
      minimumFontScale={0.85}
      style={[styles.label, auroraFont('bold'), { color: props.accent ? blue.ink : aurora.muted }]}
    >
      {props.label}
    </Text>
  );
  const hint = (
    <Text numberOfLines={1} style={[styles.hint, auroraFont('semibold'), { color: aurora.faint }]}>
      {props.hint ?? ''}
    </Text>
  );

  if (isStatic) {
    return (
      <View accessible accessibilityLabel={`${props.label}: ${props.text}`} style={frame}>
        {label}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit={AURORA_FITS_TEXT}
          minimumFontScale={0.6}
          style={[styles.value, auroraFont('extrabold'), { color: aurora.text }]}
        >
          {props.text}
        </Text>
        {hint}
      </View>
    );
  }

  const numeric = normalizeWorkoutMetricValue(field, value);
  const isEmpty = numeric == null;
  const display = !focused && props.formatDisplay && !isEmpty ? props.formatDisplay(numeric) : draft;
  const locked = props.disabled ?? false;

  if (!props.editable) {
    return (
      <View accessible accessibilityLabel={`${props.label}: ${isEmpty ? 'sin registrar' : display}`} style={frame}>
        {label}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit={AURORA_FITS_TEXT}
          minimumFontScale={0.6}
          style={[styles.value, auroraFont('extrabold'), { color: isEmpty ? aurora.faint : aurora.text }]}
        >
          {isEmpty ? '—' : display}
        </Text>
        {hint}
      </View>
    );
  }

  return (
    <View style={frame}>
      {label}
      <TextInput
        value={display}
        onChangeText={(next) => setDraft(sanitizeWorkoutMetricDraft(field, next))}
        onFocus={() => {
          setDraft(formatWorkoutMetricValue(field, value));
          setFocused(true);
        }}
        onBlur={() => {
          commit();
          setFocused(false);
        }}
        onSubmitEditing={() => {
          commit();
          setFocused(false);
        }}
        keyboardType={INTEGER_FIELDS.has(field) ? 'number-pad' : 'decimal-pad'}
        returnKeyType="done"
        editable={!locked}
        selectTextOnFocus
        placeholder="—"
        placeholderTextColor={aurora.faint}
        accessibilityLabel={props.label}
        style={[styles.value, styles.input, auroraFont('extrabold'), { color: aurora.text }]}
      />
      {hint}
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menos ${props.noun}`}
          disabled={locked}
          onPress={() => adjust(-props.step)}
          style={({ pressed }) => [
            styles.button,
            {
              backgroundColor: aurora.surface,
              borderWidth: 1,
              borderColor: aurora.borderStrong,
              opacity: locked ? 0.5 : 1,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
          ]}
        >
          <Ionicons name="remove" size={18} color={aurora.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Más ${props.noun}`}
          disabled={locked}
          onPress={() => adjust(props.step)}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: blue.soft, opacity: locked ? 0.5 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
          ]}
        >
          <Ionicons name="add" size={18} color={blue.ink} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingTop: 10,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  label: {
    fontSize: 11.5,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  value: {
    alignSelf: 'stretch',
    marginTop: 6,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  input: {
    height: 32,
    padding: 0,
  },
  hint: {
    minHeight: 15,
    marginTop: 1,
    fontSize: 10.5,
    lineHeight: 15,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: 6,
    marginTop: 8,
  },
  button: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

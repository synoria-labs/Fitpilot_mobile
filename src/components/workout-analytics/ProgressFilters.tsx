import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WORKOUT_ANALYTICS_RANGE_OPTIONS } from '../../constants/workoutAnalytics';
import { auroraFont, auroraType, useAurora } from '../../theme/aurora';
import type { WorkoutAnalyticsRange, WorkoutAnalyticsScopeKind } from '../../types';
import { getWorkoutAnalyticsRangeOption } from '../../utils/workoutAnalytics';
import { AuroraButton, AuroraIconButton, AuroraSectionLabel, AuroraSheet } from '../aurora';

const PLAN_SCOPES: { id: Exclude<WorkoutAnalyticsScopeKind, 'range'>; label: string; hint: string }[] = [
  { id: 'microcycle', label: 'Microciclo', hint: 'Una semana del plan' },
  { id: 'mesocycle', label: 'Bloque', hint: 'Un bloque completo' },
  { id: 'program', label: 'Programa', hint: 'Todo el programa' },
];

/**
 * El botón del periodo y la píldora del programa. Las opciones de experto (microciclo, bloque,
 * programa) viven en la hoja que abren, no en la pantalla.
 */
export function ProgressFilters({
  range,
  scope,
  scopeLabel,
  programName,
  onRangeChange,
  onScopeChange,
}: {
  range: WorkoutAnalyticsRange;
  scope: WorkoutAnalyticsScopeKind;
  scopeLabel?: string | null;
  programName?: string | null;
  onRangeChange: (range: WorkoutAnalyticsRange) => void;
  onScopeChange: (scope: WorkoutAnalyticsScopeKind) => void;
}) {
  const aurora = useAurora();
  const [open, setOpen] = useState(false);
  const blue = aurora.tones.blue;
  const periodLabel = scope === 'range' ? getWorkoutAnalyticsRangeOption(range).longLabel : scopeLabel || 'Tu plan';
  const close = () => setOpen(false);

  return (
    <>
      <View style={styles.row}>
        <Pressable
          testID="progress-period-filter"
          accessibilityRole="button"
          accessibilityLabel={`Periodo: ${periodLabel}. Cambiar periodo`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.period,
            {
              backgroundColor: aurora.surface,
              borderColor: aurora.borderStrong,
              boxShadow: aurora.shadow,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Ionicons name="calendar-outline" size={16} color={blue.tone} />
          <Text numberOfLines={1} style={[styles.periodLabel, auroraFont('bold'), { color: aurora.text }]}>
            {periodLabel}
          </Text>
          <Ionicons name="chevron-down" size={15} color={aurora.faint} />
        </Pressable>
        {programName ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Programa ${programName}. Ver opciones del plan`}
            onPress={() => setOpen(true)}
            style={[styles.program, { backgroundColor: blue.soft }]}
          >
            <Text numberOfLines={1} style={[styles.programLabel, auroraFont('bold'), { color: blue.ink }]}>
              {programName}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <AuroraSheet visible={open} onClose={close} maxHeightRatio={0.86} accessibilityLabel="Periodo de progreso">
        <View style={styles.sheetHeader}>
          <Text accessibilityRole="header" style={[styles.sheetTitle, auroraFont('extrabold'), { color: aurora.text }]}>
            Periodo de progreso
          </Text>
          <AuroraIconButton icon="close" accessibilityLabel="Cerrar" onPress={close} />
        </View>

        <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
          <AuroraSectionLabel style={styles.sectionLabel}>Por periodo</AuroraSectionLabel>
          <View accessibilityRole="radiogroup" accessibilityLabel="Por periodo" style={styles.periodGrid}>
            {WORKOUT_ANALYTICS_RANGE_OPTIONS.map((option) => {
              const selected = scope === 'range' && range === option.value;
              return (
                <AuroraButton
                  key={option.value}
                  choice
                  // Los periodos por semanas van de dos en dos; «Todo el historial» ocupa su fila.
                  label={option.weeks ? `${option.weeks} semanas` : option.longLabel}
                  accessibilityLabel={option.longLabel}
                  variant={selected ? 'solid' : 'outline'}
                  tone={selected ? 'blue' : 'neutral'}
                  height={48}
                  onPress={() => {
                    onRangeChange(option.value);
                    onScopeChange('range');
                    close();
                  }}
                  style={option.weeks ? styles.periodOption : styles.periodOptionWide}
                />
              );
            })}
          </View>

          <AuroraSectionLabel style={styles.sectionLabel}>Explorar tu plan</AuroraSectionLabel>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Explorar tu plan"
            style={[styles.planList, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
          >
            {PLAN_SCOPES.map((item, index) => {
              const selected = scope === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${item.label}. ${item.hint}`}
                  onPress={() => {
                    onScopeChange(item.id);
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.planOption,
                    {
                      borderBottomColor: aurora.border,
                      borderBottomWidth: index === PLAN_SCOPES.length - 1 ? 0 : 1,
                    },
                    pressed ? { backgroundColor: aurora.surface3 } : null,
                  ]}
                >
                  <View style={styles.planCopy}>
                    <Text style={[styles.planLabel, auroraFont('bold'), { color: aurora.text }]}>{item.label}</Text>
                    <Text style={[auroraType.caption, styles.planHint, { color: aurora.faint }]}>{item.hint}</Text>
                  </View>
                  <View style={[styles.radio, { borderColor: selected ? blue.tone : aurora.borderStrong }]}>
                    {selected ? <View style={[styles.radioDot, { backgroundColor: blue.tone }]} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </AuroraSheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  period: {
    flexDirection: 'row',
    alignItems: 'center',
    // El periodo se lee entero; el nombre del programa es el que se recorta.
    flexShrink: 0,
    maxWidth: '72%',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  periodLabel: {
    flexShrink: 1,
    fontSize: 13.5,
  },
  program: {
    flexShrink: 1,
    minWidth: 0,
    height: 32,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  programLabel: {
    fontSize: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  sheetTitle: {
    flex: 1,
    fontSize: 20,
    lineHeight: 25,
  },
  sheetBody: {
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  sectionLabel: {
    marginTop: 16,
    marginBottom: 8,
    marginHorizontal: 2,
  },
  periodGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  periodOption: {
    alignSelf: 'auto',
    flexGrow: 1,
    flexBasis: '45%',
  },
  periodOptionWide: {
    alignSelf: 'auto',
    flexBasis: '100%',
  },
  planList: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  planCopy: {
    flex: 1,
    minWidth: 0,
  },
  planLabel: {
    fontSize: 15,
    lineHeight: 20,
  },
  planHint: {
    marginTop: 1,
    fontSize: 12.5,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});

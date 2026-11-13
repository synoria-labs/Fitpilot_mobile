import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { auroraFont, getRepRangeColor, useAurora } from '../../theme/aurora';
import type { RepRangeBucket } from '../../types';
import {
  RepRangeDraft,
  buildNextRepRangeDraft,
  buildRepRangeDraftLabel,
  cloneRepRangeDrafts,
  draftsToRepRanges,
  getRepRangeDraftSpan,
  validateRepRangeDrafts,
} from '../../utils/workoutAnalytics';
import {
  AuroraButton,
  AuroraSectionLabel,
  AuroraSheet,
  AuroraSheetHeader,
  IconBadge,
} from '../aurora';

interface RepRangeEditorModalProps {
  visible: boolean;
  repRanges: RepRangeBucket[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (repRanges: RepRangeBucket[]) => Promise<void>;
}

type DraftField = 'minReps' | 'maxReps';

const MIN_RANGES = 2;
const MAX_RANGES = 6;
// The preview bar ends at 20 reps; whatever comes after shares its last stretch.
const SCALE_MAX = 20;
const SCALE_TICKS = [1, 5, 10, 15, 20] as const;

const RepField = ({
  label,
  value,
  placeholder,
  editable,
  accessibilityLabel,
  onChangeText,
}: {
  label: string;
  value: string;
  placeholder: string;
  editable: boolean;
  accessibilityLabel: string;
  onChangeText: (value: string) => void;
}) => {
  const aurora = useAurora();
  const [focused, setFocused] = useState(false);
  const blue = aurora.tones.blue;

  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, auroraFont('bold'), { color: aurora.faint }]}>{label}</Text>
      <View
        style={[
          styles.field,
          {
            backgroundColor: aurora.surface,
            borderColor: focused ? blue.tone : aurora.borderStrong,
            boxShadow: focused ? `0px 0px 0px 4px ${blue.soft}` : undefined,
          },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={editable}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={3}
          selectTextOnFocus
          placeholder={placeholder}
          placeholderTextColor={aurora.faint}
          accessibilityLabel={accessibilityLabel}
          style={[styles.fieldInput, auroraFont('extrabold'), { color: aurora.text }]}
        />
      </View>
    </View>
  );
};

/** Hoja para repartir las repeticiones en rangos; cada rango toma su color según su posición. */
export const RepRangeEditorModal: React.FC<RepRangeEditorModalProps> = ({
  visible,
  repRanges,
  isSaving,
  onClose,
  onSave,
}) => {
  const aurora = useAurora();
  const [drafts, setDrafts] = useState<RepRangeDraft[]>(() => cloneRepRangeDrafts(repRanges));
  const [scaleWidth, setScaleWidth] = useState(0);

  useEffect(() => {
    if (visible) {
      setDrafts(cloneRepRangeDrafts(repRanges));
    }
  }, [repRanges, visible]);

  const validationError = useMemo(() => validateRepRangeDrafts(drafts), [drafts]);
  const canRemove = drafts.length > MIN_RANGES;
  const canAdd = drafts.length < MAX_RANGES;
  const rose = aurora.tones.rose;

  const handleChangeDraft = (index: number, field: DraftField, value: string) => {
    const sanitizedValue = value.replace(/[^\d]/g, '');
    setDrafts((currentDrafts) =>
      currentDrafts.map((draft, draftIndex) =>
        draftIndex === index ? { ...draft, [field]: sanitizedValue } : draft,
      ),
    );
  };

  const handleSave = async () => {
    if (validationError || isSaving) {
      return;
    }

    await onSave(draftsToRepRanges(drafts));
  };

  return (
    <AuroraSheet visible={visible} onClose={onClose} topInset={88} dismissable={!isSaving} accessibilityLabel="Editar rangos">
      <AuroraSheetHeader
        title="Editar rangos"
        subtitle="Ajusta los rangos de repeticiones que alimentan tus gráficas de carga."
        onClose={onClose}
        leading={<IconBadge icon="options-outline" tone="blue" variant="solid" size={44} />}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.scaleCard, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}>
          <AuroraSectionLabel>Así se reparten tus reps</AuroraSectionLabel>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onLayout={(event) => setScaleWidth(event.nativeEvent.layout.width)}
            style={styles.scaleBar}
          >
            {drafts.map((draft, index) => (
              <Animated.View
                key={`${draft.id}-${index}`}
                layout={LinearTransition.duration(300)}
                style={{ flex: getRepRangeDraftSpan(draft, SCALE_MAX), backgroundColor: getRepRangeColor(aurora, index) }}
              />
            ))}
          </View>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.scaleTicks}>
            {scaleWidth > 0
              ? SCALE_TICKS.map((tick) => {
                  const isFirst = tick === 1;
                  const isLast = tick === SCALE_MAX;
                  const center = ((tick - 0.5) / SCALE_MAX) * scaleWidth;
                  return (
                    <Text
                      key={tick}
                      style={[
                        styles.scaleTick,
                        auroraFont('bold'),
                        { color: aurora.faint },
                        isFirst
                          ? styles.scaleTickFirst
                          : isLast
                            ? styles.scaleTickLast
                            : { left: center - 16 },
                      ]}
                    >
                      {isLast ? `${tick}+` : tick}
                    </Text>
                  );
                })
              : null}
          </View>
        </View>

        <View style={styles.rows}>
          {drafts.map((draft, index) => {
            const label = buildRepRangeDraftLabel(draft);
            const isLast = index === drafts.length - 1;

            return (
              <View
                key={`${draft.id}-${index}`}
                style={[styles.row, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
              >
                <View style={[styles.swatch, { backgroundColor: getRepRangeColor(aurora, index) }]} />
                <View style={styles.rowBody}>
                  <Text style={[styles.rowLabel, auroraFont('extrabold'), { color: aurora.text }]}>{label}</Text>
                  <View style={styles.fields}>
                    <RepField
                      label="Mín."
                      value={draft.minReps}
                      placeholder="1"
                      editable={!isSaving}
                      accessibilityLabel={`Mínimo de repeticiones del rango ${index + 1}`}
                      onChangeText={(value) => handleChangeDraft(index, 'minReps', value)}
                    />
                    <RepField
                      label="Máx."
                      value={draft.maxReps}
                      placeholder={isLast ? 'Abierto' : '5'}
                      editable={!isSaving}
                      accessibilityLabel={`Máximo de repeticiones del rango ${index + 1}`}
                      onChangeText={(value) => handleChangeDraft(index, 'maxReps', value)}
                    />
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar el rango ${label}`}
                  accessibilityState={{ disabled: !canRemove }}
                  disabled={!canRemove || isSaving}
                  onPress={() => setDrafts((current) => current.filter((_, draftIndex) => draftIndex !== index))}
                  style={({ pressed }) => [styles.remove, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
                >
                  <Ionicons name="trash-outline" size={18} color={canRemove ? rose.ink : aurora.borderStrong} />
                </Pressable>
              </View>
            );
          })}
        </View>

        <AuroraButton
          label={canAdd ? 'Agregar rango' : `Máximo ${MAX_RANGES} rangos`}
          icon="add"
          variant="outline"
          tone={canAdd ? 'blue' : 'neutral'}
          dashed
          height={50}
          disabled={!canAdd || isSaving}
          onPress={() => setDrafts((current) => buildNextRepRangeDraft(current))}
          style={styles.add}
        />

        {validationError ? (
          <View
            accessibilityRole="alert"
            style={[styles.error, { backgroundColor: rose.soft, borderColor: rose.line }]}
          >
            <Ionicons name="alert-circle-outline" size={16} color={rose.ink} style={styles.errorIcon} />
            <Text style={[styles.errorText, auroraFont('bold'), { color: rose.ink }]}>{validationError}</Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: aurora.border }]}>
        <AuroraButton
          label="Cancelar"
          variant="outline"
          tone="neutral"
          disabled={isSaving}
          onPress={onClose}
          style={styles.cancel}
        />
        <AuroraButton
          label={isSaving ? 'Guardando…' : 'Guardar'}
          loading={isSaving}
          disabled={!!validationError}
          onPress={() => void handleSave()}
          style={styles.save}
        />
      </View>
    </AuroraSheet>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 18,
    paddingTop: 16,
  },
  scaleCard: {
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  scaleBar: {
    flexDirection: 'row',
    gap: 3,
    height: 14,
    marginTop: 12,
    borderRadius: 7,
    overflow: 'hidden',
  },
  scaleTicks: {
    height: 16,
    marginTop: 6,
  },
  scaleTick: {
    position: 'absolute',
    top: 0,
    width: 32,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  scaleTickFirst: {
    left: 0,
    textAlign: 'left',
  },
  scaleTickLast: {
    right: 0,
    textAlign: 'right',
  },
  rows: {
    gap: 8,
    marginTop: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  swatch: {
    width: 12,
    alignSelf: 'stretch',
    borderRadius: 6,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  fields: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  fieldGroup: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    lineHeight: 15,
  },
  field: {
    height: 44,
    marginTop: 4,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 13,
    borderWidth: 1,
  },
  fieldInput: {
    paddingVertical: 0,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  remove: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  add: {
    marginTop: 10,
  },
  error: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  errorIcon: {
    marginTop: 1,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderTopWidth: 1,
  },
  cancel: {
    flex: 1,
    alignSelf: 'auto',
  },
  save: {
    flex: 1.4,
    alignSelf: 'auto',
  },
});

export default RepRangeEditorModal;

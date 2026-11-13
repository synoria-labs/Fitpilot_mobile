import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';
import { AuroraButton, AuroraSheet } from '../aurora';

export type SessionSheetKind = 'exit' | 'finish';

export type SessionSheetStat = {
  label: string;
  value: string;
};

type SessionSheetProps = {
  /** Which question is asked; null keeps the sheet closed. */
  kind: SessionSheetKind | null;
  /** Where the session stands: sets, exercises and time. */
  stats: SessionSheetStat[];
  /** The answer being carried out, so its button waits and the others hold. */
  busy?: 'finish' | 'abandon' | null;
  onClose: () => void;
  /** Leaves the session open to come back to it later. */
  onSaveAndExit: () => void;
  onAbandon: () => void;
  onFinish: () => void;
};

const COPY: Record<SessionSheetKind, { title: string; text: string; cancel: string }> = {
  exit: {
    title: 'Salir del entrenamiento',
    text: '¿Quieres guardar tu progreso y salir, o abandonar el entrenamiento?',
    cancel: 'Cancelar',
  },
  finish: {
    title: 'Finalizar entrenamiento',
    text: '¿Quieres finalizar el entrenamiento? Tu entrenador verá lo que registraste.',
    cancel: 'Seguir entrenando',
  },
};

/** Hoja que pregunta antes de salir de una sesión en curso o de darla por terminada. */
export const SessionSheet = ({
  kind,
  stats,
  busy = null,
  onClose,
  onSaveAndExit,
  onAbandon,
  onFinish,
}: SessionSheetProps) => {
  const aurora = useAurora();
  // The last question stays on the sheet while it closes.
  const lastKind = useRef<SessionSheetKind>(kind ?? 'exit');
  if (kind) {
    lastKind.current = kind;
  }
  const shownKind = kind ?? lastKind.current;
  const copy = COPY[shownKind];
  const isBusy = busy != null;

  return (
    <AuroraSheet visible={kind != null} onClose={onClose} dismissable={!isBusy} accessibilityLabel={copy.title}>
      <View style={styles.content}>
        <Text accessibilityRole="header" style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}>
          {copy.title}
        </Text>
        <Text style={[styles.text, auroraFont('medium'), { color: aurora.muted }]}>{copy.text}</Text>

        <View style={styles.stats}>
          {stats.map((stat) => (
            <View
              key={stat.label}
              accessible
              accessibilityLabel={`${stat.label}: ${stat.value}`}
              style={[styles.stat, { backgroundColor: aurora.surface2, borderColor: aurora.border }]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={[styles.statValue, auroraFont('extrabold'), { color: aurora.text }]}
              >
                {stat.value}
              </Text>
              <Text numberOfLines={1} style={[styles.statLabel, auroraFont('semibold'), { color: aurora.faint }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>

        {shownKind === 'finish' ? (
          <AuroraButton
            label="Finalizar"
            icon="checkmark"
            height={54}
            loading={busy === 'finish'}
            onPress={onFinish}
            style={styles.primary}
          />
        ) : (
          <>
            <AuroraButton
              label="Guardar y salir"
              icon="save-outline"
              height={54}
              disabled={isBusy}
              onPress={onSaveAndExit}
              style={styles.primary}
            />
            <AuroraButton
              label="Abandonar entrenamiento"
              icon="flag-outline"
              variant="soft"
              tone="rose"
              height={50}
              loading={busy === 'abandon'}
              onPress={onAbandon}
              style={styles.secondary}
            />
          </>
        )}
        <AuroraButton
          label={copy.cancel}
          variant="ghost"
          tone="neutral"
          height={48}
          disabled={isBusy}
          onPress={onClose}
          style={styles.cancel}
        />
      </View>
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
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  statValue: {
    fontSize: 18,
    lineHeight: 23,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
  },
  primary: {
    marginTop: 18,
  },
  secondary: {
    marginTop: 10,
  },
  cancel: {
    marginTop: 8,
  },
});

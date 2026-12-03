import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { AuroraRing } from './AuroraRing';

type ReadinessRingProps = {
  /** 0–100, or null when there is no score yet. */
  score: number | null;
  tone: AuroraTone;
  size?: number;
  stroke?: number;
  /** Text inside the ring; defaults to the rounded score. */
  label?: string;
};

/** A score as a ring that fills on appear, drawn in its tone's gradient. */
export const ReadinessRing = ({ score, tone, size = 64, stroke = 6, label }: ReadinessRingProps) => {
  const aurora = useAurora();
  const colors = aurora.tones[tone];

  return (
    <AuroraRing
      progress={score == null ? null : score / 100}
      size={size}
      stroke={stroke}
      colors={[colors.tone, colors.tone2]}
      trackColor={aurora.surface3}
      fillOnAppear
    >
      <Text
        style={[
          auroraFont('extrabold'),
          styles.value,
          { fontSize: Math.round(size * 0.3), color: score == null ? aurora.faint : aurora.text },
        ]}
      >
        {label ?? (score == null ? '—' : Math.round(score))}
      </Text>
    </AuroraRing>
  );
};

const styles = StyleSheet.create({
  value: {
    fontVariant: ['tabular-nums'],
  },
});

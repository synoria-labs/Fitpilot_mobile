import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Sparkline } from '../../aurora';
import { auroraFont, auroraType, useAurora } from '../../../theme/aurora';
import { getTodayDateKey } from '../../../utils/date';
import {
  describeAiAssistantCardDate,
  describeAiAssistantHealthRange,
  formatAiAssistantHealthValue,
} from '../../../utils/aiAssistantParts';
import type { HealthTrendPropsV1 } from '../../../types/aiAssistantUi';
import { AiAssistantCardShell } from './AiAssistantCardShell';

type Props = { props: HealthTrendPropsV1; summary: string };

/**
 * health_trend@1: one metric from Apple Health or Health Connect, as its
 * daily average and a line. Opens Salud conectada, where the client sees
 * the rest of their synced data.
 */
export const HealthTrendCard: React.FC<Props> = ({ props, summary }) => {
  const aurora = useAurora();
  const [width, setWidth] = useState(0);
  const today = getTodayDateKey();
  const last = props.points[props.points.length - 1];

  return (
    <AiAssistantCardShell
      title={props.label}
      dateLabel={describeAiAssistantHealthRange(props.range)}
      accessibilityLabel={summary}
      accessibilityHint="Abre Salud conectada"
      onPress={() => router.push('/profile/connected-health')}
    >
      <View style={styles.numbers}>
        <Text style={[auroraType.headline, { color: aurora.text }]}>
          {formatAiAssistantHealthValue(props.average, props.unit)}
        </Text>
        <Text style={[styles.caption, { color: aurora.muted }]}>promedio al día</Text>
      </View>
      {props.points.length > 1 ? (
        <View onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}>
          <Sparkline
            values={props.points.map((point) => point.value)}
            color={aurora.tones.emerald.tone}
            width={width}
            height={52}
            showFlat
          />
        </View>
      ) : null}
      <View style={styles.axis}>
        <Text style={[styles.meta, { color: aurora.muted }]}>
          {props.days_with_data} de {props.days} días con datos
        </Text>
        <Text style={[styles.meta, { color: aurora.muted }]}>
          {describeAiAssistantCardDate(last.date, today)} ·{' '}
          {formatAiAssistantHealthValue(last.value, props.unit)}
        </Text>
      </View>
    </AiAssistantCardShell>
  );
};

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  caption: { ...auroraFont('medium'), fontSize: 13 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { ...auroraFont('medium'), fontSize: 12.5 },
});

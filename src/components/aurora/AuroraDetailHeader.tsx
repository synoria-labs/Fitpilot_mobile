import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora, type AuroraTone } from '../../theme/aurora';
import { AuroraIconButton } from './AuroraButton';
import { PingDot } from './AuroraPulse';

type AuroraDetailHeaderProps = {
  title: string;
  /** The small line above the title: where this screen belongs or what state it is in. */
  eyebrow?: string;
  subtitle?: string | null;
  tone?: AuroraTone;
  /** A dot before the eyebrow; `live` makes it ping. */
  status?: 'live' | 'still';
  onBack: () => void;
  backLabel?: string;
  /** Sits at the far end, level with the title. */
  accessory?: React.ReactNode;
  titleSize?: number;
  /** `center` lines the back button and the accessory up with the middle of the text. */
  align?: 'start' | 'center';
};

/** Header of a screen you arrive at from a tab: a glass back button, eyebrow, title and one line. */
export const AuroraDetailHeader = ({
  title,
  eyebrow,
  subtitle,
  tone = 'blue',
  status,
  onBack,
  backLabel = 'Volver',
  accessory,
  titleSize = 25,
  align = 'start',
}: AuroraDetailHeaderProps) => {
  const aurora = useAurora();
  const ink = aurora.tones[tone].ink;

  return (
    <View style={[styles.header, align === 'center' ? styles.centered : null]}>
      <AuroraIconButton variant="glass" icon="arrow-back" iconSize={20} accessibilityLabel={backLabel} onPress={onBack} />
      <View style={styles.copy}>
        {eyebrow ? (
          <View style={styles.eyebrowRow}>
            {status ? <PingDot color={ink} live={status === 'live'} /> : null}
            <Text numberOfLines={1} style={[styles.eyebrow, auroraFont('extrabold'), { color: ink }]}>
              {eyebrow}
            </Text>
          </View>
        ) : null}
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[
            styles.title,
            auroraFont('extrabold'),
            { color: aurora.text, fontSize: titleSize, lineHeight: Math.round(titleSize * 1.16) },
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, auroraFont('medium'), { color: aurora.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {accessory}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingTop: 18,
  },
  centered: {
    alignItems: 'center',
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eyebrow: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  title: {
    marginTop: 3,
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
});

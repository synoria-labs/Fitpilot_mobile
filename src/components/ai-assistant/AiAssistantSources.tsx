import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { auroraFont, useAurora } from '../../theme/aurora';
import type { AiAssistantSourceV1 } from '../../types/aiAssistantUi';
import {
  aiAssistantSourceAuthors,
  aiAssistantSourceSiteName,
} from '../../utils/aiAssistantReferences';
import { AiAssistantSourceIcon } from './AiAssistantSourceIcon';

type Props = {
  sources: AiAssistantSourceV1[];
  /** What followed the references, usually the reminder to see a professional. */
  note: string | null;
  /** True when nothing sits above the list, so it needs no space above. */
  flush?: boolean;
};

const openSource = (url: string | null) => {
  if (url) void Linking.openURL(url);
};

/**
 * The answer's sources under its text, as a list with a hairline between
 * rows: the site's icon, the title and who wrote it, and the number the text
 * cites. A verified one opens its article; one that could not be checked
 * shows as the model wrote it, marked as such.
 */
export const AiAssistantSources: React.FC<Props> = ({ sources, note, flush = false }) => {
  const aurora = useAurora();
  const blue = aurora.tones.blue;

  return (
    <View style={[styles.wrap, flush && styles.flush]} accessibilityLabel="Fuentes">
      <Text style={[styles.label, { color: aurora.muted }]}>Fuentes</Text>
      {sources.map((source, index) => {
        const meta = [aiAssistantSourceAuthors(source.authors), source.journal, source.year]
          .filter(Boolean)
          .join(' · ');
        const site = aiAssistantSourceSiteName(source);
        const lines = [
          { borderTopColor: aurora.border },
          index === sources.length - 1
            ? [styles.last, { borderBottomColor: aurora.border }]
            : null,
        ];
        const number = (
          <Text style={[styles.number, { color: source.verified ? blue.ink : aurora.muted }]}>
            {source.n}
          </Text>
        );

        if (!source.verified) {
          return (
            <View key={source.n} style={[styles.row, lines]}>
              <AiAssistantSourceIcon source={source} size={20} />
              <View style={styles.body}>
                <Text selectable style={[styles.citation, { color: aurora.muted }]}>
                  {source.citation}
                </Text>
                <Text style={[styles.unverified, { color: aurora.tones.amber.ink }]}>
                  Sin verificar
                </Text>
              </View>
              {number}
            </View>
          );
        }

        return (
          <Pressable
            key={source.n}
            onPress={() => openSource(source.url)}
            style={({ pressed }) => [
              styles.row,
              lines,
              pressed ? { backgroundColor: blue.soft } : null,
            ]}
            accessibilityRole="link"
            accessibilityLabel={`Fuente ${source.n}: ${source.title ?? source.citation}`}
            accessibilityHint="Abre el artículo en el navegador"
          >
            <AiAssistantSourceIcon source={source} size={20} />
            <View style={styles.body}>
              <Text numberOfLines={1} style={[styles.title, { color: aurora.text }]}>
                {source.title}
              </Text>
              {meta || site ? (
                <Text numberOfLines={1} style={[styles.meta, { color: aurora.muted }]}>
                  {meta || site}
                </Text>
              ) : null}
            </View>
            {number}
          </Pressable>
        );
      })}
      {note ? (
        <Text selectable style={[styles.note, { color: aurora.muted }]}>
          {note}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginTop: 12 },
  flush: { marginTop: 0 },
  label: { ...auroraFont('bold'), fontSize: 12, lineHeight: 16, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  last: { borderBottomWidth: StyleSheet.hairlineWidth },
  body: { flex: 1, minWidth: 0 },
  title: { ...auroraFont('bold'), fontSize: 13, lineHeight: 17 },
  meta: { ...auroraFont('semibold'), fontSize: 11.5, lineHeight: 15 },
  number: { ...auroraFont('extrabold'), fontSize: 11 },
  citation: { ...auroraFont('medium'), fontSize: 12.5, lineHeight: 17 },
  unverified: { ...auroraFont('semibold'), fontSize: 11, marginTop: 2 },
  note: {
    ...auroraFont('medium'),
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 8,
  },
});

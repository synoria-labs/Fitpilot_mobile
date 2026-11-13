import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { auroraFont } from '../../theme/aurora';
import { AuroraIconButton, AuroraSheet, type AuroraIconName } from '../aurora';

/** Surface of the players: night in both themes, so the picture is all that glows. */
export const PLAYER_NIGHT = '#05080f';
export const PLAYER_INK = '#eef3fb';
export const PLAYER_MUTED = '#b8c4d6';
export const PLAYER_FAINT = '#8796ab';

type PlayerSheetProps = {
  visible: boolean;
  title: string;
  /** Sits before the title: what is playing, or where it comes from. */
  leading: React.ReactNode;
  /** The button beside «close»: full screen, or open elsewhere. */
  action: { icon: AuroraIconName; label: string; onPress: () => void };
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

/** The night sheet both players share: grabber, title row with two buttons and the picture. */
export const PlayerSheet = ({ visible, title, leading, action, onClose, style, children }: PlayerSheetProps) => (
  <AuroraSheet
    visible={visible}
    onClose={onClose}
    backgroundColor={PLAYER_NIGHT}
    grabberColor="rgba(255, 255, 255, 0.22)"
    maxHeightRatio={1}
    supportedOrientations={['portrait', 'landscape']}
    accessibilityLabel={title}
    style={style}
  >
    <View style={styles.header}>
      {leading}
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, auroraFont('extrabold')]}>
        {title}
      </Text>
      <AuroraIconButton variant="onDark" icon={action.icon} accessibilityLabel={action.label} onPress={action.onPress} />
      <AuroraIconButton variant="onDark" icon="close" iconSize={20} accessibilityLabel="Cerrar" onPress={onClose} />
    </View>
    {children}
  </AuroraSheet>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    paddingLeft: 18,
    paddingRight: 10,
    paddingBottom: 12,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: PLAYER_INK,
  },
});

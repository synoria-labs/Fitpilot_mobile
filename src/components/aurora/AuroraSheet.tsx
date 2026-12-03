import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeIn, Keyframe, useReducedMotion } from 'react-native-reanimated';
import { auroraFont, useAurora } from '../../theme/aurora';
import { AuroraIconButton } from './AuroraButton';

/** Veil the Aurora sheets and dialogs lay over the screen behind them. */
export const AURORA_SCRIM = 'rgba(6, 12, 24, 0.5)';

/**
 * Wait between closing one modal and opening the next, or leaving the screen: iOS drops a modal
 * presented while another one is still closing.
 */
export const AURORA_SHEET_HANDOFF_MS = 320;

/** Runs a step once the modal that is closing has gone; a newer step replaces a pending one. */
export const useSheetHandoff = () => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const after = useCallback(
    (step: () => void) => {
      cancel();
      timer.current = setTimeout(() => {
        timer.current = null;
        step();
      }, AURORA_SHEET_HANDOFF_MS);
    },
    [cancel],
  );

  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ after, cancel }), [after, cancel]);
};

// The boards' «sheet» keyframes: a 40 px rise while it fades in. It moves by transform only: an
// entering slide that animates the layout position (SlideInDown) lands one status bar too high
// inside an Android modal drawn under the status bar.
const SHEET_ENTERING = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 40 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: Easing.bezier(0.22, 1, 0.36, 1) },
}).duration(450);

type AuroraSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Height from the top of the screen that stays uncovered; the sheet fills the rest. */
  topInset?: number;
  /** Ceiling of a sheet that hugs its content, as a share of the screen. */
  maxHeightRatio?: number;
  /** A night sheet (the players) keeps its own surface in both themes. */
  backgroundColor?: string;
  grabberColor?: string;
  /** A sheet that must be answered ignores the veil and the back button. */
  dismissable?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Screen readers announce the sheet with this when it opens. */
  accessibilityLabel?: string;
  supportedOrientations?: React.ComponentProps<typeof Modal>['supportedOrientations'];
};

/**
 * Bottom sheet of the Aurora screens: a veil over the screen, a surface that rises from the bottom
 * with rounded shoulders and a grabber. It keeps its content above the keyboard and the home bar.
 */
export const AuroraSheet = ({
  visible,
  onClose,
  children,
  topInset,
  maxHeightRatio = 0.9,
  backgroundColor,
  grabberColor,
  dismissable = true,
  style,
  accessibilityLabel,
  supportedOrientations,
}: AuroraSheetProps) => {
  const aurora = useAurora();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const fills = topInset != null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={supportedOrientations}
      onRequestClose={dismissable ? onClose : () => undefined}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          accessible={dismissable}
          disabled={!dismissable}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: AURORA_SCRIM }]}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          entering={reduceMotion ? FadeIn : SHEET_ENTERING}
          style={[
            styles.sheet,
            {
              backgroundColor: backgroundColor ?? aurora.surface,
              paddingBottom: insets.bottom,
            },
            // A filling sheet flexes, so it gives way to the keyboard instead of sliding under it.
            fills ? { flex: 1, marginTop: topInset } : { maxHeight: height * maxHeightRatio },
            style,
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: grabberColor ?? aurora.borderStrong }]} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

type AuroraSheetHeaderProps = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** An icon badge or similar before the title. */
  leading?: React.ReactNode;
};

/** Title, optional description and the close button of a sheet. */
export const AuroraSheetHeader = ({ title, subtitle, onClose, leading }: AuroraSheetHeaderProps) => {
  const aurora = useAurora();

  return (
    <View style={[styles.header, subtitle ? styles.headerTop : null]}>
      {leading}
      <View style={styles.headerCopy}>
        <Text accessibilityRole="header" style={[styles.title, auroraFont('extrabold'), { color: aurora.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, auroraFont('medium'), { color: aurora.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      <AuroraIconButton icon="close" accessibilityLabel="Cerrar" onPress={onClose} />
    </View>
  );
};

/** The small uppercase heading that names a group inside a sheet or a card. */
export const AuroraSectionLabel = ({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) => {
  const aurora = useAurora();

  return (
    <View style={style}>
      <Text style={[styles.sectionLabel, auroraFont('extrabold'), { color: aurora.faint }]}>{children}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    boxShadow: '0px -30px 60px -30px rgba(10, 22, 48, 0.6)',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginTop: 10,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  headerTop: {
    alignItems: 'flex-start',
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  subtitle: {
    marginTop: 3,
    fontSize: 13,
    lineHeight: 19,
  },
  sectionLabel: {
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
});

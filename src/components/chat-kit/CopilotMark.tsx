import React from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { LOGO_P_PATH, LOGO_WING_PATH } from '../common/LogoMark';

type Props = {
  size: number;
  color: string;
};

/** A four-point spark where the logo's dot sits, in the logo's coordinates. */
const COPILOT_SPARK_PATH =
  'M566 250C575.7 294.3 575.7 294.3 620 304C575.7 313.7 575.7 313.7 566 358C556.3 313.7 556.3 313.7 512 304C556.3 294.3 556.3 294.3 566 250Z';

/** Fits the mark, in the logo's coordinates, to about 70% of a 100×100 box, centred. */
const COPILOT_MARK_TRANSFORM = 'matrix(0.1742 0 0 0.1742 -38.76 -19.2)';

/**
 * The copilot's mark: the FitPilot logo in one colour, with the logo's dot
 * (the head) turned into a spark to say "IA". Drawn to sit inside a round
 * avatar of the same size.
 */
export const CopilotMark: React.FC<Props> = ({ size, color }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <G transform={COPILOT_MARK_TRANSFORM} fill={color}>
      <Path d={LOGO_WING_PATH} />
      <Path d={LOGO_P_PATH} />
      <Path d={COPILOT_SPARK_PATH} />
    </G>
  </Svg>
);

export default CopilotMark;

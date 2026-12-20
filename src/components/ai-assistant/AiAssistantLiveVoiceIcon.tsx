import React from 'react';
import Svg, { Rect } from 'react-native-svg';

type Props = {
  size?: number;
  color: string;
};

// Five rounded bars of different heights on a 24×24 grid: a voice wave.
const BARS = [
  { x: 2.5, height: 6 },
  { x: 6.75, height: 12 },
  { x: 11, height: 18 },
  { x: 15.25, height: 10 },
  { x: 19.5, height: 5 },
];
const BAR_WIDTH = 2.5;

/** The live voice conversation with the copilot: a short sound wave. */
export const AiAssistantLiveVoiceIcon: React.FC<Props> = ({ size = 22, color }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    {BARS.map((bar) => (
      <Rect
        key={bar.x}
        x={bar.x}
        y={12 - bar.height / 2}
        width={BAR_WIDTH}
        height={bar.height}
        rx={BAR_WIDTH / 2}
        fill={color}
      />
    ))}
  </Svg>
);

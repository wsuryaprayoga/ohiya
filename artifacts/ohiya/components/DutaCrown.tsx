import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { palette } from '@/constants/colors';

/** Crown glyph matching the outline / filled language of the Figma tab icons. */
export function DutaCrown({ on, size = 24, color }: { on: boolean; size?: number; color?: string }) {
  const c = color ?? (on ? palette.white : palette.inkSoft);
  return (
    <Svg width={size} height={size * 0.84} viewBox="0 0 24 20">
      <Path
        d="M3 6.5 L7.6 10.4 L12 3.2 L16.4 10.4 L21 6.5 L19.2 16.2 H4.8 Z"
        fill={on ? c : 'none'}
        stroke={c}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M5 18.6 H19" stroke={c} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={12} cy={2.4} r={1.4} fill={c} />
      <Circle cx={2.4} cy={5.8} r={1.3} fill={c} />
      <Circle cx={21.6} cy={5.8} r={1.3} fill={c} />
    </Svg>
  );
}

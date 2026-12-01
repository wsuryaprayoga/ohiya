/**
 * Ohiya! design tokens — sourced from the user's Figma.
 */
export const palette = {
  black: '#000000',
  navy: '#022351',
  ink: '#182d40',
  inkSoft: '#173747',
  blue: '#1b8acf',
  blueDeep: '#006eaf',
  blueBright: '#399ce2',
  bannerBlue: '#46a0d7',
  cyan: '#0dd3ff',
  cobalt: '#033bca',
  gradStart: '#63b6ea',
  gradEnd: '#0b72b2',
  mist: '#eff8fe',
  mistBorder: '#d4eaf8',
  track: '#e9f1fd',
  trackFill: '#9bbae9',
  chip: '#f5f5f5',
  gray: '#626262',
  slate: '#657789',
  chartLabel: '#526d8f',
  line: '#e3e3e3',
  lineSoft: '#e2eaf0',
  locked: '#e8ecf0',
  lockedDeep: '#cdd4db',
  lockedInk: '#515d69',
  paleBlue: '#e4eeff',
  danger: '#d0413a',
  dangerSoft: '#fdeceb',
  success: '#00a819',
  white: '#ffffff',
  scrim: 'rgba(2,35,81,0.45)',
};

export const fonts = {
  light: 'Fredoka_300Light',
  regular: 'Fredoka_400Regular',
  medium: 'Fredoka_500Medium',
  semibold: 'Fredoka_600SemiBold',
};

const colors = {
  light: {
    text: palette.navy,
    tint: palette.blue,
    background: palette.white,
    foreground: palette.navy,
    card: palette.white,
    cardForeground: palette.ink,
    primary: palette.blue,
    primaryForeground: palette.white,
    secondary: palette.mist,
    secondaryForeground: palette.blue,
    muted: palette.chip,
    mutedForeground: palette.gray,
    accent: palette.mist,
    accentForeground: palette.blue,
    destructive: palette.danger,
    destructiveForeground: palette.white,
    border: palette.line,
    input: palette.line,
  },
  radius: 15,
};

export default colors;

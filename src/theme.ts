import { useColorScheme } from 'react-native';
import type { Level } from './core/engine';
import { useStore } from './core/store';

const light = {
  dark: false,
  bg: '#EFF2F6',
  ink: '#0C1116',
  sub: '#56606B',
  line: 'rgba(20,35,55,0.10)',
  /** Glass: fill, and the light that catches its edges. */
  card: 'rgba(255,255,255,0.58)',
  bar: 'rgba(255,255,255,0.72)',
  edge: 'rgba(255,255,255,0.85)',
  shadow: 'inset 0px 1px 1px rgba(255,255,255,0.95), inset 0px -1px 1px rgba(255,255,255,0.45), 0px 10px 30px rgba(35,60,95,0.10)',
  sheet: '#F7F9FB',
  track: 'rgba(60,80,105,0.13)',
  thumb: '#FFFFFF',
  accent: '#0A60D6',
  onAccent: '#FFFFFF',
  text: { good: '#0F7238', fair: '#8F5200', bad: '#C2212A', idle: '#56606B' } as Record<Level, string>,
  fill: { good: '#2DBE5F', fair: '#F59A0B', bad: '#F2382E', idle: '#A7B1BC' } as Record<Level, string>,
  glow: { good: ['#7BE3B0', '#8CCBFF'], fair: ['#FFD48A', '#FFE9B8'], bad: ['#FFA79D', '#FFC9B0'], idle: ['#C6D4E6', '#DCE5F0'] } as Record<Level, string[]>,
  glowOpacity: 0.75,
};
export type Theme = typeof light;

const dark: Theme = {
  dark: true,
  bg: '#000000',
  ink: '#F4F7FA',
  sub: '#9AA5B1',
  line: 'rgba(255,255,255,0.10)',
  card: 'rgba(255,255,255,0.075)',
  bar: 'rgba(24,28,34,0.74)',
  edge: 'rgba(255,255,255,0.13)',
  shadow: 'inset 0px 1px 1px rgba(255,255,255,0.20), inset 0px -1px 1px rgba(255,255,255,0.05), 0px 12px 32px rgba(0,0,0,0.45)',
  sheet: '#15191E',
  track: 'rgba(255,255,255,0.13)',
  thumb: 'rgba(255,255,255,0.24)',
  accent: '#58A8FF',
  onAccent: '#04182E',
  text: { good: '#4ADE7B', fair: '#FFBD4F', bad: '#FF6F66', idle: '#9AA5B1' },
  fill: { good: '#35D167', fair: '#FFA91F', bad: '#FF453A', idle: '#5A646F' },
  glow: { good: ['#0B7A4B', '#0A4C78'], fair: ['#8A5300', '#5C3A06'], bad: ['#8C1B16', '#5E1E10'], idle: ['#27405E', '#1B2A3D'] },
  glowOpacity: 0.62,
};

export function useTheme(): Theme {
  const system = useColorScheme();
  const { theme } = useStore().settings;
  return (theme === 'auto' ? system === 'dark' : theme === 'dark') ? dark : light;
}

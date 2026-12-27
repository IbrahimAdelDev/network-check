import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import type { Level } from '../core/engine';
import { useTheme } from '../theme';

/** The light behind the glass. It takes the colour of the line's state, so a glance is enough. */
export const Backdrop = memo(function Backdrop({ level }: { level: Level }) {
  const c = useTheme();
  const [a, b] = c.glow[level];
  const o = c.glowOpacity;
  const orb = (id: string, color: string) => (
    <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
      <Stop offset="0" stopColor={color} stopOpacity={o} />
      <Stop offset="0.45" stopColor={color} stopOpacity={o * 0.45} />
      <Stop offset="1" stopColor={color} stopOpacity={0} />
    </RadialGradient>
  );
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="none">
        <Defs>
          {orb('g1', a)}
          {orb('g2', b)}
        </Defs>
        <Ellipse cx="330" cy="120" rx="330" ry="330" fill="url(#g1)" />
        <Ellipse cx="20" cy="330" rx="280" ry="300" fill="url(#g2)" />
        <Ellipse cx="330" cy="800" rx="300" ry="280" fill="url(#g2)" />
      </Svg>
    </View>
  );
});

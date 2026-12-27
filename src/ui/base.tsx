import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import type { ComponentRef, PropsWithChildren, ReactNode, RefObject } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import type { Level } from '../core/engine';
import { useTheme } from '../theme';

export type IconName = keyof typeof Ionicons.glyphMap;

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};
export const thump = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

/* ---------- text ---------- */

type Weight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold';
const FAMILY: Record<Weight, string> = {
  light: 'IBMPlexSansArabic_300Light',
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold',
};
const IOS: Record<Weight, TextStyle['fontWeight']> = { light: '300', regular: '400', medium: '500', semibold: '600', bold: '700' };

/** iPhones use the system font. Android gets one Arabic face, so every phone looks the same. */
export const font = (w: Weight): TextStyle => (Platform.OS === 'ios' ? { fontWeight: IOS[w] } : { fontFamily: FAMILY[w] });

type TProps = TextProps & { size?: number; w?: Weight; color?: string; sub?: boolean; num?: boolean };
/** Text that starts with a Latin word would otherwise be laid out, and aligned, left to right. */
const RTL_MARK = '\u200F';

export function T({ size = 16, w = 'regular', color, sub, num, style, children, ...rest }: TProps) {
  const c = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={size > 30 ? 1.1 : 1.35}
      {...rest}
      style={[
        { fontSize: size, lineHeight: Math.round(size * (size > 30 ? 1.25 : 1.5)), color: color ?? (sub ? c.sub : c.ink) },
        num && { fontVariant: ['tabular-nums'] },
        font(w),
        style,
      ]}
    >
      {typeof children === 'string' ? RTL_MARK + children : children}
    </Text>
  );
}

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const c = useTheme();
  return <Ionicons name={name} size={size} color={color ?? c.ink} />;
}

/* ---------- glass ---------- */

type GlassProps = PropsWithChildren<{
  radius?: number;
  style?: StyleProp<ViewStyle>;
  /** Floating bars sit on top of moving content, so they need a real blur on every phone. */
  floating?: boolean;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
}>;

export function Glass({ children, radius = 26, style, floating, blurTarget }: GlassProps) {
  const c = useTheme();
  const shape: ViewStyle = { borderRadius: radius, borderCurve: 'continuous' };

  if (liquid) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={c.dark ? 'dark' : 'light'} isInteractive={floating} style={[shape, style]}>
        {children}
      </GlassView>
    );
  }
  const web = Platform.OS === 'web' ? ({ backdropFilter: 'blur(26px) saturate(190%)', WebkitBackdropFilter: 'blur(26px) saturate(190%)' } as object) : null;
  const blur = Platform.OS === 'ios' || (Platform.OS === 'android' && floating);
  return (
    <View
      style={[
        shape,
        { backgroundColor: blur ? 'transparent' : floating ? c.bar : c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.edge, boxShadow: c.shadow },
        web,
        style,
      ]}
    >
      {blur && (
        <BlurView
          pointerEvents="none"
          tint={c.dark ? 'dark' : 'light'}
          intensity={floating ? 70 : 40}
          blurMethod="dimezisBlurViewSdk31Plus"
          blurTarget={blurTarget}
          style={[StyleSheet.absoluteFill, shape, { overflow: 'hidden', backgroundColor: floating ? c.bar : c.card }]}
        />
      )}
      {children}
    </View>
  );
}

/* ---------- lists ---------- */

export function Section({ title, note, children }: PropsWithChildren<{ title?: string; note?: string }>) {
  return (
    <View style={{ gap: 8 }}>
      {title && <T size={15} w="semibold" sub style={{ paddingHorizontal: 18 }} accessibilityRole="header">{title}</T>}
      <Glass>{children}</Glass>
      {note && <T size={13} sub style={{ paddingHorizontal: 18 }}>{note}</T>}
    </View>
  );
}

type RowProps = { icon?: IconName; iconColor?: string; title: string; detail?: string; end?: ReactNode; first?: boolean; onPress?: () => void; danger?: boolean };
export function Row({ icon, iconColor, title, detail, end, first, onPress, danger }: RowProps) {
  const c = useTheme();
  const body = (
    <>
      {icon && <Icon name={icon} size={22} color={danger ? c.text.bad : iconColor ?? c.accent} />}
      <View style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
        <View style={{ flex: 1 }}>
          <T w="medium" color={danger ? c.text.bad : undefined}>{title}</T>
          {detail ? <T size={13} sub>{detail}</T> : null}
        </View>
        {end}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.rowOuter}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }} style={({ pressed }) => [styles.rowOuter, pressed && { opacity: 0.55 }]}>
      {body}
    </Pressable>
  );
}

const LEVEL_ICON: Record<Level, IconName> = { good: 'checkmark-circle', fair: 'remove-circle', bad: 'close-circle', idle: 'ellipse-outline' };
export function Mark({ level, label }: { level: Level; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T size={15} w="medium" color={c.text[level]}>{label}</T>
      <Icon name={LEVEL_ICON[level]} size={19} color={c.fill[level]} />
    </View>
  );
}

export function Segmented<V extends string | number>({ value, options, onChange }: { value: V; options: { v: V; label: string }[]; onChange: (v: V) => void }) {
  const c = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: c.track }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={String(o.v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            onPress={() => { tap(); onChange(o.v); }}
            style={[styles.segItem, on && { backgroundColor: c.thumb, boxShadow: c.dark ? 'inset 0px 1px 1px rgba(255,255,255,0.25)' : '0px 2px 8px rgba(20,40,70,0.14)' }]}
          >
            <T size={14} w={on ? 'semibold' : 'medium'} sub={!on} numberOfLines={1}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Button({ icon, label, onPress, tone = 'accent', disabled }: { icon?: IconName; label: string; onPress: () => void; tone?: 'accent' | 'quiet'; disabled?: boolean }) {
  const c = useTheme();
  const strong = tone === 'accent';
  const color = strong ? c.onAccent : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => { thump(); onPress(); }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: strong ? c.accent : c.track, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        strong && { boxShadow: 'inset 0px 1px 1px rgba(255,255,255,0.45), 0px 8px 20px rgba(10,96,214,0.22)' },
      ]}
    >
      {icon && <Icon name={icon} size={20} color={color} />}
      <T size={17} w="semibold" color={color}>{label}</T>
    </Pressable>
  );
}

export function Title({ children, end }: { children: string; end?: ReactNode }) {
  return (
    <View style={styles.title}>
      <T size={28} w="bold" numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>{children}</T>
      {end}
    </View>
  );
}

export function Stat({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0 }} accessible accessibilityLabel={`${label} ${value} ${unit ?? ''}`}>
      <T size={13} sub numberOfLines={1}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <T size={23} w="semibold" num color={color ?? c.ink} numberOfLines={1} adjustsFontSizeToFit>{value}</T>
        {unit && value !== '–' ? <T size={13} sub>{unit}</T> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowOuter: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingStart: 18 },
  row: { flex: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingEnd: 18 },
  seg: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  segItem: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingHorizontal: 4 },
  button: { minHeight: 54, borderRadius: 999, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, paddingHorizontal: 4 },
});

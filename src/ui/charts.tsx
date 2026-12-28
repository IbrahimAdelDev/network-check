import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { isOffline, level, measure, type Bucket, type DayHour, type Level } from '../core/engine';
import { ms as fmt, unit } from '../core/format';
import type { Sample } from '../core/types';
import { useTheme } from '../theme';
import { T } from './base';

const COUNT = 40;

/** Every capsule is one measurement. Full height in red means nothing came back. */
export const Pulse = memo(function Pulse({ samples, height = 118 }: { samples: Sample[]; height?: number }) {
  const c = useTheme();
  const list = samples.slice(-COUNT);
  const m = measure(list);
  const top = Math.max(60, m.max * 1.15);
  const blank = COUNT - list.length;
  return (
    <View accessible accessibilityLabel={`آخر ${list.length} قياس، أقل Ping ${fmt(m.min)} وأعلى Ping ${fmt(m.max)}`}>
      <View style={[styles.pulse, { height }]}>
        {Array.from({ length: blank }, (_, i) => (
          <View key={`b${i}`} style={[styles.cap, { height: 4, backgroundColor: c.track }]} />
        ))}
        {list.map((s) => {
          const lost = s.ms < 0;
          const l: Level = lost ? 'bad' : s.ms > 250 ? 'bad' : s.ms > 100 ? 'fair' : 'good';
          return (
            <View
              key={s.t}
              style={[styles.cap, { height: lost ? '100%' : Math.max(6, (s.ms / top) * height), backgroundColor: c.fill[l], opacity: lost && !isOffline(s) ? 0.45 : 1 }]}
            />
          );
        })}
      </View>
      <View style={styles.ends}>
        <T size={12} sub num>{m.ping === null ? ' ' : `من ${fmt(m.min)} إلى ${unit(fmt(m.max), 'ms')}`}</T>
        <T size={12} sub>الآن</T>
      </View>
    </View>
  );
});

function bucketLevel(b: Bucket): Level {
  if (!b.watched && b.ping === null) return 'idle';
  if (b.down > 0) return b.down / Math.max(1, b.watched) > 0.02 ? 'bad' : 'fair';
  return level({ ping: b.ping, jitter: 0, loss: 0, min: 0, max: 0, n: 1 }) === 'good' ? 'good' : 'fair';
}

/** One block per hour of the last day. */
export function DayStrip({ items }: { items: Bucket[] }) {
  const c = useTheme();
  const cut = items.filter((b) => b.down > 0).length;
  return (
    <View accessible accessibilityLabel={`آخر 24 ساعة، فيها ${cut} ساعات حصل فيها انقطاع`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {items.map((b) => {
          const l = bucketLevel(b);
          return <View key={b.t} style={{ flex: 1, height: 34, borderRadius: 5, backgroundColor: l === 'idle' ? c.track : c.fill[l] }} />;
        })}
      </View>
      <View style={styles.ends}>
        <T size={12} sub>من 24 ساعة</T>
        <T size={12} sub>الآن</T>
      </View>
    </View>
  );
}

/** Average ping per hour or day, with a red dot where the line was cut. */
export function PingBars({ items, label }: { items: Bucket[]; label: (b: Bucket, i: number) => string | null }) {
  const c = useTheme();
  const H = 120;
  const max = Math.max(...items.map((b) => b.ping ?? 0));
  const top = Math.max(40, max * 1.1);
  const peak = items.findIndex((b) => b.ping === max && max > 0);
  return (
    <View accessible accessibilityLabel={`متوسط Ping، أعلى قيمة ${fmt(max)}`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', height: H + 38, alignItems: 'flex-end', gap: items.length > 14 ? 3 : 8 }}>
        {items.map((b, i) => (
          <View key={b.t} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            {i === peak && <View style={styles.peak}><T size={12} w="semibold" num>{fmt(max)}</T></View>}
            <View style={{ width: '100%', maxWidth: 34, height: b.ping === null ? 4 : Math.max(8, (b.ping / top) * H), borderRadius: items.length > 14 ? 5 : 10, backgroundColor: b.ping === null ? c.track : c.accent }} />
            <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 7, backgroundColor: b.cuts ? c.fill.bad : 'transparent' }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', height: 18 }}>
        {items.map((b, i) => {
          const text = label(b, i);
          return <View key={b.t} style={{ flex: 1, alignItems: 'center' }}>{text ? <View style={{ width: 60, alignItems: 'center' }}><T size={12} sub num numberOfLines={1}>{text}</T></View> : null}</View>;
        })}
      </View>
    </View>
  );
}

/** The day as 24 columns, midnight to midnight. Weak hours stand out in red. */
export function DayHours({ hours }: { hours: DayHour[] }) {
  const c = useTheme();
  const H = 64;
  const top = Math.max(40, ...hours.map((h) => h.ping ?? 0));
  const weak = hours.filter((h) => h.weak).length;
  return (
    <View accessible accessibilityLabel={`متوسط Ping على مدار اليوم، ${weak} ساعات أضعف من المعتاد`} style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', height: H, alignItems: 'flex-end', gap: 3 }}>
        {hours.map((h) => (
          <View key={h.hour} style={{ flex: 1, height: h.ping === null ? 4 : Math.max(8, (h.ping / top) * H), borderRadius: 5, backgroundColor: h.ping === null ? c.track : h.weak ? c.fill.bad : c.fill.good }} />
        ))}
      </View>
      <View style={styles.ends}>
        {['12 ص', '6 ص', '12 م', '6 م', '12 ص'].map((t, i) => <T key={i} size={12} sub>{t}</T>)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pulse: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  cap: { flex: 1, borderRadius: 99 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  peak: { width: 50, alignItems: 'center', marginBottom: 2 },
});

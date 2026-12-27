import { useMemo, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { buckets, DAY, outageLength, summary } from '../core/engine';
import { causeName, clock, dayName, duration, ms, pct, report, shortDate, times } from '../core/format';
import { useStore } from '../core/store';
import { Cause, type Outage } from '../core/types';
import { useTheme } from '../theme';
import { Button, Glass, Icon, Row, Section, Segmented, Stat, T, Title } from '../ui/base';
import { PingBars } from '../ui/charts';

type Range = 1 | 7 | 30;
const RANGE: Record<Range, string> = { 1: 'آخر 24 ساعة', 7: 'آخر 7 أيام', 30: 'آخر 30 يوم' };
const SHOW = 40;

export function History() {
  const c = useTheme();
  const { data, now } = useStore();
  const [range, setRange] = useState<Range>(7);
  const minute = Math.floor(now / 60_000);
  const s = useMemo(() => summary(data, now - range * DAY, now), [data.hours, data.outages, range, minute]);
  const bars = useMemo(() => (range === 1 ? buckets(data, 'hour', 24, now) : buckets(data, 'day', range, now)), [data.hours, data.outages, range, minute]);

  const days = useMemo(() => {
    const map = new Map<string, Outage[]>();
    for (const o of s.outages.slice(0, SHOW)) {
      const k = dayName(o.start, now);
      map.set(k, [...(map.get(k) ?? []), o]);
    }
    return [...map];
  }, [s, minute]);

  const label = (b: { t: number }, i: number) => {
    if (range === 1) return i % 6 === 2 ? clock(b.t).replace(':00', '') : null;
    if (range === 7) return i === 6 ? 'النهارده' : shortDate(b.t);
    return i % 7 === 1 ? shortDate(b.t) : null;
  };

  const share = () => {
    const text = report(s, RANGE[range], now);
    if (Platform.OS === 'web') return;
    Share.share({ message: text }).catch(() => {});
  };

  return (
    <>
      <Title>سجل الانقطاع</Title>
      <Segmented value={range} onChange={setRange} options={[{ v: 1, label: '24 ساعة' }, { v: 7, label: '7 أيام' }, { v: 30, label: '30 يوم' }]} />

      <Glass radius={34} style={{ padding: 22, gap: 18 }}>
        <View>
          <T size={15} sub>{RANGE[range]}</T>
          <T size={34} w="semibold" color={s.cuts ? undefined : s.watched ? c.text.good : undefined}>
            {!s.watched && !s.cuts ? 'لسه مفيش تسجيل' : s.cuts ? `النت قطع ${times(s.cuts)}` : 'من غير انقطاع'}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="إجمالي الانقطاع" value={s.cuts ? duration(s.down) : '–'} />
          <Stat label="أطول انقطاع" value={s.cuts ? duration(s.longest) : '–'} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="ثبات الخط" value={pct(s.uptime)} />
          <Stat label="مدة المراقبة" value={s.watched ? duration(s.watched) : '–'} />
        </View>
        <Button icon="share-outline" label="ابعت تقرير لشركة النت" onPress={share} disabled={!s.watched} />
      </Glass>

      {s.ping !== null && (
        <Section title="متوسط Ping" note="النقطة الحمرا معناها إن النت قطع في الوقت ده">
          <View style={{ padding: 18, gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Stat label="Ping" value={ms(s.ping)} unit="ms" />
              <Stat label="Jitter" value={ms(s.jitter)} unit="ms" />
            </View>
            <PingBars items={bars} label={label} />
          </View>
        </Section>
      )}

      {days.map(([name, list]) => (
        <Section key={name} title={name}>
          {list.map((o, i) => {
            const phone = o.cause === Cause.noNetwork;
            return (
              <Row
                key={o.start}
                first={i === 0}
                icon={phone ? 'phone-portrait-outline' : o.cause === Cause.router ? 'wifi' : 'cloud-offline'}
                iconColor={phone ? c.sub : c.fill.bad}
                title={o.end === null ? `من ${clock(o.start)}، مستمر` : clock(o.start)}
                detail={o.cut ? `${causeName(o)}. المراقبة وقفت قبل ما يرجع` : causeName(o)}
                end={<T w="semibold" num>{duration(outageLength(o, now))}</T>}
              />
            );
          })}
        </Section>
      ))}
      {s.outages.length > SHOW && <T size={13} sub style={{ textAlign: 'center' }}>{`أحدث ${SHOW} من ${s.outages.length}`}</T>}
      {!s.outages.length && s.watched > 0 && (
        <View style={{ alignItems: 'center', gap: 6, padding: 20 }}>
          <Icon name="checkmark-circle" size={34} color={c.fill.good} />
          <T sub>مفيش انقطاعات متسجلة في الفترة دي</T>
        </View>
      )}
    </>
  );
}

import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { buckets, DAY, NEED_DAYS, networks, outageLength, pattern, summary } from '../core/engine';
import { causeName, clock, dayName, duration, ms, netName, pct, report, shortDate, times, unit, worstText } from '../core/format';
import { sharePdf } from '../core/pdf';
import { allowWifiName, canReadWifi, clearNet, useStore } from '../core/store';
import { Cause, type Outage } from '../core/types';
import { useTheme } from '../theme';
import { Button, Glass, Icon, Row, Section, Segmented, Stat, T, tap, Title, type IconName } from '../ui/base';
import { DayHours, PingBars } from '../ui/charts';

type Range = 1 | 7 | 30;
const RANGE: Record<Range, string> = { 1: 'آخر 24 ساعة', 7: 'آخر 7 أيام', 30: 'آخر 30 يوم' };
const SHOW = 40;
/** Patterns need several days, so they always look at the last two weeks. */
const PATTERN_DAYS = 14;
const NET_ICON: Record<string, IconName> = { w: 'wifi', g: 'wifi', c: 'cellular', e: 'git-network', v: 'shield-checkmark' };

export function History() {
  const c = useTheme();
  const { data, now, net: current } = useStore();
  const [wifi, setWifi] = useState(canReadWifi);
  const [range, setRange] = useState<Range>(7);
  const [picked, setPicked] = useState<string | undefined>();
  const [making, setMaking] = useState(false);
  const minute = Math.floor(now / 60_000);
  const deps = [data.hours, data.outages, range, minute] as const;

  const nets = useMemo(() => networks(data, now - range * DAY, now), deps);
  const net = nets.some((n) => n.net === picked) ? picked : undefined;
  const s = useMemo(() => summary(data, now - range * DAY, now, net), [...deps, net]);
  const bars = useMemo(() => (range === 1 ? buckets(data, 'hour', 24, now, net) : buckets(data, 'day', range, now, net)), [...deps, net]);
  // Mixing networks would show the time you leave home, not the time the line gets weak.
  const main = net ?? nets[0]?.net;
  const day = useMemo(() => pattern(data, now - PATTERN_DAYS * DAY, main), [...deps, main]);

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

  const pdf = async () => {
    setMaking(true);
    try {
      await sharePdf({ s, bars, unit: range === 1 ? 'hour' : 'day', worst: day, worstNet: main, period: RANGE[range], net, now });
    } catch {
      Alert.alert('التقرير ماطلعش', 'اقفل التطبيق وافتحه وجرب تاني، أو ابعته كرسالة.');
    }
    setMaking(false);
  };
  const text = () => {
    if (Platform.OS !== 'web') Share.share({ message: report(s, RANGE[range], now, net) }).catch(() => {});
  };

  const forget = () => {
    if (!net) return;
    if (Platform.OS === 'web') return clearNet(net);
    Alert.alert(`تمسح سجل ${netName(net)}؟`, 'سجل الشبكة دي هيبدأ من الأول ومش هيرجع.', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'امسح', style: 'destructive', onPress: () => clearNet(net) },
    ]);
  };

  const worst = worstText(day);

  return (
    <>
      <Title>سجل الانقطاع</Title>
      <Segmented value={range} onChange={setRange} options={[{ v: 1, label: '24 ساعة' }, { v: 7, label: '7 أيام' }, { v: 30, label: '30 يوم' }]} />

      {nets.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          {[undefined, ...nets.map((n) => n.net)].map((id) => {
            const on = id === net;
            return (
              <Pressable
                key={id ?? 'all'}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => { tap(); setPicked(id); }}
                style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 99, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: on ? c.accent : c.track }}
              >
                <Icon name={id ? NET_ICON[id[0]] ?? 'globe' : 'layers'} size={17} color={on ? c.onAccent : c.ink} />
                <T size={15} w="medium" color={on ? c.onAccent : c.ink} numberOfLines={1} style={{ maxWidth: 160 }}>{id ? netName(id) : 'كل الشبكات'}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <Glass radius={34} style={{ padding: 22, gap: 18 }}>
        <View>
          <T size={15} sub>{net ? `${RANGE[range]}، ${netName(net)}` : RANGE[range]}</T>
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
        <View style={{ gap: 10 }}>
          <Button icon="document-text" label={making ? 'بنجهز التقرير' : 'تقرير PDF للشركة'} onPress={pdf} disabled={!s.watched || making} />
          <Button tone="quiet" icon="chatbubble-ellipses-outline" label="ابعته كرسالة" onPress={text} disabled={!s.watched} />
        </View>
      </Glass>

      {!net && (
        <Section title="الشبكات" note={nets.length ? 'كل شبكة ليها سجل لوحدها. دوس عليها تشوفه.' : 'ابدأ المراقبة، وكل شبكة تستخدمها هتظهر هنا بسجلها.'}>
          {nets.map((n, i) => (
            <Row
              key={n.net}
              first={i === 0}
              icon={NET_ICON[n.net[0]] ?? 'globe'}
              iconColor={n.net === current.net ? c.fill.good : undefined}
              title={n.net === current.net ? `${netName(n.net)} (شغالة دلوقتي)` : netName(n.net)}
              detail={`${n.s.cuts ? `قطعت ${times(n.s.cuts)}` : 'من غير انقطاع'}، اتراقبت ${duration(n.s.watched)}`}
              onPress={() => setPicked(n.net)}
              end={<T w="semibold" num>{unit(ms(n.s.ping), 'ms')}</T>}
            />
          ))}
          {!wifi && (
            <Row
              first={!nets.length}
              icon="pricetag"
              title="اظهر اسم الواي فاي"
              detail="عشان نفرق بين واي فاي البيت والشغل. أندرويد بيطلب إذن الموقع، والاسم بيفضل على موبايلك."
              onPress={async () => setWifi(await allowWifiName())}
            />
          )}
          {!nets.length && wifi && <Row first icon="layers" title="لسه مفيش شبكات متسجلة" />}
        </Section>
      )}

      <Section title="أسوأ وقت في اليوم" note={day.days >= NEED_DAYS ? `من قياسات ${netName(main)} في آخر أسبوعين. الأحمر أضعف من المعتاد.` : undefined}>
        <View style={{ padding: 18, gap: 14 }}>
          <View>
            <T size={18} w="semibold">{day.days >= NEED_DAYS ? worst.title : 'محتاجين أيام مراقبة أكتر'}</T>
            <T size={15} sub>{day.days >= NEED_DAYS ? worst.text : `لما يبقى فيه ${NEED_DAYS} أيام متسجلة هنقولك الخط بيضعف إمتى. دلوقتي فيه ${day.days}.`}</T>
          </View>
          {day.days > 0 && <DayHours hours={day.hours} />}
        </View>
      </Section>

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
            const where = !net && !phone && o.net && nets.length > 1 ? `${netName(o.net)}: ` : '';
            return (
              <Row
                key={o.start}
                first={i === 0}
                icon={phone ? 'phone-portrait-outline' : o.cause === Cause.router ? 'wifi' : 'cloud-offline'}
                iconColor={phone ? c.sub : c.fill.bad}
                title={o.end === null ? `من ${clock(o.start)}، مستمر` : clock(o.start)}
                detail={`${where}${causeName(o)}${o.cut ? '. مانعرفش رجع إمتى' : ''}`}
                end={<T w="semibold" num>{duration(outageLength(o, now))}</T>}
              />
            );
          })}
        </Section>
      ))}
      {net && (
        <Section note="القياسات بتفضل محسوبة في «كل الشبكات»">
          <Row first danger icon="trash" title={`امسح سجل ${netName(net)}`} onPress={forget} />
        </Section>
      )}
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

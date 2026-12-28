import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { buckets, HOUR, isOffline, level as levelOf, measure, summary, uses, DAY, type Level } from '../core/engine';
import { causeName, duration, levelName, linkName, ms, netName, pct, speed as fmtSpeed, unit as withUnit, useName } from '../core/format';
import { start, stop, useStore, worksInBackground } from '../core/store';
import { Cause, Link } from '../core/types';
import { useTheme } from '../theme';
import { Button, Glass, Icon, Mark, Row, Section, Stat, T, tap, Title, type IconName } from '../ui/base';
import { DayStrip, Pulse } from '../ui/charts';
import { Explain } from '../ui/Explain';

const USE_ICON: Record<string, IconName> = { games: 'game-controller', calls: 'videocam', stream: 'play-circle', browse: 'globe' };
const WINDOW = 40;

/** Everything the first screen says about the line right now. */
export function useLine() {
  const { data, running, settings } = useStore();
  return useMemo(() => {
    // Ping and jitter from the latest measurements only, not from before a pause.
    const last = data.recent[data.recent.length - 1];
    const since = (last?.t ?? 0) - Math.max(300_000, settings.interval * WINDOW * 1.2);
    const list = data.recent.slice(-WINDOW).filter((s) => s.t >= since && (s.net === last?.net || s.cause === Cause.noNetwork));
    const open = data.outages[data.outages.length - 1];
    const outage = running && open?.end === null ? open : undefined;
    const live = measure(list);
    const lvl: Level = !running || !last ? 'idle' : outage ? 'bad' : levelOf(live);
    return { list, live, last, outage, level: lvl };
  }, [data, running, settings.interval]);
}

function Beat({ color, on }: { color: string; on: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [on, v]);
  const dot = { width: 10, height: 10, borderRadius: 5, backgroundColor: color };
  return (
    <View style={{ width: 10, height: 10 }}>
      <Animated.View style={[dot, { position: 'absolute', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] }) }] }]} />
      <View style={dot} />
    </View>
  );
}

const STATE: Record<Level, string> = { good: 'متصل، والخط ثابت', fair: 'متصل، بس مش ثابت', bad: 'متصل، والجودة ضعيفة', idle: 'المراقبة متوقفة' };

/** What the phone is using at this moment: not the most the line can do. */
function Speed({ icon, label, bytes }: { icon: IconName; label: string; bytes: number | null }) {
  const c = useTheme();
  const { value, unit } = fmtSpeed(bytes);
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${label} ${value} ${unit}`}>
      <Icon name={icon} size={24} color={c.accent} />
      <View style={{ flex: 1 }}>
        <T size={13} sub>{label}</T>
        <T size={19} w="semibold" num numberOfLines={1}>{withUnit(value, unit)}</T>
      </View>
    </View>
  );
}

export function Home({ go }: { go: (tab: string) => void }) {
  const c = useTheme();
  const { data, running, net, now, speed } = useStore();
  const [help, setHelp] = useState(false);
  const { list, live, last, outage, level } = useLine();
  const hourNow = Math.floor(now / HOUR);
  const strip = useMemo(() => buckets(data, 'hour', 24, now), [data.hours, data.outages, hourNow]);
  const day = useMemo(() => summary(data, now - DAY, now), [data.hours, data.outages, hourNow]);
  const lost = !!last && last.ms < 0;
  const offline = !!outage || (running && !!last && isOffline(last));

  const status = outage
    ? outage.cause === Cause.noNetwork ? 'الموبايل مش على شبكة' : 'النت قاطع'
    : running && !last ? 'بنبدأ القياس' : STATE[level];

  return (
    <>
      <Title
        end={
          <Glass radius={99} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, minHeight: 38 }}>
            <Icon name={net.link === Link.cellular ? 'cellular' : net.link === Link.none ? 'cloud-offline' : net.link === Link.vpn ? 'shield-checkmark' : 'wifi'} size={17} />
            <T size={14} w="medium" numberOfLines={1} style={{ maxWidth: 110 }}>{net.net[0] === 'w' || net.net[0] === 'c' ? netName(net.net) : linkName(net.link)}</T>
          </Glass>
        }
      >
        Network Check
      </Title>

      <Glass radius={34} style={{ padding: 22, gap: 18 }}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Beat color={c.fill[level]} on={running} />
            <T w="semibold" color={c.text[level]} accessibilityLiveRegion="polite">{status}</T>
          </View>
          {outage ? (
            <View style={{ minHeight: 104, justifyContent: 'center' }}>
              <T size={48} w="light" num>{duration(now - outage.start)}</T>
              <T size={15} sub>{causeName(outage)}</T>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 104 }} accessible accessibilityLabel={`Ping ${ms(running && last && !lost ? last.ms : live.ping)} ms`}>
              <T size={82} w="light" num style={{ letterSpacing: -2 }}>{ms(running && last && !lost && !offline ? last.ms : live.ping)}</T>
              <View style={{ flex: 1 }}>
                <T size={17} w="semibold">Ping</T>
                <T size={17} sub>ms</T>
              </View>
            </View>
          )}
          <Pulse samples={list} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Speed icon="arrow-down-circle" label="تحميل الآن" bytes={speed?.down ?? null} />
          <Speed icon="arrow-up-circle" label="رفع الآن" bytes={speed?.up ?? null} />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="Jitter" value={ms(live.jitter)} unit="ms" />
          <Stat label="حزم ضايعة" value={live.loss === null ? '–' : pct(live.loss)} color={(live.loss ?? 0) > 3 ? c.text.bad : undefined} />
          <Stat label="ثبات 24 ساعة" value={pct(day.uptime)} />
        </View>
        <Button icon={running ? 'pause' : 'play'} label={running ? 'إيقاف المراقبة' : 'ابدأ المراقبة'} tone={running ? 'quiet' : 'accent'} onPress={running ? stop : start} />
        {!running && (
          <T size={13} sub style={{ textAlign: 'center' }}>
            {worksInBackground ? 'هتفضل شغالة وتسجل أي انقطاع حتى لو قفلت التطبيق' : 'بتشتغل طول ما التطبيق مفتوح'}
          </T>
        )}
      </Glass>

      <Section>
        <Row first icon="speedometer" title="اعرف أقصى سرعة للخط" detail="الأرقام اللي فوق هي استهلاك الموبايل دلوقتي" onPress={() => go('check')} end={<Icon name="chevron-back" size={18} color={c.sub} />} />
        <Row icon="help-circle" title="يعني إيه Ping وJitter؟" onPress={() => setHelp(true)} end={<Icon name="chevron-back" size={18} color={c.sub} />} />
      </Section>
      <Explain open={help} onClose={() => setHelp(false)} />

      <Section title="مناسب لإيه دلوقتي">
        {uses(outage ? { ...live, ping: null, n: 3 } : live).map((u, i) => (
          <Row key={u.id} first={i === 0} icon={USE_ICON[u.id]} title={useName[u.id]} end={<Mark level={u.level} label={levelName[u.level]} />} />
        ))}
      </Section>

      <Section title="آخر 24 ساعة">
        <View style={{ padding: 18, gap: 12 }}>
          <T w="medium">
            {day.watched === 0 ? 'لسه مفيش تسجيل' : day.cuts ? `انقطاعات: ${day.cuts}، إجمالي ${duration(day.down)}` : 'من غير أي انقطاع'}
          </T>
          <DayStrip items={strip} />
        </View>
      </Section>
    </>
  );
}

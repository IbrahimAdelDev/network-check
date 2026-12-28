import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { diagnose, emptyDiagnosis, loadLevel, loadTest, MAX_MB, SERVERS, type Load, type Path, type Step } from '../core/checks';
import type { Level } from '../core/engine';
import { ms, pct, unit } from '../core/format';
import { useTheme } from '../theme';
import { Button, Glass, Icon, Mark, Row, Section, Stat, T, Title, type IconName } from '../ui/base';

const STEPS: { k: keyof Path; name: string; icon: IconName }[] = [
  { k: 'net', name: 'الموبايل', icon: 'phone-portrait' },
  { k: 'router', name: 'الراوتر', icon: 'wifi' },
  { k: 'dns', name: 'DNS', icon: 'search' },
  { k: 'internet', name: 'الإنترنت', icon: 'globe' },
];
const LEVEL: Record<Step['state'], Level> = { wait: 'idle', run: 'idle', ok: 'good', warn: 'fair', fail: 'bad', skip: 'idle' };
const WORD: Record<Step['state'], string> = { wait: '', run: '', ok: 'سليم', warn: 'بطيء', fail: 'مابيردش', skip: 'مش ظاهر' };

const LOAD_TEXT: Record<Level, string> = {
  good: 'الخط بيستحمل: تقدر تلعب أو تتكلم وحد تاني بيحمّل.',
  fair: 'الـ Ping بيعلى مع التحميل، وهتحس بتأخير في الألعاب والمكالمات.',
  bad: 'الخط بيخنق مع التحميل. فعّل QoS في الراوتر أو قلل سرعة التحميل على الأجهزة التانية.',
  idle: '',
};

function Hop({ step, icon, name }: { step: Step; icon: IconName; name: string }) {
  const c = useTheme();
  const l = LEVEL[step.state];
  const done = l !== 'idle';
  return (
    <View style={{ alignItems: 'center', width: 70, gap: 2 }} accessible accessibilityLabel={`${name} ${WORD[step.state]} ${step.ms !== undefined ? `${ms(step.ms)} ms` : ''}`}>
      <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.fill[l] : c.track }}>
        {step.state === 'run' ? <ActivityIndicator color={c.accent} /> : <Icon name={icon} size={24} color={done ? (l === 'bad' ? '#FFFFFF' : '#06210F') : c.sub} />}
      </View>
      <T size={14} w="semibold" style={{ marginTop: 6 }}>{name}</T>
      <T size={13} num color={c.text[l]} numberOfLines={1}>{step.ms !== undefined ? unit(ms(step.ms), 'ms') : WORD[step.state] || ' '}</T>
    </View>
  );
}

export function Check() {
  const c = useTheme();
  const [d, setD] = useState(emptyDiagnosis);
  const [load, setLoad] = useState<Load | null>(null);
  const [busy, setBusy] = useState<'path' | 'load' | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const guard = <V,>(f: (v: V) => void) => (v: V) => { if (alive.current) f(v); };

  const runPath = async () => {
    setBusy('path');
    await diagnose(guard(setD)).catch(() => {});
    guard(setBusy)(null);
  };
  const runLoad = async () => {
    setBusy('load');
    await loadTest(guard<Load>(setLoad)).catch(() => {});
    guard(setBusy)(null);
  };

  const ll = load?.phase === 'done' ? loadLevel(load) : 'idle';
  const mbps = (n: number | null | undefined) => (n == null ? '–' : n < 10 ? n.toFixed(1) : String(Math.round(n)));

  return (
    <>
      <Title>الفحص</Title>

      <Glass radius={34} style={{ padding: 22, gap: 20 }}>
        <View>
          <T size={24} w="semibold" color={d.verdict ? c.text[d.verdict.level] : undefined} accessibilityLiveRegion="polite">
            {d.verdict?.title ?? (busy === 'path' ? 'بنفحص الطريق خطوة خطوة' : 'المشكلة فين بالظبط؟')}
          </T>
          <T size={15} sub>{d.verdict?.text ?? 'بنمشي من الموبايل للراوتر للإنترنت، ونقولك أول نقطة فيها عطل.'}</T>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ position: 'absolute', top: 25, start: 35, end: 35, height: 2, backgroundColor: c.track }} />
          {STEPS.map((s) => <Hop key={s.k} step={d.path[s.k]} icon={s.icon} name={s.name} />)}
        </View>
        {d.live && (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="Ping" value={ms(d.live.ping)} unit="ms" />
            <Stat label="Jitter" value={ms(d.live.jitter)} unit="ms" />
            <Stat label="حزم ضايعة" value={pct(d.live.loss)} />
          </View>
        )}
        <Button icon="pulse" label={busy === 'path' ? 'جاري الفحص' : d.verdict ? 'افحص تاني' : 'ابدأ الفحص'} onPress={runPath} disabled={!!busy} />
      </Glass>

      {Object.keys(d.servers).length > 0 && (
        <Section title="الرد من الخدمات">
          {SERVERS.map((s, i) => {
            const v = d.servers[s.host];
            return (
              <Row
                key={s.host}
                first={i === 0}
                title={s.name}
                end={v === undefined ? <ActivityIndicator color={c.accent} /> : v < 0 ? <Mark level="bad" label="مابيردش" /> : <Mark level={v > 200 ? 'fair' : 'good'} label={unit(ms(v), 'ms')} />}
              />
            );
          })}
        </Section>
      )}

      <Section title="السرعة والثبات وقت الضغط" note={`بيستهلك لحد ${MAX_MB} ميجا من الباقة`}>
        <View style={{ padding: 20, gap: 18 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="تحميل" value={mbps(load?.down)} unit="Mbps" />
            <Stat label="رفع" value={mbps(load?.up)} unit="Mbps" />
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="Ping والخط فاضي" value={ms(load?.idle ?? null)} unit="ms" />
            <Stat label="Ping وقت التحميل" value={ms(load?.busy ?? null)} unit="ms" color={ll === 'idle' ? undefined : c.text[ll]} />
          </View>
          {load?.phase === 'done' && (
            <T size={15}>{load.failed ? 'الاختبار ماكملش. اتأكد من الاتصال وجرب تاني.' : LOAD_TEXT[ll]}</T>
          )}
          <Button
            tone="quiet"
            icon="speedometer-outline"
            label={busy === 'load' ? (load?.phase === 'up' ? 'بنقيس الرفع' : 'بنقيس التحميل') : 'اختبر وقت الضغط'}
            onPress={runLoad}
            disabled={!!busy}
          />
        </View>
      </Section>
    </>
  );
}

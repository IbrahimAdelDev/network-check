import { Alert, Linking, Platform, Pressable, Switch, View } from 'react-native';
import { clearHistory, update, useStore, worksInBackground } from '../core/store';
import { isDemo } from '../core/native';
import { useTheme } from '../theme';
import { Icon, Row, Section, Segmented, T, Title } from '../ui/base';

const LINKEDIN = 'https://www.linkedin.com/in/ibrahimadeldev';
const SERVERS = [
  { host: '1.1.1.1', name: 'Cloudflare' },
  { host: '8.8.8.8', name: 'Google' },
  { host: '9.9.9.9', name: 'Quad9' },
];
/** About 400 bytes for one TCP open and close. */
const mbPerDay = (interval: number) => Math.max(1, Math.round((86_400_000 / interval) * 400 / 1e6));

export function Settings() {
  const c = useTheme();
  const { settings: s } = useStore();

  const clear = () => {
    if (isDemo) return clearHistory();
    Alert.alert('تمسح السجل كله؟', 'كل الانقطاعات والقياسات المتسجلة هتتمسح ومش هترجع.', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'امسح', style: 'destructive', onPress: clearHistory },
    ]);
  };

  return (
    <>
      <Title>الإعدادات</Title>

      <Section title="المظهر">
        <View style={{ padding: 12 }}>
          <Segmented value={s.theme} onChange={(theme) => update({ theme })} options={[{ v: 'auto', label: 'تلقائي' }, { v: 'light', label: 'فاتح' }, { v: 'dark', label: 'داكن' }]} />
        </View>
      </Section>

      <Section title="القياس كل" note={`استهلاك المراقبة طول اليوم حوالي ${mbPerDay(s.interval)} ميجا`}>
        <View style={{ padding: 12 }}>
          <Segmented value={s.interval} onChange={(interval) => update({ interval })} options={[2000, 5000, 15000, 30000].map((v) => ({ v, label: `${v / 1000} ث` }))} />
        </View>
      </Section>

      <Section title="سيرفر القياس">
        {SERVERS.map((x, i) => (
          <Row key={x.host} first={i === 0} title={x.name} detail={x.host} onPress={() => update({ host: x.host })} end={s.host === x.host ? <Icon name="checkmark" color={c.accent} /> : undefined} />
        ))}
      </Section>

      {worksInBackground ? (
        <Section title="المراقبة في الخلفية" note="على سامسونج: من إعدادات التطبيق ادخل على البطارية واختار «غير مقيد»، عشان النظام مايقفلش المراقبة.">
          <Row
            first
            icon="notifications"
            title="تنبيه لما النت يقطع ويرجع"
            end={<Switch value={s.alerts} onValueChange={(alerts) => update({ alerts })} trackColor={{ true: c.fill.good, false: c.track }} thumbColor="#FFFFFF" />}
          />
          <Row icon="battery-charging" title="افتح إعدادات التطبيق" onPress={() => Linking.openSettings()} end={<Icon name="chevron-back" size={18} color={c.sub} />} />
        </Section>
      ) : Platform.OS === 'ios' ? (
        <T size={13} sub style={{ paddingHorizontal: 18 }}>نظام iOS مابيسمحش بقياس مستمر والتطبيق مقفول، فالتسجيل شغال طول ما التطبيق مفتوح على الشاشة.</T>
      ) : null}

      <Section>
        <Row first danger icon="trash" title="مسح السجل" onPress={clear} />
      </Section>

      <View style={{ paddingHorizontal: 18, paddingTop: 10 }}>
        <T size={13} sub>Project initiated & engineered by</T>
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(LINKEDIN)} style={{ minHeight: 34, justifyContent: 'center' }}>
          <T size={17} w="semibold">Ibrahim Adel Elkerdawy</T>
        </Pressable>
        <T size={13} sub>Project Lead · Backend Developer · Web Developer</T>
      </View>
    </>
  );
}

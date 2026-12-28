import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { Button, Icon, T, type IconName } from './base';

const ITEMS: { icon: IconName; name: string; text: string; good: string }[] = [
  { icon: 'pulse', name: 'Ping', text: 'الوقت اللي رسالة صغيرة بتاخده من موبايلك للسيرفر وترجع، بالمللي ثانية. زي ما تنادي على حد وتحسب رد عليك بعد قد إيه.', good: 'كل ما قل أحسن. تحت 60 ممتاز للألعاب، وفوق 150 هتحس بتأخير في المكالمات.' },
  { icon: 'analytics', name: 'Jitter', text: 'الفرق بين كل Ping واللي بعده. بيقول الرد ثابت ولا مرة سريع ومرة بطيء.', good: 'تحت 30 كويس. لو زاد، الصوت في المكالمات بيقطّع حتى لو السرعة عالية.' },
  { icon: 'close-circle', name: 'حزم ضايعة', text: 'رسايل اتبعتت ومارجعش ليها رد.', good: 'المفروض قريبة من 0%. فوق 3% هتلاحظ تقطيع.' },
  { icon: 'swap-vertical', name: 'التحميل والرفع', text: 'كمية البيانات اللي بتدخل وتخرج من الموبايل كل ثانية. دي السرعة، أما الـ Ping فهو سرعة الرد.', good: 'ممكن نت سريع في التحميل والـ Ping بتاعه وحش، والعكس.' },
];

export function Explain({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }} {...(Platform.OS === 'web' ? ({ dir: 'rtl' } as object) : null)}>
        <Pressable accessibilityLabel="إغلاق" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
        <View style={{ maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: c.sheet, borderTopStartRadius: 34, borderTopEndRadius: 34, borderCurve: 'continuous' }}>
          <ScrollView contentContainerStyle={{ padding: 24, gap: 20 }}>
            <T size={24} w="bold" accessibilityRole="header">الأرقام دي معناها إيه؟</T>
            {ITEMS.map((x) => (
              <View key={x.name} style={{ flexDirection: 'row', gap: 14 }}>
                <Icon name={x.icon} size={24} color={c.accent} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={17} w="semibold">{x.name}</T>
                  <T size={15}>{x.text}</T>
                  <T size={15} sub>{x.good}</T>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: insets.bottom + 18 }}>
            <Button label="تمام" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

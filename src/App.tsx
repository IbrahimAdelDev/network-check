import {
  IBMPlexSansArabic_300Light, IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold, useFonts,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurTargetView } from 'expo-blur';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { isDemo } from './core/native';
import { boot, useStore } from './core/store';
import { Check } from './screens/Check';
import { History } from './screens/History';
import { Home, useLine } from './screens/Home';
import { Settings } from './screens/Settings';
import { useTheme } from './theme';
import { Backdrop } from './ui/Backdrop';
import { Glass, Icon, T, tap, type IconName } from './ui/base';

SplashScreen.preventAutoHideAsync().catch(() => {});

const TABS: { id: string; name: string; icon: IconName; on: IconName; Screen: (p: { go: (tab: string) => void }) => React.JSX.Element }[] = [
  { id: 'home', name: 'المراقبة', icon: 'pulse-outline', on: 'pulse', Screen: Home },
  { id: 'log', name: 'السجل', icon: 'time-outline', on: 'time', Screen: History },
  { id: 'check', name: 'الفحص', icon: 'search-outline', on: 'search', Screen: Check },
  { id: 'settings', name: 'الإعدادات', icon: 'settings-outline', on: 'settings', Screen: Settings },
];

function Shell() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('home');
  const { level } = useLine();
  const target = useRef<ComponentRef<typeof View>>(null);
  const { Screen } = TABS.find((t) => t.id === tab)!;

  useEffect(() => {
    if (Platform.OS !== 'web') SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} {...(Platform.OS === 'web' ? ({ dir: 'rtl' } as object) : null)}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <Backdrop level={level} />
        <ScrollView
          key={tab}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 116, paddingHorizontal: 16, gap: 22, width: '100%', maxWidth: 560, alignSelf: 'center' }}
        >
          <Screen go={setTab} />
          {isDemo && <T size={13} sub style={{ textAlign: 'center' }}>معاينة للشكل بأرقام تجريبية. القياس الحقيقي على الموبايل.</T>}
        </ScrollView>
      </BlurTargetView>

      <View pointerEvents="box-none" style={{ position: 'absolute', start: 0, end: 0, bottom: Math.max(insets.bottom, 14) + 4, alignItems: 'center', paddingHorizontal: 16 }}>
        <Glass floating blurTarget={target} radius={99} style={{ width: '100%', maxWidth: 420, flexDirection: 'row', padding: 5 }}>
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                onPress={() => { tap(); setTab(t.id); }}
                style={{ flex: 1, height: 56, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.track : 'transparent' }}
              >
                <Icon name={on ? t.on : t.icon} size={23} color={on ? c.accent : c.ink} />
                <T size={12} w={on ? 'semibold' : 'medium'} color={on ? c.accent : c.ink} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ lineHeight: 17 }}>{t.name}</T>
              </Pressable>
            );
          })}
        </Glass>
      </View>
    </View>
  );
}

export default function App() {
  const { ready } = useStore();
  const [fonts, fontError] = useFonts({
    ...Ionicons.font,
    ...(Platform.OS === 'ios' ? {} : { IBMPlexSansArabic_300Light, IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold }),
  });
  const show = ready && (fonts || !!fontError);
  useEffect(() => { boot(); }, []);
  useEffect(() => { if (show) SplashScreen.hideAsync().catch(() => {}); }, [show]);
  return <SafeAreaProvider>{show ? <Shell /> : null}</SafeAreaProvider>;
}

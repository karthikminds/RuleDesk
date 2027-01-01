import type { ColorValue } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SearchButton } from '../../components/SearchButton';
import { C, F } from '../../lib/theme';

type Name = React.ComponentProps<typeof Ionicons>['name'];
const icon = (on: Name, off: Name) =>
  ({ color, focused }: { color: ColorValue | null; focused: boolean }) => <Ionicons name={focused ? on : off} size={23} color={(color as string) ?? undefined} />;

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line },
        headerTintColor: C.ink,
        headerTitleStyle: { fontFamily: F.semi, fontSize: 20 },
        headerRight: () => <SearchButton inset={14} />,
        tabBarActiveTintColor: C.brand,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, height: 66 + insets.bottom, paddingTop: 5, paddingBottom: insets.bottom + 6 },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
        sceneStyle: { backgroundColor: C.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="papers" options={{ title: 'Papers', tabBarIcon: icon('document-text', 'document-text-outline') }} />
      <Tabs.Screen name="topics" options={{ title: 'Topics', tabBarIcon: icon('layers', 'layers-outline') }} />
      <Tabs.Screen name="study" options={{ title: 'My study', tabBarIcon: icon('stats-chart', 'stats-chart-outline') }} />
      <Tabs.Screen name="more" options={{ title: 'Me', tabBarIcon: icon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}

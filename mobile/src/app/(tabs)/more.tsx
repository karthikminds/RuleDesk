import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Icon, s, type IconName } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { openDailyQuiz, useDailyHome } from '../../lib/dailyQuiz';
import { openDownload, useNewVersion } from '../../lib/newVersion';
import { openStudy } from '../../lib/studySections';
import { appUpdateLabel } from '../../lib/updates';
import { SITE, supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';

function Row({ icon, label, onPress, tone = C.brand, last }: { icon: IconName; label: string; onPress: () => void; tone?: string; last?: boolean }) {
  return (
    <Pressable onPress={onPress} android_ripple={{ color: C.brandLine }}
      style={[s.row, { paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }]}>
      <Icon name={icon} size={20} color={tone} />
      <Text style={[s.body, { flex: 1 }, tone === C.bad && { color: C.bad }]}>{label}</Text>
      <Icon name="chevron-forward" size={16} color={C.muted} />
    </Pressable>
  );
}

const web = (path: string) => () => WebBrowser.openBrowserAsync(`${SITE}${path}`);

export default function More() {
  const { session, signOut } = useAuth();
  const [name, setName] = useState<string | null>(null);
  const { home: quiz } = useDailyHome();
  const { found } = useNewVersion();

  useFocusEffect(useCallback(() => {
    if (!session) { setName(null); return; }
    supabase.from('profiles').select('full_name').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? null));
  }, [session]));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Card>
        {session ? (
          <View style={s.row}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.brand, fontWeight: '800', fontSize: 20 }}>{(name ?? session.user.email ?? '?').charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>{name ?? 'Your account'}</Text>
              <Text style={s.muted} numberOfLines={1}>{session.user.email}</Text>
            </View>
          </View>
        ) : (
          <>
            <Text style={s.h3}>You are not logged in</Text>
            <Text style={[s.muted, { marginTop: 4 }]}>Log in to take tests and keep your progress.</Text>
            <Button title="Log in or sign up" style={{ marginTop: 12 }} onPress={() => router.push('/login')} />
          </>
        )}
      </Card>

      <Card style={{ marginTop: 14, paddingVertical: 4 }}>
        {found && <Row icon="arrow-down-circle-outline" label={`Download new version ${found.version}`} onPress={() => void openDownload()} />}
        {session && <Row icon="stats-chart" label="My tests and scores" onPress={() => router.push('/history')} />}
        {session && <Row icon="trending-up" label="My progress" onPress={() => openStudy('progress')} />}
        {session && <Row icon="bookmark-outline" label="Saved questions" onPress={() => router.push({ pathname: '/mistakes', params: { tab: 'saved' } })} />}
        {quiz && <Row icon="flame-outline" label="Daily quiz" onPress={openDailyQuiz} />}
        <Row icon="briefcase-outline" label="Vacancies" onPress={() => router.push('/vacancies')} />
        <Row icon="calculator-outline" label="8th CPC pay calculator" onPress={() => router.push('/pay-calculator')} />
        <Row icon="globe-outline" label="Open ruledesk.in" onPress={web('/')} />
        <Row icon="chatbubbles-outline" label="Discussion Desk" onPress={web('/discuss')} />
        <Row icon="cloud-upload-outline" label="Upload a paper" onPress={web('/contribute')} />
        <Row icon="chatbox-ellipses-outline" label="Send feedback" onPress={web('/feedback')} />
        <Row icon="information-circle-outline" label="About and official sources" onPress={() => router.push('/about')} />
        <Row icon="shield-checkmark-outline" label="Privacy" onPress={web('/privacy')} />
        <Row icon="document-outline" label="Terms" onPress={web('/terms')} last={!session} />
        {session && <Row icon="trash-outline" label="Delete my account" tone={C.bad} onPress={() => router.push('/delete-account')} last />}
      </Card>

      {session && (
        <Button
          title="Log out" kind="outline" icon="log-out-outline" style={{ marginTop: 18 }}
          onPress={() => Alert.alert('Log out?', 'You can log in again any time.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log out', style: 'destructive', onPress: () => void signOut() },
          ])}
        />
      )}
      <Text style={[s.muted, { textAlign: 'center', marginTop: 20, fontSize: 12 }]}>
        RuleDesk app {Constants.expoConfig?.version ?? ''} ({appUpdateLabel()})
      </Text>
    </ScrollView>
  );
}

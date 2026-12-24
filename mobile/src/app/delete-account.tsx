import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, Empty, Icon, Notice, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { SITE } from '../lib/supabase';
import { C } from '../lib/theme';

const GOES = [
  'Your account: name, email address, password and Google sign-in link',
  'Your tests, answers, scores, paused tests and revision sessions',
  'Your mistakes, saved questions and study goals',
  'Papers you uploaded, and any free access or plan on the account',
  'Your Discussion Desk posts and the feedback you sent while logged in',
];

export default function DeleteAccount() {
  const { session, deleteAccount } = useAuth();
  const headerHeight = useHeaderHeight();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function remove() {
    setBusy(true);
    setError(null);
    const e = await deleteAccount();
    setBusy(false);
    if (e) setError(e); else setDone(true);
  }

  if (done) {
    return <Empty icon="checkmark-circle-outline" title="Your account is deleted" body="Your RuleDesk account and its data are gone. You can still browse papers without an account." action={<Button title="Go to Home" onPress={() => router.dismissTo('/')} />} />;
  }
  if (!session) {
    return <Empty icon="log-in-outline" title="You are not logged in" body="Log in to the account you want to delete." action={<Button title="Log in" onPress={() => router.push('/login')} />} />;
  }
  const ready = typed.trim().toUpperCase() === 'DELETE';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView style={s.screen} contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={s.h2}>Delete your RuleDesk account?</Text>
          <Text style={[s.body, { marginTop: 8 }]}>
            You are logged in as <Text style={{ fontWeight: '700' }}>{session.user.email}</Text>. The app and
            ruledesk.in share this account, so it goes from both.
          </Text>
          <Text style={[s.h3, { marginTop: 16 }]}>These are deleted at once and cannot be brought back</Text>
          {GOES.map((t) => (
            <View key={t} style={[s.row, { alignItems: 'flex-start', marginTop: 8 }]}>
              <Icon name="close-circle" size={18} color={C.bad} />
              <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{t}</Text>
            </View>
          ))}
          <Text style={[s.label, { marginTop: 20 }]}>Type DELETE to confirm</Text>
          <TextInput value={typed} onChangeText={setTyped} style={s.input} autoCapitalize="characters" autoCorrect={false}
            autoComplete="off" editable={!busy} accessibilityLabel="Type DELETE to confirm" />
          {error && <Notice text={error} />}
          <Button title="Delete my account" kind="danger" busy={busy} disabled={!ready} style={{ marginTop: 16 }} onPress={remove} />
          <Button title="Keep my account" kind="ghost" disabled={busy} style={{ marginTop: 10 }} onPress={() => router.back()} />
        </Card>
        <Pressable onPress={() => WebBrowser.openBrowserAsync(`${SITE}/privacy`)} style={{ paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>What RuleDesk keeps, in the Privacy policy</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Icon, Notice, s } from '../components/ui';
import { useAuth } from '../lib/auth';
import { SITE } from '../lib/supabase';
import { C } from '../lib/theme';

export default function Login() {
  const { session, signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();
  const headerHeight = useHeaderHeight();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (session && router.canGoBack()) router.back();
    else if (session) router.replace('/');
  }, [session]);

  async function google() {
    setError(null); setNotice(null); setBusy('google');
    const e = await signInWithGoogle();
    setBusy(null);
    if (e) setError(e);
  }

  async function submit() {
    setError(null); setNotice(null);
    if (!email.trim() || !password) { setError('Please enter your email and password.'); return; }
    if (mode === 'signup' && password.length < 8) { setError('The password must be at least 8 characters.'); return; }
    setBusy('email');
    if (mode === 'login') {
      const e = await signInWithEmail(email, password);
      if (e) setError(e);
    } else {
      const e = await signUpWithEmail(name, email, password);
      if (e) setError(e);
      else setNotice('Check your email and open the confirmation link. Then come back and log in here.');
    }
    setBusy(null);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingTop: 24 }]} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>{mode === 'login' ? 'Welcome back' : 'Create a free account'}</Text>
        <Text style={[s.muted, { marginTop: 4 }]}>Use the same account as on ruledesk.in.</Text>

        <Pressable
          onPress={google}
          disabled={busy !== null}
          style={({ pressed }) => [s.row, { marginTop: 20, justifyContent: 'center', minHeight: 50, borderRadius: 999, borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.surface }, (pressed || busy !== null) && { opacity: 0.7 }]}
        >
          <Icon name="logo-google" size={20} color="#4285F4" />
          <Text style={[s.h3, { fontSize: 16 }]}>{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</Text>
        </Pressable>

        <View style={[s.row, { marginTop: 20 }]}>
          <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
          <Text style={[s.muted, { fontSize: 12 }]}>or use your email</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
        </View>

        {mode === 'signup' && (
          <>
            <Text style={s.label}>Your name</Text>
            <TextInput value={name} onChangeText={setName} style={s.input} autoComplete="name" textContentType="name" />
          </>
        )}
        <Text style={s.label}>Email</Text>
        <TextInput value={email} onChangeText={setEmail} style={s.input} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
        <Text style={s.label}>Password</Text>
        <TextInput value={password} onChangeText={setPassword} style={s.input} secureTextEntry autoComplete={mode === 'login' ? 'password' : 'new-password'} onSubmitEditing={submit} />
        {mode === 'login' && (
          <Pressable onPress={() => WebBrowser.openBrowserAsync(`${SITE}/forgot-password`)} style={{ marginTop: 8 }}>
            <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>Forgot password?</Text>
          </Pressable>
        )}
        {mode === 'signup' && <Text style={[s.muted, { fontSize: 12, marginTop: 6 }]}>At least 8 characters.</Text>}
        {error && <Notice text={error} />}
        {notice && <Notice text={notice} tone="ok" />}
        <Button title={mode === 'login' ? 'Log in' : 'Create account'} busy={busy === 'email'} disabled={busy !== null} style={{ marginTop: 18 }} onPress={submit} />

        <Pressable onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(null); setNotice(null); }} style={{ marginTop: 18, alignItems: 'center' }}>
          <Text style={s.muted}>
            {mode === 'login' ? 'New here? ' : 'Already have an account? '}
            <Text style={{ color: C.brand, fontWeight: '700' }}>{mode === 'login' ? 'Create a free account' : 'Log in'}</Text>
          </Text>
        </Pressable>
        <Text style={[s.muted, { marginTop: 22, textAlign: 'center', fontSize: 12, lineHeight: 18 }]}>
          By creating an account you agree to the{' '}
          <Text style={{ color: C.brand, fontWeight: '600' }} onPress={() => WebBrowser.openBrowserAsync(`${SITE}/terms`)}>Terms</Text>
          {' '}and{' '}
          <Text style={{ color: C.brand, fontWeight: '600' }} onPress={() => WebBrowser.openBrowserAsync(`${SITE}/privacy`)}>Privacy policy</Text>.
          RuleDesk is for people aged 18 or over.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

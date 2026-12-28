import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, Empty, Loading } from '../components/ui';
import { finishGoogleDirect } from '../lib/googleDirect';
import { supabase } from '../lib/supabase';

/**
 * Google sign-in ends at ruledesk://auth-callback?state=...&id_token=... (or
 * ?code=... the old way). The sign-in screen normally finishes it itself; this
 * screen covers the case where Android opens the app at this address instead.
 */
export default function AuthCallback() {
  const { code, state, id_token } = useLocalSearchParams<{ code?: string; state?: string; id_token?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let done = false;
    (async () => {
      // Give the sign-in screen a moment to finish first.
      for (let i = 0; i < 6 && !done; i++) {
        const { data } = await supabase.auth.getSession();
        if (data.session) { done = true; router.replace('/'); return; }
        await new Promise((r) => setTimeout(r, 500));
      }
      if (id_token && (await finishGoogleDirect(state, id_token))) { router.replace('/'); return; }
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) { router.replace('/'); return; }
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) router.replace('/');
      else setFailed(true);
    })();
    return () => { done = true; };
  }, [code, state, id_token]);

  if (!failed) return <Loading label="Signing you in…" />;
  return <Empty icon="log-in-outline" title="Please log in" body="If you came from the confirmation email, your email is confirmed. Log in to carry on." action={<Button title="Log in" onPress={() => router.replace('/login')} />} />;
}

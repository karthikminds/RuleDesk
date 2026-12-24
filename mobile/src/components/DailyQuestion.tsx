import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { OptionList, RuleBox, optionsOf } from './AnswerCard';
import { Card, Icon, Notice, Tag, s } from './ui';

type Daily = {
  question_id: string; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_name: string | null; chosen: string | null; correct: string | null; is_correct: boolean | null;
  explanation: string | null; rule_citation: string | null;
};

/** One question a day, the same for everyone. The answer shows after you pick, and counts for your streak. */
export function DailyQuestion({ onAnswered }: { onAnswered?: () => void }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [d, setD] = useState<Daily | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!uid) { setD(null); return; }
    const { data, error: e } = await supabase.rpc('daily_question');
    if (!e) { setD((data as Daily[] | null)?.[0] ?? null); setError(null); }
  }, [uid]);
  // Looked up each time Home is shown, so a new day brings a new question.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function pick(letter: string) {
    if (!d || d.chosen || busy) return;
    setBusy(letter);
    setError(null);
    const { data, error: e } = await supabase.rpc('answer_daily_question', { p_question: d.question_id, p_choice: letter });
    setBusy(null);
    if (e) {
      if (e.message.includes('NOT_TODAYS_QUESTION')) { await load(); return; } // midnight passed: show the new one
      setError('Could not check that answer. Check your internet and try again.');
      return;
    }
    const row = (data as Daily[] | null)?.[0];
    if (row) { setD(row); onAnswered?.(); }
  }

  if (!uid || !d) return null;
  return (
    <Card style={{ marginTop: 16 }}>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <View style={s.row}>
          <Icon name="today-outline" size={18} color={C.brand} />
          <Text style={s.h2}>Question of the day</Text>
        </View>
        {d.chosen ? <Tag text={d.is_correct ? 'Correct' : 'Wrong'} tone={d.is_correct ? 'ok' : 'bad'} /> : null}
      </View>
      {d.topic_name ? <View style={{ marginTop: 8 }}><Tag text={d.topic_name} tone="muted" /></View> : null}
      <Text style={[s.body, { marginTop: 8 }]}>{d.question}</Text>
      {d.chosen && d.correct ? (
        <>
          <OptionList q={d} correct={d.correct} chosen={d.chosen} />
          <RuleBox r={{ explanation: d.explanation, rule_citation: d.rule_citation, rule_notes: null, similar_example: null, locked: false }} />
        </>
      ) : optionsOf(d).map(([l, text]) => (
        <Pressable key={l} onPress={() => void pick(l)} disabled={Boolean(busy)} accessibilityRole="button" android_ripple={{ color: C.brandLine }}
          style={{ flexDirection: 'row', gap: 10, marginTop: 8, padding: 11, borderRadius: 8, borderWidth: 1, borderColor: busy === l ? C.brand : C.line, backgroundColor: busy === l ? C.brandSoft : C.surface }}>
          <Text style={{ fontWeight: '800', lineHeight: 22, color: C.muted }}>{l}</Text>
          <Text style={[s.body, { flex: 1 }]}>{text}</Text>
        </Pressable>
      ))}
      {error ? <Notice text={error} /> : null}
    </Card>
  );
}

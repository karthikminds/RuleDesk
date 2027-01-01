import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { questionText } from '../lib/questionText';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { OptionList, RuleBox, optionsOf } from './AnswerCard';
import { Go, StudyRow, Under, r } from './StudyRows';
import { Button, Notice, s } from './ui';

type Daily = {
  question_id: string; question: string;
  option_a: string; option_b: string; option_c: string | null; option_d: string | null;
  topic_name: string | null; paper_title: string | null; paper_slug: string | null;
  chosen: string | null; correct: string | null; is_correct: boolean | null;
  explanation: string | null; rule_citation: string | null;
};

/** One question a day, the same for everyone: a row that opens in its place. Counts for the streak. */
export function DailyQuestion({ onAnswered, hint }: { onAnswered?: () => void; hint: string }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [d, setD] = useState<Daily | null>(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!uid) { setD(null); return; }
    const { data, error: e } = await supabase.rpc('daily_question');
    if (e) return;
    const row = (data as Daily[] | null)?.[0] ?? null;
    setD((old) => { if (old && old.question_id !== row?.question_id) setPick(null); return row; });
    setError(null);
  }, [uid]);
  // Looked up each time My study is shown, so a new day brings a new question.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function check() {
    if (!d || d.chosen || busy || !pick) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('answer_daily_question', { p_question: d.question_id, p_choice: pick });
    setBusy(false);
    if (e) {
      if (e.message.includes('NOT_TODAYS_QUESTION')) { await load(); return; } // midnight passed: show the new one
      setError('Could not check that answer. Check your internet and try again.');
      return;
    }
    const row = (data as Daily[] | null)?.[0];
    if (row) { setD(row); onAnswered?.(); }
  }

  if (!uid || !d) return null;
  const done = Boolean(d.chosen && d.correct);
  return (
    <View style={r.line}>
      <StudyRow first box="Today" title="Question of the day" sub={done ? 'New question at midnight' : hint} open={open}
        onPress={() => setOpen(!open)}
        end={done
          ? <Text style={{ fontSize: 13, fontWeight: '600', color: d.is_correct ? C.ok : C.bad }}>{d.is_correct ? 'Right' : 'Wrong'}</Text>
          : <Go text={open ? 'Close' : 'Answer'} down={open} />} />
      {open && (
        <Under>
          {d.topic_name ? <Text style={r.meta}>{d.topic_name}</Text> : null}
          <Text style={r.question}>{questionText(d.question)}</Text>
          {done ? (
            <>
              <OptionList q={d} correct={d.correct!} chosen={d.chosen} words />
              <RuleBox r={{ explanation: d.explanation, rule_citation: d.rule_citation, rule_notes: null, similar_example: null, locked: false }} />
            </>
          ) : (
            <>
              {optionsOf(d).map(([l, text]) => (
                <Pressable key={l} onPress={() => setPick(l)} disabled={busy} accessibilityRole="radio" accessibilityState={{ checked: pick === l }}
                  android_ripple={{ color: C.brandLine }}
                  style={{ flexDirection: 'row', gap: 10, marginTop: 7, minHeight: 44, paddingHorizontal: 11, paddingVertical: 10, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: pick === l ? C.brand : C.line, backgroundColor: pick === l ? C.brandSoft : C.surface }}>
                  <Text style={{ fontWeight: '700', lineHeight: 22, color: pick === l ? C.brand : C.muted }}>{l}</Text>
                  <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{text}</Text>
                </Pressable>
              ))}
              <Button title="Check answer" disabled={!pick} busy={busy} style={{ marginTop: 12, minHeight: 44 }} onPress={() => void check()} />
              <Text style={[r.meta, { marginTop: 8, marginBottom: 0 }]}>One try. Counts toward your streak.</Text>
            </>
          )}
          {error ? <Notice text={error} /> : null}
          {d.paper_slug && d.paper_title ? (
            <Pressable onPress={() => router.push(`/paper/${d.paper_slug}`)} accessibilityRole="link" hitSlop={6} style={{ marginTop: 10 }}>
              <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: '500', color: C.brand }}>{d.paper_title}</Text>
            </Pressable>
          ) : null}
        </Under>
      )}
    </View>
  );
}

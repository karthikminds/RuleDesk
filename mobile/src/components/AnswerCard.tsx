import { useCallback, useState, type ReactNode } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { questionText } from '../lib/questionText';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import type { Graded } from '../lib/types';
import { Card, Chip, Icon, Tag, s } from './ui';

export type Options = { option_a: string | null; option_b: string | null; option_c: string | null; option_d: string | null };
export type ReviewItem = Graded & Options & { question: string };

/** The answers a question has, as [letter, text]. */
export function optionsOf(q: Options): [string, string][] {
  return ([['A', q.option_a], ['B', q.option_b], ['C', q.option_c], ['D', q.option_d]] as [string, string | null][])
    .filter((x): x is [string, string] => Boolean(x[1] && x[1].trim()));
}

/** Options with the right one in green and a wrong pick in red. `words` writes "Right answer" in place of the tick. */
export function OptionList({ q, correct, chosen, words }: { q: Options; correct: string; chosen: string | null; words?: boolean }) {
  return (
    <>
      {optionsOf(q).map(([l, text]) => {
        const right = l === correct;
        const mine = l === chosen;
        return (
          <View key={l} accessible accessibilityLabel={`${l}. ${text}${right ? '. Right answer' : ''}${mine ? '. Your answer' : ''}`}
            style={{ flexDirection: 'row', gap: 8, marginTop: 6, padding: 8, borderRadius: 12, backgroundColor: right ? C.okSoft : mine ? C.badSoft : 'transparent' }}>
            <Text style={{ fontWeight: '800', lineHeight: 22, color: right ? C.ok : mine ? C.bad : C.muted }}>{l}</Text>
            <Text style={[s.body, { flex: 1, fontSize: 14 }]}>{text}</Text>
            {words && (right || mine) ? (
              <Text style={{ fontSize: 12, fontWeight: '600', lineHeight: 22, color: right ? C.ok : C.bad }}>
                {right ? (mine ? 'Your answer, right' : 'Right answer') : 'Your answer'}
              </Text>
            ) : right ? <Icon name="checkmark" size={18} color={C.ok} /> : mine ? <Icon name="close" size={18} color={C.bad} /> : null}
          </View>
        );
      })}
    </>
  );
}

type Rule = Pick<Graded, 'explanation' | 'rule_citation' | 'rule_notes' | 'similar_example' | 'locked'>;

export function RuleBox({ r }: { r: Rule }) {
  return (
    <View style={{ marginTop: 10 }}>
      {r.explanation?.trim()
        ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Explanation: </Text>{r.explanation}</Text>
        : <Text style={s.muted}>No explanation is available for this question yet.</Text>}
      {r.locked ? (
        <Text style={[s.muted, { marginTop: 8 }]}>The rule position is part of RuleDesk Pass.</Text>
      ) : (r.rule_citation || r.rule_notes || r.similar_example) ? (
        <View style={{ marginTop: 10, backgroundColor: C.ruleBg, borderLeftWidth: 3, borderLeftColor: C.brand, borderRadius: 14, borderTopLeftRadius: 5, borderBottomLeftRadius: 5, padding: 10, gap: 4 }}>
          {r.rule_citation ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Rule position: </Text>{r.rule_citation}</Text> : null}
          {r.rule_notes ? r.rule_notes.split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean).map((n, i) => (
            <Text key={i} style={[s.muted, { fontSize: 14 }]}>• {n}</Text>
          )) : null}
          {r.similar_example ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Similar example: </Text>{r.similar_example}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Keep or drop a saved question. Resolves to the new state, or null when it could not be saved. */
export async function setSaved(id: string, on: boolean, note?: string): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('save_question', { p_question: id, p_saved: on, ...(note === undefined ? {} : { p_note: note }) });
  if (error) {
    Alert.alert(on ? 'Could not save this question' : 'Could not remove this question', 'Please check your internet and try again.');
    return null;
  }
  return Boolean(data);
}

export function SaveButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityState={{ selected: on }}
      accessibilityLabel={on ? 'Remove from saved questions' : 'Save this question'}
      style={[s.row, { gap: 4, paddingVertical: 2 }]}>
      <Icon name={on ? 'bookmark' : 'bookmark-outline'} size={18} color={C.brand} />
      <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>{on ? 'Saved' : 'Save'}</Text>
    </Pressable>
  );
}

/** A finished test: the score, then every question with your answer, the right one and the reason. */
export function ResultList({ title, note, items, bottom = 24, action, below }: {
  title: string; note?: string; items: ReviewItem[]; bottom?: number; action?: ReactNode;
  /** Shown between the score and the answers. */
  below?: ReactNode;
}) {
  const { session } = useAuth();
  const [wrongOnly, setWrongOnly] = useState(false);
  const [saved, setSavedIds] = useState<Set<string>>(new Set());
  const uid = session?.user.id;

  useFocusEffect(useCallback(() => {
    if (!uid) return;
    supabase.from('saved_questions').select('question_id').eq('user_id', uid).limit(1000)
      .then(({ data }) => { if (data) setSavedIds(new Set(data.map((r) => r.question_id as string))); });
  }, [uid]));

  async function toggle(id: string) {
    const now = await setSaved(id, !saved.has(id));
    if (now === null) return;
    setSavedIds((old) => { const n = new Set(old); if (now) n.add(id); else n.delete(id); return n; });
  }

  const score = items.filter((r) => r.is_correct).length;
  const attempted = items.filter((r) => r.chosen).length;
  const pct = items.length ? Math.round((100 * score) / items.length) : 0;
  const shown = wrongOnly ? items.filter((r) => !r.is_correct) : items;
  const boxes: [string, number, string][] = [['Correct', score, C.ok], ['Wrong', attempted - score, C.bad], ['Skipped', items.length - attempted, C.muted]];

  return (
    <FlatList
      style={s.screen}
      data={shown}
      extraData={saved}
      keyExtractor={(r) => r.question_id}
      contentContainerStyle={[s.pad, { paddingBottom: bottom }]}
      ListHeaderComponent={
        <>
          <Card style={{ alignItems: 'center' }}>
            <Text style={[s.muted, { textAlign: 'center' }]}>{title}</Text>
            <Text style={{ fontSize: 44, fontWeight: '800', color: pct >= 60 ? C.ok : pct >= 40 ? C.warn : C.bad, marginTop: 6 }}>{score}<Text style={{ fontSize: 24, color: C.muted }}> / {items.length}</Text></Text>
            <Text style={[s.h3, { marginTop: 2 }]}>{pct}%</Text>
            <View style={[s.row, { marginTop: 14, gap: 8, alignSelf: 'stretch' }]}>
              {boxes.map(([k, v, col]) => (
                <View key={k} style={{ flex: 1, backgroundColor: C.bg, borderRadius: 14, paddingVertical: 10, alignItems: 'center' }}>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: col }}>{v}</Text>
                  <Text style={{ fontSize: 12, color: C.muted }}>{k}</Text>
                </View>
              ))}
            </View>
            {note ? <Text style={[s.muted, { marginTop: 12, textAlign: 'center', fontSize: 13 }]}>{note}</Text> : null}
            {action ? <View style={{ marginTop: 12, alignSelf: 'stretch' }}>{action}</View> : null}
          </Card>
          {below}
          <View style={[s.row, { marginTop: 16, marginBottom: 10, gap: 8, flexWrap: 'wrap' }]}>
            <Chip label={`All (${items.length})`} on={!wrongOnly} onPress={() => setWrongOnly(false)} />
            <Chip label={`Wrong and skipped (${items.length - score})`} on={wrongOnly} onPress={() => setWrongOnly(true)} />
          </View>
        </>
      }
      ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 12 }]}>You got every question right.</Text>}
      renderItem={({ item: r }) => (
        <Card style={{ marginBottom: 10 }}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View style={s.row}>
              <Text style={[s.h3, { color: C.brand }]}>Q{r.q_no}</Text>
              <Tag text={r.is_correct ? 'Correct' : r.chosen ? 'Wrong' : 'Skipped'} tone={r.is_correct ? 'ok' : r.chosen ? 'bad' : 'muted'} />
            </View>
            <SaveButton on={saved.has(r.question_id)} onPress={() => void toggle(r.question_id)} />
          </View>
          <Text style={[s.body, { marginTop: 6 }]}>{questionText(r.question)}</Text>
          <OptionList q={r} correct={r.correct} chosen={r.chosen} />
          <RuleBox r={r} />
        </Card>
      )}
    />
  );
}

import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { QuestionHit, WrittenHit } from '../lib/questionSearch';
import { optionText, questionText } from '../lib/questionText';
import { searchPattern } from '../lib/searchWords';
import { C } from '../lib/theme';
import { chapterLabel } from '../lib/types';
import { Card, Icon, s } from './ui';

const LETTERS = ['A', 'B', 'C', 'D'] as const;
const MARK = { backgroundColor: '#fef08a' };

/** Text with the words searched for marked in yellow. Goes inside a Text. */
function marked(text: string, re: RegExp | null): ReactNode {
  if (!re) return text;
  const out: ReactNode[] = [];
  let from = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > from) out.push(text.slice(from, at));
    out.push(<Text key={at} style={MARK}>{m[0]}</Text>);
    from = at + m[0].length;
  }
  out.push(text.slice(from));
  return out;
}

function Source({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={6} style={{ marginTop: 10, paddingVertical: 2 }}>
      <Text style={{ fontSize: 13, lineHeight: 19, fontWeight: '600', color: C.brand }}>{text}</Text>
    </Pressable>
  );
}

/** One question with its options, and its explanation and rule behind a press. */
export function QuestionHitCard({ h, q, loose }: { h: QuestionHit; q: string; loose: boolean }) {
  const re = searchPattern(q, loose);
  const options = LETTERS.map((l, i) => [l, optionText(l, h.options?.[i] ?? '')] as const).filter(([, t]) => t.trim());
  const shown = h.in_question || options.some(([, t]) => re !== null && t.search(re) >= 0);
  const [open, setOpen] = useState(!shown);
  const notes = (h.notes ?? '').split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean);
  const [no, name] = h.chapter ? chapterLabel(h.post) : ['', ''];
  const from = h.chapter ? `${no ? `Chapter ${no}, ` : ''}${name}` : `${h.org ?? h.paper_code}, ${h.post}, ${h.year}, Q ${h.q_no}`;
  const meta = [h.topic_name, h.chapter ? 'Chapter practice' : ''].filter(Boolean).join(', ');
  return (
    <Card style={{ marginBottom: 10, padding: 14 }}>
      {meta ? <Text style={[s.muted, { fontSize: 12.5, lineHeight: 18 }]}>{meta}</Text> : null}
      <Text style={[s.body, { marginTop: 2, fontWeight: '600' }]}>{marked(questionText(h.question), re)}</Text>
      {options.length > 0 ? options.map(([l, t]) => {
        const right = l === h.correct;
        return (
          <View key={l} style={{ flexDirection: 'row', gap: 8, marginTop: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: right ? C.ok : C.line, backgroundColor: right ? C.okSoft : C.surface }}>
            <Text style={{ fontWeight: '700', fontSize: 14, lineHeight: 20, color: right ? C.ok : C.muted }}>{l}</Text>
            <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: C.ink }}>{marked(t, re)}</Text>
            {right ? <Text style={{ fontSize: 12, fontWeight: '600', lineHeight: 20, color: C.ok }}>Right answer</Text> : null}
          </View>
        );
      }) : h.correct_text ? <Text style={[s.body, { marginTop: 8, color: C.ok, fontWeight: '700' }]}>Answer: {h.correct_text}</Text> : null}
      {h.explanation || h.rule || notes.length > 0 || h.similar || h.locked ? (
        <>
          <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={4}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, minHeight: 34 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: C.brand }}>Explanation and rule position</Text>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.brand} />
          </Pressable>
          {open ? (
            <View>
              {h.explanation ? <Text style={{ fontSize: 14, lineHeight: 21, color: C.ink2 }}>{marked(h.explanation, re)}</Text> : null}
              {h.locked ? <Text style={[s.muted, { marginTop: 8 }]}>The rule position is part of RuleDesk Pass.</Text>
                : h.rule || notes.length > 0 || h.similar ? (
                  <View style={{ marginTop: 10, backgroundColor: C.ruleBg, borderLeftWidth: 3, borderLeftColor: C.brand, borderRadius: 14, borderTopLeftRadius: 5, borderBottomLeftRadius: 5, padding: 10, gap: 4 }}>
                    {h.rule ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Rule position: </Text>{marked(h.rule, re)}</Text> : null}
                    {notes.map((n, i) => <Text key={i} style={[s.muted, { fontSize: 14 }]}>• {marked(n, re)}</Text>)}
                    {h.similar ? <Text style={[s.body, { fontSize: 14 }]}><Text style={{ fontWeight: '700' }}>Similar example: </Text>{marked(h.similar, re)}</Text> : null}
                  </View>
                ) : null}
            </View>
          ) : null}
        </>
      ) : null}
      <Source text={from} onPress={() => router.push(h.chapter ? { pathname: '/test', params: { kind: 'chapter', slug: h.paper_slug } } : `/paper/${h.paper_slug}`)} />
    </Card>
  );
}

/** A question answered in writing. The model answer is on the paper's own screen. */
export function WrittenHitCard({ h, q, loose }: { h: WrittenHit; q: string; loose: boolean }) {
  const meta = [h.topic_name, h.marks ? `${h.marks} marks` : '', h.in_answer ? 'found in the model answer' : ''].filter(Boolean).join(', ');
  return (
    <Card style={{ marginBottom: 10, padding: 14 }}>
      {meta ? <Text style={[s.muted, { fontSize: 12.5, lineHeight: 18 }]}>{meta}</Text> : null}
      <Text style={[s.body, { marginTop: 2, fontWeight: '600' }]}>{marked(questionText(h.question), searchPattern(q, loose))}</Text>
      <Source text={`Model answer: ${[h.org ?? h.paper_code, h.post, h.year, h.q_label ?? ''].filter(Boolean).join(', ')}`}
        onPress={() => router.push(`/paper/${h.paper_slug}`)} />
    </Card>
  );
}

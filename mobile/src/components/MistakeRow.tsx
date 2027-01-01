import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { paperName, type MistakeItem, type MistakeTab } from '../lib/mistakes';
import { shortDate } from '../lib/myTests';
import type { PaperItem } from '../lib/paperList';
import { questionText } from '../lib/questionText';
import { shortName } from '../lib/shortName';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { OptionList, RuleBox, SaveButton, setSaved } from './AnswerCard';
import { StudyRow, Under, r } from './StudyRows';
import { Button, s } from './ui';

type Changes = {
  /** Marked as learned, or moved back: it leaves this list. */
  onMoved: (i: MistakeItem) => void;
  onSaved: (i: MistakeItem, saved: boolean) => void;
  onNote: (i: MistakeItem, note: string | null) => void;
};

/** A question of the student. A press opens the answer, the rule and the buttons under it. */
export function MistakeRow({ i, tab, paper, open, first, onPress, ...changes }: {
  i: MistakeItem; tab: MistakeTab; paper: PaperItem | undefined; open: boolean; first: boolean; onPress: () => void;
} & Changes) {
  const held = i.paper_code === 'RD-HOLD';
  const times = i.times_wrong > 1 ? `Wrong ${i.times_wrong} times` : '';
  return (
    <>
      <StudyRow box={paper ? shortName(paper.org) : /^RD-MCQ-CH/.test(i.paper_code) ? 'Chapter' : held ? 'Held' : 'Paper'}
        title={i.question.replace(/\s+/g, ' ')} light first={first} open={open} label={i.question}
        sub={[tab === 'wrong' ? times : '', i.topic_name].filter(Boolean).join(', ')}
        end={<Text style={r.end}>{shortDate(i.last_answered)}</Text>}
        onPress={onPress} />
      {open && <Answer i={i} tab={tab} paper={paper} held={held} times={times} {...changes} />}
    </>
  );
}

function Answer({ i, tab, paper, held, times, onMoved, onSaved, onNote }: {
  i: MistakeItem; tab: MistakeTab; paper: PaperItem | undefined; held: boolean; times: string;
} & Changes) {
  const [note, setNote] = useState(i.note ?? '');
  const [busy, setBusy] = useState(false);
  const state = tab === 'learned' ? (i.learned ? 'Marked learned' : 'Got it right later') : times;

  async function markLearned() {
    setBusy(true);
    const { error } = await supabase.rpc('mark_mistake_learned', { p_question: i.question_id, p_learned: tab !== 'learned' });
    setBusy(false);
    if (error) Alert.alert('Could not save that', 'Please check your internet and try again.');
    else onMoved(i);
  }
  async function toggleSaved() {
    const now = await setSaved(i.question_id, !i.saved);
    if (now !== null) onSaved(i, now);
  }
  async function saveNote() {
    const text = note.trim();
    setBusy(true);
    const ok = await setSaved(i.question_id, true, text);
    setBusy(false);
    if (ok) onNote(i, text || null);
  }

  return (
    <Under>
      <Text style={r.meta}>{[i.topic_name, state, `Last seen ${shortDate(i.last_answered)}`].filter(Boolean).join(', ')}</Text>
      <Text style={r.question}>{questionText(i.question)}</Text>
      <OptionList q={i} correct={i.correct} chosen={i.chosen} words />
      <RuleBox r={{ ...i, similar_example: null }} />
      {held ? <Text style={[r.meta, { marginTop: 10 }]}>This question is being corrected</Text> : (
        <Pressable disabled={!paper} onPress={() => router.push(`/paper/${i.paper_slug}`)} accessibilityRole={paper ? 'link' : 'text'} hitSlop={6} style={{ marginTop: 10 }}>
          <Text style={{ fontSize: 12.5, lineHeight: 18, fontWeight: '500', color: paper ? C.brand : C.muted }}>{paperName(paper, i.paper_code, i.paper_title)}, Q{i.q_no}</Text>
        </Pressable>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 12 }}>
        {(tab === 'wrong' || tab === 'skipped' || (tab === 'learned' && i.learned)) && (
          <Button title={tab === 'learned' ? 'Move back to revise' : 'Mark as learned'} kind="ghost" icon={tab === 'learned' ? 'arrow-undo' : 'checkmark'}
            busy={busy} style={{ minHeight: 44 }} onPress={() => void markLearned()} />
        )}
        <SaveButton on={i.saved} onPress={() => void toggleSaved()} />
      </View>
      {tab === 'saved' && (
        <View style={{ marginTop: 10 }}>
          <TextInput value={note} onChangeText={setNote} multiline maxLength={2000} placeholder="Your own note" placeholderTextColor={C.muted}
            accessibilityLabel="Your own note" style={[s.input, { minHeight: 72, fontSize: 15, textAlignVertical: 'top' }]} />
          {note.trim() !== (i.note ?? '') && (
            <Button title="Save note" busy={busy} style={{ marginTop: 8 }} onPress={() => void saveNote()} />
          )}
        </View>
      )}
    </Under>
  );
}

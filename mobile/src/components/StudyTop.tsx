import { useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { daysUntil, pct } from '../lib/myTests';
import type { SectionId } from '../lib/studySections';
import { supabase } from '../lib/supabase';
import { C, F, SOFT, fmt } from '../lib/theme';
import { Sheet } from './NeatList';
import { Button, Notice, s } from './ui';

export type Goal = { target_exam?: string | null; exam_date?: string | null; daily_goal: number | null };
export type Dash = {
  tests_done: number; answered: number; correct: number; answered_today: number;
  streak: number; best_streak: number; open_wrong: number; saved: number;
  goal: Goal | null;
};

/** Hello, the exam and its days left, and everything countable in one box. A number goes to its section. */
export function StudyTop({ dash, name, go, onGoal, soft, children }: {
  dash: Dash; name: string | null; go: (s: SectionId) => void; onGoal: () => void; soft?: boolean; children?: ReactNode;
}) {
  const [best, setBest] = useState(false);
  const goal = dash.goal?.daily_goal || 20;
  const todayPct = Math.min(100, pct(dash.answered_today, goal));
  const isNew = dash.tests_done === 0;
  const left = daysUntil(dash.goal?.exam_date ?? null);
  const goalLine = !dash.goal ? (isNew ? 'Your tests, scores and mistakes will show here.' : 'Here is where your preparation stands.')
    : `${left === null ? '' : left > 0 ? `, ${left} ${left === 1 ? 'day' : 'days'} to go` : left === 0 ? ', exam today' : ', exam date has passed'}. `;
  const numbers: [string, string, () => void][] = isNew ? [] : [
    [String(best ? dash.best_streak : dash.streak), best ? 'best streak' : 'day streak', () => setBest(!best)],
    [fmt(dash.tests_done), dash.tests_done === 1 ? 'test' : 'tests', () => go('tests')],
    [fmt(dash.answered), 'answered', () => go('progress')],
    [`${pct(dash.correct, dash.answered)}%`, 'right', () => go('progress')],
    [fmt(dash.open_wrong), dash.open_wrong === 1 ? 'mistake' : 'mistakes', () => go('mistakes')],
  ];
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, backgroundColor: C.brandSoft, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line }}>
      <Text style={{ fontFamily: F.semi, fontSize: 20, lineHeight: 26, color: C.ink }}>Hello{name ? `, ${name}` : ''}</Text>
      <Text style={[s.muted, { fontSize: 13.5 }]}>
        {dash.goal ? <Text style={{ fontWeight: '600', color: C.ink2 }}>{dash.goal.target_exam || 'No exam set'}</Text> : null}{goalLine}{dash.goal ? <Text onPress={onGoal} accessibilityRole="button" suppressHighlighting style={{ fontWeight: '600', color: C.brand }}>Change</Text> : null}
      </Text>
      <View style={[{ marginTop: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 8, overflow: 'hidden' }, soft && SOFT]}>
        <View accessible accessibilityLabel={`Today ${dash.answered_today} of ${goal} questions`}
          style={[s.row, { gap: 10, minHeight: 36, paddingHorizontal: 12 }]}>
          <Text style={{ fontSize: 13, color: C.muted }}>Today</Text>
          <View style={{ flex: 1, height: 7, backgroundColor: C.line, borderRadius: 4, overflow: 'hidden' }}>
            <View style={{ height: 7, width: `${todayPct}%`, backgroundColor: todayPct >= 100 ? C.ok : C.brand, borderRadius: 4 }} />
          </View>
          <Text style={{ fontSize: 13, color: C.muted }}><Text style={{ fontFamily: F.semi, fontSize: 15.5, color: C.ink }}>{dash.answered_today}</Text> of {goal}</Text>
        </View>
        {numbers.length > 0 && (
          <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line }}>
            {numbers.map(([v, k, press], i) => (
              <Pressable key={i} onPress={press} accessibilityRole="button" accessibilityLabel={`${v} ${k}`} android_ripple={{ color: C.brandLine }}
                style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
                <Text style={{ fontFamily: F.semi, fontSize: 15.5, lineHeight: 20, color: C.ink }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{v}</Text>
                <Text style={{ fontSize: 11.5, lineHeight: 16, color: C.muted }} numberOfLines={1} maxFontSizeMultiplier={1.1}>{k}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {children}
    </View>
  );
}

/** 2027-03-09 as 09/03/2027, and back. Empty for no date, null for something that is not a date. */
const shown = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
function toIso(text: string): string | null {
  if (!text.trim()) return '';
  const m = /^\s*(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})\s*$/.exec(text);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** The exam the student is preparing for, its date, and a daily question target. The same goal as on the website. */
export function GoalSheet({ goal, open, onClose, onSaved }: { goal: Goal | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  return (
    <Sheet title="My goal" open={open} onClose={onClose}>
      {open && <GoalForm goal={goal} onDone={() => { onClose(); onSaved(); }} />}
    </Sheet>
  );
}

function GoalForm({ goal, onDone }: { goal: Goal | null; onDone: () => void }) {
  const { session } = useAuth();
  const [exam, setExam] = useState(goal?.target_exam ?? '');
  const [date, setDate] = useState(shown(goal?.exam_date));
  const [daily, setDaily] = useState(String(goal?.daily_goal ?? 20));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const iso = toIso(date);
    if (iso === null) { setError('Write the exam date as day/month/year, like 09/03/2027.'); return; }
    if (!session) return;
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.from('student_goals').upsert({
      user_id: session.user.id,
      target_exam: exam.trim().slice(0, 120) || null,
      exam_date: iso || null,
      daily_goal: Math.min(500, Math.max(5, Math.round(Number(daily)) || 20)),
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (e) setError('Could not save. Check your internet and try again.');
    else onDone();
  }

  return (
    <View>
      <Text style={[s.label, { marginTop: 0 }]}>Exam you are preparing for</Text>
      <TextInput value={exam} onChangeText={setExam} maxLength={120} placeholder="e.g. UPSC EPFO Enforcement Officer" placeholderTextColor={C.muted}
        accessibilityLabel="Exam you are preparing for" style={s.input} />
      <Text style={s.label}>Exam date</Text>
      <TextInput value={date} onChangeText={setDate} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="Day/month/year" placeholderTextColor={C.muted}
        accessibilityLabel="Exam date" style={s.input} />
      <Text style={s.label}>Questions a day</Text>
      <TextInput value={daily} onChangeText={setDaily} maxLength={3} keyboardType="number-pad" accessibilityLabel="Questions a day" style={s.input} />
      {error ? <Notice text={error} /> : null}
      <Button title="Save goal" busy={busy} style={{ marginTop: 16 }} onPress={() => void save()} />
    </View>
  );
}

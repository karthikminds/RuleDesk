import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { clock, type DailyBoardData } from '../lib/dailyQuiz';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';
import { Sheet } from './NeatList';
import { Group, r } from './StudyRows';
import { Button, Icon, Notice, s } from './ui';

/**
 * Top 10 of one day's quiz, for logged-in students only: higher score first,
 * then less time. Shows a first name or the name a student picked, never an email.
 * `at` changes when the board should be read again.
 */
export function DailyBoard({ set, name, hidden, at }: { set: number; name: string | null; hidden: boolean; at?: unknown }) {
  const [board, setBoard] = useState<DailyBoardData | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [mine, setMine] = useState<{ name: string; hidden: boolean } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('daily_quiz_board', { p_set: set });
    setFailed(Boolean(error));
    if (!error) setBoard(data as DailyBoardData);
  }, [set]);
  useEffect(() => { void load(); }, [load, at]);

  const me = board?.me;
  return (
    <>
      <Group title="Today's top 10" right={{ label: 'My name', onPress: () => setEditing(true) }}>
        {!board ? <Text style={r.none}>{failed ? 'The top 10 could not load just now. Pull down to try again.' : 'Loading the top 10.'}</Text>
          : board.rows.length === 0 ? <Text style={r.none}>No scores yet. Take the quiz in Exam mode and yours will be the first.</Text>
            : (
              <>
                {board.rows.map((x, i) => <Place key={i} {...x} />)}
                {me && !me.in_top && <Place {...me} name="You" me own />}
                <Text style={[r.none, { fontSize: 13, paddingVertical: 10 }]}>
                  {board.students} {board.students === 1 ? 'student' : 'students'} so far. Higher score first, then less time.
                </Text>
              </>
            )}
      </Group>
      <Sheet title="Your name on the top 10" open={editing} onClose={() => setEditing(false)}>
        {editing && (
          <NameForm first={mine ?? { name: name ?? '', hidden }} onDone={(v) => { setMine(v); setEditing(false); void load(); }} />
        )}
      </Sheet>
    </>
  );
}

function Place({ place, name, score, total, seconds, me, own }: {
  place: number; name: string; score: number; total: number; seconds: number; me?: boolean; own?: boolean;
}) {
  const top = place <= 3;
  return (
    <View accessible accessibilityLabel={`Place ${place}, ${name}${me && !own ? ', you' : ''}, ${score} of ${total}, ${clock(seconds)}`}
      style={[r.row, r.line, { minHeight: 44 }, me && { backgroundColor: C.brandSoft }]}>
      <View style={[d.place, top && { backgroundColor: C.brand }]}>
        <Text style={[d.placeText, top && { color: '#fff' }]} maxFontSizeMultiplier={1.1}>{place}</Text>
      </View>
      <Text style={d.name} numberOfLines={1}>{name}{me && !own ? <Text style={{ fontWeight: '400', color: C.muted }}> (you)</Text> : null}</Text>
      <Text style={d.score}>{score}/{total}</Text>
      <Text style={d.time}>{clock(seconds)}</Text>
    </View>
  );
}

function NameForm({ first, onDone }: { first: { name: string; hidden: boolean }; onDone: (v: { name: string; hidden: boolean }) => void }) {
  const [name, setName] = useState(first.name);
  const [hidden, setHidden] = useState(first.hidden);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc('set_daily_quiz_name', { p_name: name, p_hide: hidden });
    setBusy(false);
    if (!e) { onDone({ name, hidden }); return; }
    setError(e.message.includes('BAD_NAME') ? 'Use 2 to 20 letters or numbers, without a link, phone number or email.'
      : 'Could not save. Check your internet and try again.');
  }

  return (
    <View>
      <Text style={[s.label, { marginTop: 0 }]}>Name to show</Text>
      <TextInput value={name} onChangeText={setName} maxLength={20} editable={!hidden} placeholder="Your first name" placeholderTextColor={C.muted}
        accessibilityLabel="Name to show" style={[s.input, hidden && { opacity: 0.6 }]} />
      <Text style={[s.muted, { marginTop: 6, fontSize: 13 }]}>Left empty, your first name shows. Your email never shows.</Text>
      <Pressable onPress={() => setHidden(!hidden)} accessibilityRole="checkbox" accessibilityState={{ checked: hidden }} style={[s.row, { minHeight: 48, marginTop: 6 }]}>
        <Icon name={hidden ? 'checkbox' : 'square-outline'} size={22} color={hidden ? C.brand : C.muted} />
        <Text style={s.body}>Hide my name</Text>
      </Pressable>
      {error ? <Notice text={error} /> : null}
      <Button title="Save" busy={busy} style={{ marginTop: 12 }} onPress={() => void save()} />
    </View>
  );
}

const d = StyleSheet.create({
  place: { minWidth: 26, height: 26, paddingHorizontal: 6, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.mutedSoft },
  placeText: { fontSize: 12, fontWeight: '600', color: C.ink2, fontVariant: ['tabular-nums'] },
  name: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '500', color: C.ink },
  score: { fontSize: 14, fontWeight: '600', color: C.ink, fontVariant: ['tabular-nums'] },
  time: { width: 62, textAlign: 'right', fontSize: 13, color: C.muted, fontVariant: ['tabular-nums'] },
});

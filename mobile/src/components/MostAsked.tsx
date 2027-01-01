import { router } from 'expo-router';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../lib/auth';
import {
  exams, placeOf, startAsked, type AskedExam, type AskedRule, type AskedSame, type AskedSimilar, type MostAskedData,
} from '../lib/mostAsked';
import { questionText } from '../lib/questionText';
import { C, F, R, SOFT } from '../lib/theme';
import { Button, Card, Chip, Icon, Notice, Tag, s } from './ui';

type Tab = 'rules' | 'same' | 'similar';

const NOTE: Record<Tab, string> = {
  rules: 'Rules asked in 8 or more exams. Press a rule to see the exams and years.',
  same: 'The same question, word for word, in 2 or more exams.',
  similar: 'The same point asked in different words, in 3 or more exams.',
};
const FIRST: Record<Tab, number> = { rules: 12, same: 10, similar: 10 };
const MORE = 20;

/** The Most asked half of Topics: the GFR test, then the three lists with a search and a subject filter. */
export default function MostAsked({ data }: { data: MostAskedData }) {
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>('rules');
  const [q, setQ] = useState('');
  const [book, setBook] = useState('');
  const [shown, setShown] = useState(FIRST);
  const [open, setOpen] = useState<string[]>(() => (data.rules[0] ? [`r${data.rules[0].key}`] : []));
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  const byId = useMemo(() => new Map(data.exams.map((e) => [e[0], e])), [data.exams]);
  const books = useMemo(() => [...new Set([...data.rules, ...data.same, ...data.similar].map((x) => x.book))].sort(), [data]);
  const years = data.exams.map((e) => e[3]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (b: string, ...texts: string[]) => {
    if (book && b !== book) return false;
    const all = texts.join(' ').toLowerCase();
    return words.every((w) => all.includes(w));
  };
  const lists = {
    rules: data.rules.filter((x) => hit(x.book, x.title, x.label, x.book, ...x.points.map((p) => p[0]))),
    same: data.same.filter((x) => hit(x.book, x.question, x.answer, x.label, x.book)),
    similar: data.similar.filter((x) => hit(x.book, x.point, x.label, x.book, ...x.ways.map((w) => w[0]))),
  };
  const total = lists[tab].length;
  const left = total - Math.min(total, shown[tab]);

  return (
    <View>
      <Text style={s.h1} accessibilityRole="header">What exams ask again and again</Text>
      <Text style={[s.muted, { marginTop: 4 }]}>
        Office rules from {data.exams.length} exams, {Math.min(...years)} to {Math.max(...years)}, with the exam and year for each.
      </Text>
      {!data.live && <Notice tone="brand" text="Preview: only admins can see this." />}

      {data.gfr_questions > 0 && (
        <View style={{ ...SOFT, backgroundColor: C.brand, padding: 16, marginTop: 14 }}>
          <Text style={[s.h2, { color: '#fff' }]}>GFR most asked test</Text>
          <Text style={[s.muted, { color: C.brandLine, marginTop: 2 }]}>
            {data.gfr_questions} questions, {data.gfr_questions} minutes, from the GFR rules that exams ask most.
          </Text>
          <Pressable onPress={() => startAsked('gfr', Boolean(session))} accessibilityRole="button"
            style={({ pressed }) => [s.btn, { backgroundColor: '#fff', marginTop: 12 }, pressed && { opacity: 0.85 }]}>
            <Text style={[s.btnText, { color: C.brandDark }]}>{session ? 'Start the test' : 'Log in to start'}</Text>
          </Pressable>
        </View>
      )}

      <View style={[s.row, { marginTop: 14, gap: 6, alignItems: 'stretch' }]}>
        {([['rules', 'By rule'], ['same', 'Same question'], ['similar', 'Similar questions']] as const).map(([k, label]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ ...SOFT, borderRadius: R.field, flex: 1, minHeight: 56, paddingHorizontal: 4, paddingVertical: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.brand : C.surface }}>
              <Text style={{ fontFamily: F.semi, fontSize: 18, color: on ? '#fff' : C.brand }}>{lists[k].length}</Text>
              <Text style={{ fontSize: 12.5, fontWeight: '600', textAlign: 'center', color: on ? '#fff' : C.ink2 }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[s.search, { marginTop: 10 }]}>
        <Icon name="search" size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search rules" placeholderTextColor={C.muted} accessibilityLabel="Search the lists" style={s.searchInput} />
        {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear the search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16, marginTop: 10 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
        <Chip label="All subjects" on={!book} onPress={() => setBook('')} />
        {books.map((b) => <Chip key={b} label={b} on={book === b} onPress={() => setBook(book === b ? '' : b)} />)}
      </ScrollView>

      <Text style={[s.muted, { marginTop: 12, marginBottom: 10 }]}>{total ? NOTE[tab] : 'Nothing found here. Try another word, subject or list.'}</Text>
      <View style={{ gap: 10 }}>
        {tab === 'rules' && lists.rules.slice(0, shown.rules).map((x) => (
          <RuleCard key={x.key} x={x} byId={byId} open={open.includes(`r${x.key}`)} toggle={() => toggle(`r${x.key}`)} signedIn={Boolean(session)} />
        ))}
        {tab === 'same' && lists.same.slice(0, shown.same).map((x) => (
          <SameCard key={x.id} x={x} byId={byId} open={open.includes(`s${x.id}`)} show={() => toggle(`s${x.id}`)} />
        ))}
        {tab === 'similar' && lists.similar.slice(0, shown.similar).map((x) => (
          <SimilarCard key={x.id} x={x} byId={byId} open={open.includes(`v${x.id}`)} show={() => toggle(`v${x.id}`)} />
        ))}
      </View>
      {left > 0 && (
        <Button title={`Show ${Math.min(left, MORE)} more`} kind="outline" style={{ marginTop: 14 }} onPress={() => setShown({ ...shown, [tab]: shown[tab] + MORE })} />
      )}
    </View>
  );
}

type ById = Map<number, AskedExam>;

/** The exams it came in, newest year first; each opens its paper. */
const Papers = memo(function Papers({ ids, byId }: { ids: number[]; byId: ById }) {
  const list = ids.map((i) => byId.get(i)).filter((e): e is AskedExam => Boolean(e));
  return (
    <View style={{ gap: 8 }}>
      {[...new Set(list.map((e) => e[3]))].sort((a, b) => b - a).map((y) => (
        <View key={y} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={{ width: 40, fontFamily: F.semi, fontSize: 14, lineHeight: 32, color: C.ink }}>{y}</Text>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {list.filter((e) => e[3] === y).map(([id, org, label, , slug]) => (
              <Pressable key={id} onPress={() => router.push({ pathname: '/paper/[slug]', params: { slug } })} accessibilityRole="link" hitSlop={3}
                style={({ pressed }) => [{ maxWidth: '100%', backgroundColor: C.brandSoft, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 }, pressed && { backgroundColor: C.brandLine }]}>
                <Text style={{ color: C.brand, fontSize: 13, lineHeight: 19 }}>{org}, {label.replace(` ${y}`, '')}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
});

function RuleCard({ x, byId, open, toggle, signedIn }: { x: AskedRule; byId: ById; open: boolean; toggle: () => void; signedIn: boolean }) {
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityState={{ expanded: open }} android_ripple={{ color: C.brandLine }}
        style={[s.row, { gap: 12, paddingHorizontal: 14, paddingVertical: 12 }]}>
        <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.semi, fontSize: 18, lineHeight: 21, color: C.brand }}>{x.exams.length}</Text>
          <Text style={{ fontSize: 11, lineHeight: 13, color: C.muted }}>exams</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.h3}>{x.title}</Text>
          <Text style={[s.muted, { fontSize: 13.5 }]}>{placeOf(x)}</Text>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={C.brand} />
      </Pressable>
      {open && (
        <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 14, gap: 14 }}>
          <View>
            <Text style={[s.h3, { fontSize: 15 }]}>What they ask</Text>
            {x.points.map(([point, n, note], i) => (
              <View key={point} style={{ flexDirection: 'row', gap: 10, justifyContent: 'space-between', paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.body, { fontSize: 14.5, lineHeight: 20 }]}>{point}</Text>
                  {note ? <Text style={{ color: C.warn, fontSize: 13, lineHeight: 18 }}>{note}</Text> : null}
                </View>
                <Text style={[s.muted, { fontSize: 13.5 }]}>{exams(n)}</Text>
              </View>
            ))}
          </View>
          <View>
            <Text style={[s.h3, { fontSize: 15, marginBottom: 6 }]}>Where it came</Text>
            <Papers ids={x.exams} byId={byId} />
          </View>
          <View>
            <Button title="Practise this rule" onPress={() => startAsked(x.key, signedIn)} />
            <Text style={[s.muted, { marginTop: 6, textAlign: 'center', fontSize: 13 }]}>
              {x.questions} questions from exams{x.chapters > 0 ? `, ${x.chapters} more from chapters` : ''}
            </Text>
          </View>
        </View>
      )}
    </Card>
  );
}

function Shell({ tag, tone, x, title, note, children }: { tag: string; tone: 'ok' | 'brand'; x: AskedSame | AskedSimilar; title: string; note: string; children: ReactNode }) {
  return (
    <Card style={{ padding: 14, gap: 10 }}>
      <View style={[s.row, { gap: 6, flexWrap: 'wrap' }]}>
        <Tag text={`${tag}, ${exams(x.exams.length)}`} tone={tone} />
        <Tag text={placeOf(x)} tone="muted" />
      </View>
      <Text style={[s.h3, { fontSize: 15, lineHeight: 21 }]}>{title}</Text>
      {note ? (
        <View style={{ backgroundColor: C.warnSoft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20 }}>{note}</Text>
        </View>
      ) : null}
      {children}
    </Card>
  );
}

function SameCard({ x, byId, open, show }: { x: AskedSame; byId: ById; open: boolean; show: () => void }) {
  return (
    <Shell tag="Same words" tone="ok" x={x} title={questionText(x.question)} note={x.note}>
      {open ? (
        <View style={{ backgroundColor: C.ruleBg, borderWidth: 1, borderColor: C.line, borderLeftWidth: 3, borderLeftColor: C.brand, borderRadius: 12, padding: 12 }}>
          {x.options?.map((o, i) => <Text key={i} style={[s.body, { fontSize: 14.5 }]}>{'ABCD'[i]}. {o}</Text>)}
          <Text style={[s.body, { fontSize: 14.5 }]}><Text style={{ fontWeight: '700' }}>Answer:</Text> {x.answer}</Text>
        </View>
      ) : <Button title="Show answer" kind="outline" onPress={show} />}
      <Papers ids={x.exams} byId={byId} />
    </Shell>
  );
}

function SimilarCard({ x, byId, open, show }: { x: AskedSimilar; byId: ById; open: boolean; show: () => void }) {
  return (
    <Shell tag="Similar" tone="brand" x={x} title={x.point} note={x.note}>
      {open ? (
        <>
          {x.ways.map(([question, answer], i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={[s.body, { color: C.muted }]}>•</Text>
              <Text style={[s.body, { flex: 1, fontSize: 14.5, color: C.ink2 }]}>{question} <Text style={{ fontWeight: '700', color: C.ink }}>{answer}</Text></Text>
            </View>
          ))}
          <Papers ids={x.exams} byId={byId} />
        </>
      ) : <Button title={`See how it was asked, ${x.ways.length} ${x.ways.length === 1 ? 'way' : 'ways'}`} kind="outline" onPress={show} />}
    </Shell>
  );
}

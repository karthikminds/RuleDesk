import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import PaperRow from '../../components/PaperRow';
import { Button, Card, Empty, Icon, Loading, Notice, SectionTitle, Tag, s } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { paperShareMessage } from '../../lib/paperShare';
import { SITE, supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';
import { PAPER_TYPE_LABEL, type PaperRowT } from '../../lib/types';

type Paper = PaperRowT & {
  org_id: string; status: string; access: string; focus: string; has_pdf: boolean | null; has_answer_pdf: boolean | null;
  organisations: { name: string; slug: string } | null;
};

type DescQ = {
  id: string; q_no: number; sub_part: string | null; q_label: string | null; question: string;
  marks: number | null; word_limit: number | null; topic_name: string | null;
  core_thesis: string | null; model_answer: string | null; rule_citation: string | null; locked: boolean;
};

const FOCUS: Record<string, string> = { office: 'Office and clerical', technical: 'Technical and domain', general: 'General (all posts)' };

export default function PaperScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { session } = useAuth();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [missing, setMissing] = useState(false);
  const [canOpen, setCanOpen] = useState<boolean | null>(null);
  const [qCount, setQCount] = useState(0);
  const [desc, setDesc] = useState<DescQ[] | null>(null);
  const [openQ, setOpenQ] = useState<string | null>(null);
  const [siblings, setSiblings] = useState<PaperRowT[]>([]);
  const [opening, setOpening] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('papers')
      // Never select('*'): some columns are not readable by visitors.
      .select('id,code,slug,org_id,status,title,post,exam_year,exam_date_text,paper_type,focus,access,has_pdf,has_answer_pdf,duration_min,question_count,organisations(name,slug)')
      .eq('slug', slug)
      .maybeSingle();
    if (error) { setOffline(true); return; }
    setOffline(false);
    if (!data) { setMissing(true); return; }
    const p = data as unknown as Paper;
    setPaper(p);

    // Everything after the paper itself is fetched at the same time: each
    // request goes to the database in Tokyo, so one after another was slow.
    const sibQ = supabase
      .from('papers')
      .select('id,code,slug,title,post,exam_year,exam_date_text,paper_type,question_count,duration_min,organisations(name)')
      .eq('org_id', p.org_id).neq('id', p.id).eq('status', 'published')
      .not('code', 'like', 'RD-MCQ-CH%')
      .order('exam_year', { ascending: false }).limit(4);
    const countQ = p.paper_type === 'objective'
      ? supabase.from('questions').select('id', { count: 'exact', head: true }).eq('paper_id', p.id)
      : null;
    const [okRes, countRes, sibRes] = await Promise.all([
      session ? supabase.rpc('can_open_paper', { p_paper: p.id }) : Promise.resolve({ data: false }),
      countQ,
      sibQ,
    ]);
    const ok = Boolean(okRes.data);
    setCanOpen(ok);
    if (countRes) setQCount(countRes.count ?? 0);
    setSiblings((sibRes.data ?? []) as unknown as PaperRowT[]);

    if (p.paper_type === 'descriptive' && ok) {
      const { data: d } = await supabase.rpc('descriptive_paper', { p_paper: p.id });
      setDesc((d ?? []) as DescQ[]);
    }
  }, [slug, session]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function openPaper() {
    if (!paper || !session) return;
    setOpening(true);
    setGateError(null);
    const { error } = await supabase.from('paper_views').insert({ user_id: session.user.id, paper_id: paper.id });
    setOpening(false);
    if (error && error.code !== '23505') {
      const m = error.message || '';
      setGateError(m.includes('FREE_LIMIT_REACHED')
        ? 'You have used all your free papers.'
        : m.includes('PASS_REQUIRED') ? 'This paper is part of RuleDesk Pass.' : 'Could not open this paper. Please try again.');
      return;
    }
    await load();
  }

  if (missing) return <Empty title="Paper not found" body="It may have been moved or taken down." />;
  if (offline && !paper) {
    return <Empty icon="cloud-offline-outline" title="Could not load this paper" body="Check your internet and try again." action={<Button title="Try again" onPress={() => void load()} />} />;
  }
  if (!paper || canOpen === null) return <Loading />;

  // Same rule as the test screen: the paper's own time, else one minute a question.
  const minutes = paper.duration_min || Math.max(1, qCount);
  const facts: [string, string][] = [
    ['Paper type', PAPER_TYPE_LABEL[paper.paper_type]],
    ...(paper.paper_type === 'objective' && qCount > 0 ? [['Questions', String(qCount)] as [string, string]] : []),
    ...(paper.paper_type === 'objective' && qCount > 0 ? [['Time', `${minutes} min`] as [string, string]] : []),
    ['Exam', paper.exam_date_text ?? String(paper.exam_year)],
    ...(FOCUS[paper.focus] ? [['Posts', FOCUS[paper.focus]] as [string, string]] : []),
  ];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.pad}>
      <Stack.Screen options={{ title: paper.code }} />
      <Card>
        {paper.organisations?.name ? <Tag text={paper.organisations.name} /> : null}
        <Text style={[s.h1, { fontSize: 21, lineHeight: 28, marginTop: 10 }]}>{paper.title}</Text>
        <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: C.line }}>
          {facts.map(([k, v]) => (
            <View key={k} style={[s.row, { justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line }]}>
              <Text style={s.muted}>{k}</Text>
              <Text style={[s.body, { fontWeight: '600', flexShrink: 1, textAlign: 'right', marginLeft: 12 }]}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={{ marginTop: 16, gap: 10 }}>
          {!session ? (
            <>
              <Text style={s.muted}>Log in free to take this paper in Practice or Exam mode and see the answers.</Text>
              <Button title="Log in to start" icon="log-in-outline" onPress={() => router.push('/login')} />
            </>
          ) : !canOpen ? (
            <>
              <Text style={s.muted}>Open this paper to take it as a test. Once opened it stays open for you.</Text>
              <Button title="Open paper" busy={opening} onPress={openPaper} />
              {gateError && <Notice text={gateError} tone="warn" />}
            </>
          ) : paper.paper_type === 'objective' ? (
            qCount > 0 ? (
              <>
                <Button
                  title="Start the test"
                  icon="play"
                  onPress={() => router.push({ pathname: '/test', params: { kind: 'paper', slug: paper.slug } })}
                />
                <Text style={[s.muted, { fontSize: 13 }]}>Practice mode with answers as you go, or a {minutes}-minute exam. No negative marks.</Text>
              </>
            ) : (
              <Notice text="This paper's questions are not loaded yet." tone="brand" />
            )
          ) : null}
          {(paper.has_pdf || paper.has_answer_pdf) && (
            <Button
              title="View the paper PDF on ruledesk.in"
              kind="outline"
              icon="open-outline"
              onPress={() => WebBrowser.openBrowserAsync(`${SITE}/paper/${paper.slug}`)}
            />
          )}
          {(paper.has_pdf || paper.has_answer_pdf) && (
            <Text style={[s.muted, { fontSize: 12 }]}>The PDF opens on the website. If it asks, log in there with the same account.</Text>
          )}
          {/* A draft or hidden paper opens for the admin only, so there is no link to share. */}
          {paper.status === 'published' && (
            <Button
              title="Share this paper"
              kind="ghost"
              icon="share-social-outline"
              onPress={() => {
                const count = paper.paper_type === 'descriptive' ? desc?.length ?? 0 : qCount;
                void Share.share({ message: paperShareMessage({ ...paper, count }) }).catch(() => {});
              }}
            />
          )}
        </View>
      </Card>

      {paper.paper_type === 'descriptive' && canOpen && desc && (
        <>
          <SectionTitle title="Questions and model answers" />
          {desc.length === 0 ? <Text style={s.muted}>The written answers are not loaded yet.</Text> : desc.map((d) => {
            const open = openQ === d.id;
            return (
              <Card key={d.id} style={{ marginBottom: 10 }}>
                <Pressable onPress={() => setOpenQ(open ? null : d.id)}>
                  <View style={[s.row, { alignItems: 'flex-start' }]}>
                    <Text style={[s.h3, { color: C.brand }]}>{d.q_label ?? `Q${d.q_no}${d.sub_part ?? ''}`}</Text>
                    <Text style={[s.body, { flex: 1 }]}>{d.question}</Text>
                    <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
                  </View>
                  {(d.marks || d.word_limit) ? (
                    <Text style={[s.muted, { fontSize: 13, marginTop: 6 }]}>
                      {[d.marks ? `${d.marks} marks` : null, d.word_limit ? `${d.word_limit} words` : null].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </Pressable>
                {open && (
                  <View style={{ marginTop: 12, backgroundColor: C.ruleBg, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: C.line }}>
                    {d.locked ? (
                      <Text style={s.muted}>The model answer is part of RuleDesk Pass.</Text>
                    ) : (
                      <>
                        {d.core_thesis ? <Text style={[s.body, { fontWeight: '700' }]}>{d.core_thesis}</Text> : null}
                        {d.model_answer ? <Text style={[s.body, { marginTop: 8 }]}>{d.model_answer}</Text> : <Text style={s.muted}>No model answer yet.</Text>}
                        {d.rule_citation ? <Text style={[s.muted, { marginTop: 8 }]}><Text style={{ fontWeight: '700', color: C.ink }}>Rule position: </Text>{d.rule_citation}</Text> : null}
                      </>
                    )}
                  </View>
                )}
              </Card>
            );
          })}
        </>
      )}

      {siblings.length > 0 && (
        <>
          <SectionTitle title={`More from ${paper.organisations?.name ?? 'this organisation'}`} />
          {siblings.map((p) => <PaperRow key={p.id} p={p} />)}
        </>
      )}
    </ScrollView>
  );
}

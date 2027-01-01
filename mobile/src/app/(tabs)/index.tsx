import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DailyQuizBand } from '../../components/DailyQuizBand';
import { HomePaperRow, VacancyRow } from '../../components/NeatList';
import { NewVersion } from '../../components/NewVersion';
import { SearchButton } from '../../components/SearchButton';
import { GoalSheet, StudyTop, type Dash } from '../../components/StudyTop';
import { Button, Icon, Logo, Notice, s } from '../../components/ui';
import { allRows } from '../../lib/allRows';
import { useAuth } from '../../lib/auth';
import { isFresh, readCache, writeCache } from '../../lib/cache';
import { EXAM_MODELS } from '../../lib/mockTests';
import { openSearch } from '../../lib/openSearch';
import { searchList, searchText } from '../../lib/searchWords';
import { shortName } from '../../lib/shortName';
import { openStudy } from '../../lib/studySections';
import { CHAPTER_CODE_LIKE, SITE, supabase } from '../../lib/supabase';
import { C, F, SOFT, fmt } from '../../lib/theme';
import { freshVacancies, savedVacancies, todayIST, vacancyItems, type VacancyData } from '../../lib/vacancies';

/** Posts in "Papers by post", as on the website's home page: the search word, and a shorter name where the full one is long. */
const POSTS: [string, string?][] = [
  ['Superintendent'], ['Technician'], ['Junior Assistant'], ['Assistant Registrar'], ['Section Officer'],
  ['Technical Assistant'], ['Junior Secretariat Assistant', 'Jr. Secretariat Asst.'], ['Stenographer'],
];

const web = (path: string) => () => void WebBrowser.openBrowserAsync(`${SITE}${path}`);
const MORE: [string, string, () => void][] = [
  ['Mock tests', `${EXAM_MODELS.length} exam patterns`, () => router.navigate({ pathname: '/topics', params: { to: 'mock', at: String(Date.now()) } })],
  ['Discussion Desk', 'Ask about a question', web('/discuss')],
  ['Pay calculator', '8th Pay Commission', () => router.push('/pay-calculator')],
  ['Upload a paper', 'Share one we don’t have', web('/contribute')],
];

/** Boxes in "Papers by organisation". Institutes of one family (all IITs) share a box. */
const ORG_BOXES = 8;

/** Rows in the short list under the search box, for each tab. */
const LIST_ROWS = 6;
type NewPaper = { slug: string; post: string; org: string; year: number };
type Org = { name: string; slug: string; n: number };
type Pub = { recent: NewPaper[]; papers: number; orgs: Org[]; posts: [string, number][] };
/** Where the lists are kept on the phone ('home:lists' held an older shape). */
const KEEP = 'home:lists2';

/** One box for each short name. A single institute opens its papers, a family opens a search for its name. */
function orgBoxes(orgs: Org[]) {
  const m = new Map<string, Org[]>();
  for (const o of orgs) m.set(shortName(o.name), [...(m.get(shortName(o.name)) ?? []), o]);
  // A family's count is that of the search it opens, which also finds NITs under their own names (MANIT, SVNIT).
  const inSearch = (short: string) => searchList(orgs, (o) => searchText(o.name, shortName(o.name)), short).found;
  return [...m].map(([short, own]) => ({ short, list: own.length > 1 ? inSearch(short) : own }))
    .map((b) => ({ ...b, n: b.list.reduce((t, o) => t + o.n, 0) }))
    .sort((a, b) => b.n - a.n || a.short.localeCompare(b.short)).slice(0, ORG_BOXES);
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [pub, setPub] = useState<Pub | null>(null);
  const [allOrgs, setAllOrgs] = useState(false);
  const [tab, setTab] = useState<'v' | 'p'>('v');
  const [dash, setDash] = useState<Dash | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [jobs, setJobs] = useState<VacancyData | null>(null);

  const uid = session?.user.id ?? null;
  type Mine = { dash: Dash | null; name: string | null };

  // Show the last copy at once, then refresh it.
  useEffect(() => {
    void readCache<Pub>(KEEP).then((c) => { if (c) setPub((x) => x ?? c); });
  }, []);
  useEffect(() => {
    if (!uid) { setDash(null); setName(null); return; }
    void readCache<Mine>(`u:${uid}:home`).then((c) => {
      if (!c) return;
      setDash((d) => d ?? c.dash);
      setName((n) => n ?? c.name);
    });
  }, [uid]);

  /** Papers list and totals: the same for everyone, so refreshed at most every 5 minutes. */
  const loadPublic = useCallback(async (force: boolean) => {
    if (!force && isFresh(KEEP, 300_000)) return;
    const { data, error } = await allRows<unknown>((from, to) => supabase.from('papers')
      .select('slug,title,post,exam_year,org_id,organisations(name,slug)')
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('created_at', { ascending: false }).order('code').range(from, to));
    setOffline(Boolean(error));
    if (error || !data) return;
    const all = data as unknown as {
      slug: string; title: string | null; post: string | null; exam_year: number; org_id: string;
      organisations: { name: string; slug: string } | null;
    }[];
    // The newest paper of each organisation, so the list isn't one series.
    const seen = new Set<string>();
    const newest = all.filter((p) => !seen.has(p.org_id) && Boolean(seen.add(p.org_id))).slice(0, LIST_ROWS)
      .map((p) => ({ slug: p.slug, post: p.post || p.title || '', org: p.organisations?.name ?? '', year: p.exam_year }));
    const orgs = new Map<string, Org>();
    for (const { organisations: o } of all) if (o) orgs.set(o.slug, { ...o, n: (orgs.get(o.slug)?.n ?? 0) + 1 });
    const posts = POSTS.map(([p]): [string, number] => {
      const word = p.toLowerCase();
      return [p, all.filter((r) => (r.post ?? '').toLowerCase().includes(word) || (r.title ?? '').toLowerCase().includes(word)).length];
    });
    const fresh: Pub = {
      recent: newest, papers: all.length, posts: posts.filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1]),
      orgs: [...orgs.values()].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
    };
    setPub(fresh);
    writeCache(KEEP, fresh);
  }, []);

  /** Your progress: changes after every test, so loaded each time Home is shown. */
  const loadMine = useCallback(async () => {
    if (!uid) return;
    const [{ data: d, error: e }, { data: prof }] = await Promise.all([
      supabase.rpc('my_dashboard'),
      supabase.from('profiles').select('full_name').eq('id', uid).maybeSingle(),
    ]);
    if (e) return;
    const mine: Mine = { dash: (d ?? null) as Dash | null, name: prof?.full_name?.trim().split(/\s+/)[0] || null };
    setDash(mine.dash);
    setName(mine.name);
    writeCache(`u:${uid}:home`, mine);
  }, [uid]);

  const loadJobs = useCallback(async (force: boolean) => {
    const fresh = await freshVacancies(force);
    if (fresh) setJobs(fresh);
  }, []);
  useEffect(() => { void savedVacancies().then((d) => setJobs((x) => x ?? d)); }, []);

  const load = useCallback(async (force = false) => {
    await Promise.all([loadPublic(force), loadMine(), loadJobs(force)]);
  }, [loadPublic, loadMine, loadJobs]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(true); setRefreshing(false); };
  /** The Papers tab, with a word typed in or one organisation picked. */
  const openPapers = (word: string, org = '') => router.navigate({ pathname: '/papers', params: { q: word, org, at: String(Date.now()) } });
  const search = (text: string) => { if (text.trim()) openSearch(text); };

  const today = todayIST();
  const openJobs = useMemo(() => (jobs ? vacancyItems(jobs, today) : []).filter((v) => v.bucket !== 'closed'), [jobs, today]);
  // The ones with a fixed last date, closing soonest first.
  const closing = openJobs.filter((v) => v.left !== null).slice(0, LIST_ROWS);

  return (
    <ScrollView
      style={s.screen}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.brand]} />}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[s.row, { backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 10 }]}>
        <Logo size={32} />
        <Text style={{ flex: 1, fontFamily: F.bold, fontSize: 21, color: C.ink }}>RuleDesk<Text style={{ color: C.brand }}>.in</Text></Text>
        <SearchButton />
      </View>
      <View style={{ backgroundColor: C.brandSoft, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 15 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 18.5, lineHeight: 25, color: C.ink }}>
          Question papers for central government jobs, with the rule behind every answer
        </Text>
        <Text style={{ marginTop: 6, fontSize: 13.5, lineHeight: 19, color: C.muted }}>
          Take them as timed tests and see the FR, GFR, CCS or CSMOP provision each answer rests on.
        </Text>
        <View style={[s.search, { marginTop: 12 }]}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => search(q)}
            returnKeyType="search"
            placeholder="Junior Assistant, NIT, leave…"
            placeholderTextColor={C.muted}
            accessibilityLabel="Search RuleDesk"
            style={s.searchInput}
          />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 24 }}>
        <NewVersion />
        <View style={[h.box, SOFT]}>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line }}>
            {([['v', 'Vacancies', 'briefcase-outline'], ['p', 'Question papers', 'document-text-outline']] as const).map(([k, title, icon]) => {
              const on = tab === k;
              return (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                  style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderBottomWidth: 3, borderBottomColor: on ? C.brand : 'transparent', paddingTop: 3 }}>
                  <Icon name={icon} size={18} color={on ? C.brand : C.muted} />
                  <Text style={{ fontSize: 15, fontWeight: '600', color: on ? C.brand : C.muted }}>{title}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ minHeight: 44 * LIST_ROWS }}>
            {tab === 'v'
              ? closing.map((v, i) => <VacancyRow key={v.a.href} v={v} first={i === 0} />)
              : (pub?.recent ?? []).map((p, i) => <HomePaperRow key={p.slug} p={p} first={i === 0} />)}
          </View>
          <View style={{ padding: 12, borderTopWidth: 1, borderTopColor: C.line }}>
            {tab === 'v'
              ? <Button title={openJobs.length ? `See all ${openJobs.length} vacancies` : 'See all vacancies'} kind="outline" style={h.round} onPress={() => router.push('/vacancies')} />
              : <Button title={pub ? `See all ${fmt(pub.papers)} papers` : 'See all papers'} kind="outline" style={h.round} onPress={() => openPapers('')} />}
          </View>
        </View>
        <DailyQuizBand />
        {offline && <Notice text="No internet connection. Pull down to try again." />}
        {session && dash ? (
          <View style={{ marginHorizontal: -16, marginTop: 16 }}>
            <StudyTop dash={dash} name={name} go={openStudy} onGoal={() => setGoalOpen(true)} />
            <GoalSheet goal={dash.goal} open={goalOpen} onClose={() => setGoalOpen(false)} onSaved={() => void loadMine()} />
          </View>
        ) : !session ? (
          <View style={[h.box, SOFT, h.login]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, lineHeight: 20, fontWeight: '600', color: C.ink }}>Take tests, keep your mistakes</Text>
              <Text style={{ fontSize: 13, lineHeight: 18, color: C.muted }}>Free login</Text>
            </View>
            <Button title="Log in" style={[h.round, { minHeight: 44 }]} onPress={() => router.push('/login')} />
          </View>
        ) : null}

        {pub && pub.orgs.length > 0 && (
          <Part title="Papers by organisation" first={Boolean(session && dash)} more={allOrgs ? 'Show less' : `See all ${pub.orgs.length}`} expanded={allOrgs} onMore={() => setAllOrgs(!allOrgs)}>
            <View style={h.grid}>
              {orgBoxes(pub.orgs).map((b) => (
                <Pressable key={b.short} accessibilityRole="button" android_ripple={{ color: C.brandLine }}
                  accessibilityLabel={`${b.list.length > 1 ? `All ${b.short}` : b.list[0].name}, ${b.n} papers`}
                  onPress={() => (b.list.length > 1 ? openPapers(b.short) : openPapers('', b.list[0].slug))}
                  style={({ pressed }) => [h.box, SOFT, h.org, pressed && { backgroundColor: C.brandSoft }]}>
                  <Text style={{ fontFamily: F.semi, fontSize: 17, lineHeight: 22, color: C.brand }} numberOfLines={1} maxFontSizeMultiplier={1.1}>{b.short}</Text>
                  <Text style={h.small} numberOfLines={1} maxFontSizeMultiplier={1.1}>{b.n} papers</Text>
                </Pressable>
              ))}
            </View>
            {allOrgs && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
                {pub.orgs.map((o) => (
                  <Pressable key={o.slug} accessibilityRole="button" onPress={() => openPapers('', o.slug)} style={{ width: '50%', minHeight: 40, justifyContent: 'center', paddingRight: 10 }}>
                    <Text style={{ fontSize: 13, lineHeight: 18, color: C.ink }}>{o.name} <Text style={{ color: C.muted }}>{o.n}</Text></Text>
                  </Pressable>
                ))}
              </View>
            )}
          </Part>
        )}

        {pub && pub.posts.length > 0 && (
          <Part title="Papers by post" more="See all" onMore={() => openPapers('')}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, columnGap: 6 }}>
              {pub.posts.map(([p, k]) => (
                <Pressable key={p} accessibilityRole="button" accessibilityLabel={`${p}, ${k} papers`} onPress={() => openPapers(p)}
                  style={({ pressed }) => [h.post, SOFT, h.round, pressed && { backgroundColor: C.brandSoft }]}>
                  <Text style={{ fontSize: 13, fontWeight: '500', color: C.ink }} maxFontSizeMultiplier={1.2}>{POSTS.find(([w]) => w === p)?.[1] ?? p}</Text>
                  <View style={h.count}><Text style={{ fontSize: 12, fontWeight: '600', color: C.brand }} maxFontSizeMultiplier={1.1}>{k}</Text></View>
                </Pressable>
              ))}
            </View>
          </Part>
        )}

        <Part title="More on RuleDesk">
          <View style={[h.box, SOFT, { flexDirection: 'row', flexWrap: 'wrap' }]}>
            {MORE.map(([title, line, go], i) => (
              <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} onPress={go} android_ripple={{ color: C.brandLine }}
                style={{ width: '50%', paddingHorizontal: 12, paddingVertical: 9, borderColor: C.line, borderLeftWidth: i % 2, borderTopWidth: i > 1 ? 1 : 0 }}>
                <Text style={{ fontSize: 13.5, lineHeight: 20, fontWeight: '600', color: C.ink }} numberOfLines={1}>{title}</Text>
                <Text style={h.small} numberOfLines={1}>{line}</Text>
              </Pressable>
            ))}
          </View>
        </Part>
      </View>
    </ScrollView>
  );
}

/** One part of the screen: its name, a link beside it, and its content. */
function Part({ title, more, expanded, onMore, first, children }: {
  title: string; more?: string; expanded?: boolean; onMore?: () => void; first?: boolean; children: ReactNode;
}) {
  return (
    <View style={first ? { marginTop: 2 } : { marginTop: 16, borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50 }}>
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: F.semi, fontSize: 18.5, color: C.ink }}>{title}</Text>
        {more && (
          <Pressable onPress={onMore} hitSlop={12} accessibilityRole="button" accessibilityState={expanded === undefined ? {} : { expanded }} accessibilityLabel={`${more}, ${title}`}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: C.brand }}>{more}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

const h = StyleSheet.create({
  box: { backgroundColor: C.surface, overflow: 'hidden' },
  round: { borderRadius: 999 },
  login: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingVertical: 11, paddingHorizontal: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  org: { flexBasis: '22%', flexGrow: 1, height: 58, alignItems: 'center', justifyContent: 'center' },
  small: { fontSize: 12, lineHeight: 17, color: C.muted },
  post: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: 12, paddingRight: 5, backgroundColor: C.surface },
  count: { minWidth: 27, height: 28, paddingHorizontal: 4, borderRadius: 999, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
});

import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { CountLine, FilterBox, Pager, PaperGroupRow } from '../../components/NeatList';
import { Empty, Icon, Notice, s } from '../../components/ui';
import { isFresh, readCache, writeCache } from '../../lib/cache';
import { groupPapers, loadPapers, searchPapers, type PaperItem } from '../../lib/paperList';
import { C, fmt } from '../../lib/theme';
import { PAPER_TYPE_LABEL } from '../../lib/types';

/** Entries to a page; all shifts of one exam are one entry. */
const PAGE = 15;
const KEY = 'papers:all';
const FOCUS: Record<string, string> = { office: 'Office and clerical', technical: 'Technical and domain', general: 'General (all posts)' };
const NONE = { org: '', year: '', type: '', focus: '' };

/** The values of one field with how many papers have each. */
function choices(papers: PaperItem[], value: (p: PaperItem) => string, label: (p: PaperItem) => string): [string, string][] {
  const m = new Map<string, { label: string; n: number }>();
  for (const p of papers) {
    const e = m.get(value(p));
    if (e) e.n += 1;
    else m.set(value(p), { label: label(p), n: 1 });
  }
  return [...m].map(([v, e]) => [v, `${e.label} (${fmt(e.n)})`]);
}

export default function Papers() {
  const params = useLocalSearchParams<{ q?: string; org?: string; at?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [f, setF] = useState({ ...NONE, org: params.org ?? '' });
  const [page, setPage] = useState(1);
  const [papers, setPapers] = useState<PaperItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // A search or an organisation from Home starts afresh; `at` changes each time, so the same one works twice.
  useEffect(() => {
    if (params.q !== undefined) { setQ(params.q); setF({ ...NONE, org: params.org ?? '' }); setPage(1); }
  }, [params.q, params.org, params.at]);

  /** The whole list is kept on the phone, so filters and search answer at once, offline too. */
  const load = useCallback(async (force: boolean) => {
    if (!force && isFresh(KEY, 300_000)) return;
    const fresh = await loadPapers();
    setFailed(!fresh);
    if (fresh) { setPapers(fresh); writeCache(KEY, fresh); }
  }, []);
  useEffect(() => {
    void readCache<PaperItem[]>(KEY).then((c) => { if (c?.length) setPapers((x) => x ?? c); });
    void load(false);
  }, [load]);

  const all = useMemo(() => papers ?? [], [papers]);
  const list = useMemo(() => searchPapers(all.filter((p) => (!f.org || p.orgSlug === f.org) && (!f.year || String(p.year) === f.year)
    && (!f.type || p.type === f.type) && (!f.focus || p.focus === f.focus)), q), [all, f, q]);
  const entries = useMemo(() => groupPapers(list), [list]);
  const options = useMemo(() => ({
    org: choices(all, (p) => p.orgSlug, (p) => p.org).sort((a, b) => a[1].toLowerCase().localeCompare(b[1].toLowerCase())),
    year: choices(all, (p) => String(p.year), (p) => String(p.year)).sort((a, b) => b[0].localeCompare(a[0])),
    type: choices(all, (p) => p.type, (p) => PAPER_TYPE_LABEL[p.type]),
    focus: choices(all, (p) => p.focus, (p) => FOCUS[p.focus] ?? p.focus),
  }), [all]);

  const pages = Math.max(1, Math.ceil(entries.length / PAGE));
  const at = Math.min(page, pages);
  const filtered = Boolean(q.trim() || f.org || f.year || f.type || f.focus);
  const set = (k: keyof typeof NONE) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const toPage = (p: number) => { setPage(p); scroll.current?.scrollTo({ y: 0, animated: false }); };

  return (
    <View style={s.screen}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} colors={[C.brand]}
          onRefresh={async () => { setRefreshing(true); await load(true); setRefreshing(false); }} />}
      >
        <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 14, paddingVertical: 12, gap: 8 }}>
          <View style={s.search}>
            <Icon name="search" size={18} color={C.muted} />
            <TextInput value={q} onChangeText={(t) => { setQ(t); setPage(1); }} returnKeyType="search" autoCorrect={false}
              placeholder="Post, organisation or RD code" placeholderTextColor={C.muted} accessibilityLabel="Search papers" style={s.searchInput} />
            {q ? <Pressable onPress={() => { setQ(''); setPage(1); }} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <FilterBox label="All organisations" value={f.org} options={options.org} onChange={set('org')} />
            <FilterBox label="All years" value={f.year} options={options.year} onChange={set('year')} />
            <FilterBox label="All paper types" value={f.type} options={options.type} onChange={set('type')} />
            <FilterBox label="All post types" value={f.focus} options={options.focus} onChange={set('focus')} />
          </View>
        </View>

        <View style={{ paddingHorizontal: 14, paddingBottom: 28 }}>
          {failed && <Notice text="Could not load the latest papers. Check your internet and pull down to try again." tone={papers ? 'warn' : 'bad'} />}
          {!papers ? (failed ? null : <ActivityIndicator size="large" color={C.brand} style={{ marginTop: 40 }} />) : (
            <>
              <CountLine count={list.length} text={list.length === 1 ? 'paper' : 'papers'} right=""
                onClear={filtered ? () => { setQ(''); setF(NONE); setPage(1); } : undefined} />
              {entries.slice((at - 1) * PAGE, at * PAGE).map((g) => <PaperGroupRow key={g.papers[0].code} g={g} />)}
              {entries.length === 0 && <Empty title="No paper matches this" body="Try another word, or clear the filters." />}
              <Pager page={at} pages={pages} onPage={toPage} />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

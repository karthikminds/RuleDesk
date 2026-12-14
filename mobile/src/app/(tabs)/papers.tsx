import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PaperRow from '../../components/PaperRow';
import { Empty, Icon, Notice, s } from '../../components/ui';
import { readCache, writeCache } from '../../lib/cache';
import { CHAPTER_CODE_LIKE, supabase } from '../../lib/supabase';
import { C, fmt } from '../../lib/theme';
import type { PaperRowT } from '../../lib/types';

const PAGE = 20;
type Org = { id: string; slug: string; name: string };
type Filter = 'all' | 'objective' | 'descriptive' | 'cgl26';
const FILTERS: [Filter, string][] = [
  ['all', 'All papers'], ['objective', 'Objective'], ['descriptive', 'Descriptive'], ['cgl26', 'SSC CGL 2026 series'],
];

/** Keeps a search term from breaking the database filter. */
const clean = (t: string) => t.replace(/[,()%*\\]/g, ' ').trim();

export default function Papers() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [term, setTerm] = useState(params.q ?? '');
  const [filter, setFilter] = useState<Filter>('all');
  const [org, setOrg] = useState<Org | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgOpen, setOrgOpen] = useState(false);
  const [rows, setRows] = useState<PaperRowT[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);
  const [reload, setReload] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (params.q !== undefined) { setQ(params.q); setTerm(params.q); }
  }, [params.q]);

  useEffect(() => {
    (async () => {
      if (orgs.length) return;
      const saved = await readCache<Org[]>('papers:orgs');
      if (saved?.length) setOrgs((x) => (x.length ? x : saved));
      const [{ data: o, error: e1 }, { data: used, error: e2 }] = await Promise.all([
        supabase.from('organisations').select('id,slug,name').order('name'),
        supabase.from('papers').select('org_id').eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE).range(0, 9999),
      ]);
      if (e1 || e2) return;
      const have = new Set((used ?? []).map((r) => r.org_id));
      const list = ((o ?? []) as Org[]).filter((x) => have.has(x.id));
      setOrgs(list);
      writeCache('papers:orgs', list);
    })();
  }, [reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchPage = useCallback(async (from: number) => {
    let query = supabase
      .from('papers')
      .select('id,code,slug,title,post,exam_year,exam_date_text,paper_type,question_count,duration_min,organisations(name,slug)', { count: 'exact' })
      .eq('status', 'published').not('code', 'like', CHAPTER_CODE_LIKE)
      .order('exam_year', { ascending: false }).order('code', { ascending: false })
      .range(from, from + PAGE - 1);
    if (filter === 'objective' || filter === 'descriptive') query = query.eq('paper_type', filter);
    if (filter === 'cgl26') query = query.like('code', 'RD-CGL26-%');
    if (org) query = query.eq('org_id', org.id);
    const t = clean(term);
    if (t) query = query.or(`title.ilike.%${t}%,post.ilike.%${t}%,code.ilike.%${t}%`);
    return query;
  }, [filter, org, term]);

  // The first page of the plain list is saved, so it shows at once next time.
  const plain = filter === 'all' && !org && !clean(term);

  useEffect(() => {
    const id = ++reqId.current;
    let showedSaved = false;
    let fetched = false;
    setError(null);
    if (!refreshing) {
      setLoading(true);
      if (plain) {
        void readCache<{ rows: PaperRowT[]; total: number }>('papers:first').then((c) => {
          if (c && !fetched && id === reqId.current && c.rows.length) { showedSaved = true; setRows(c.rows); setTotal(c.total); setLoading(false); }
        });
      }
    }
    fetchPage(0).then(({ data, error: e, count }) => {
      if (id !== reqId.current) return;
      fetched = true;
      setRefreshing(false);
      setLoading(false);
      if (e) {
        setError('Could not load papers. Check your internet and pull down to try again.');
        if (!showedSaved) { setRows([]); setTotal(null); }
        return; // a saved copy that is already showing stays on screen
      }
      const list = (data ?? []) as unknown as PaperRowT[];
      setRows(list);
      setTotal(count ?? null);
      if (plain) writeCache('papers:first', { rows: list, total: count ?? list.length });
    });
  }, [fetchPage, reload]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadMore() {
    if (more || loading || total === null || rows.length >= total) return;
    setMore(true);
    const id = reqId.current;
    const { data, error: e } = await fetchPage(rows.length);
    if (id === reqId.current && !e) setRows((r) => [...r, ...((data ?? []) as unknown as PaperRowT[])]);
    setMore(false);
  }

  const chip = (on: boolean, label: string, onPress: () => void, icon?: boolean) => (
    <Pressable
      key={label}
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 4,
        paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1,
        borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brand : C.surface,
      }}
    >
      <Text style={{ color: on ? '#fff' : C.ink2, fontWeight: '600', fontSize: 13 }}>{label}</Text>
      {icon && <Icon name="chevron-down" size={14} color={on ? '#fff' : C.muted} />}
    </Pressable>
  );

  return (
    <View style={s.screen}>
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingTop: 10 }}>
        <View style={{ marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12 }}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onSubmitEditing={() => setTerm(q)}
            returnKeyType="search"
            placeholder="Search papers, posts, RD codes"
            placeholderTextColor={C.muted}
            style={{ flex: 1, fontSize: 16, paddingVertical: 10, paddingHorizontal: 8, color: C.ink }}
          />
          {q ? <Pressable onPress={() => { setQ(''); setTerm(''); }} hitSlop={10}><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
          {chip(Boolean(org), org ? org.name : 'Organisation', () => setOrgOpen(true), true)}
          {FILTERS.map(([v, label]) => chip(filter === v, label, () => setFilter(v)))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={{ padding: 40 }}><ActivityIndicator size="large" color={C.brand} /></View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PaperRow p={item} />}
          contentContainerStyle={s.pad}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setReload((n) => n + 1); }} colors={[C.brand]} />}
          ListHeaderComponent={
            <>
              {error && <Notice text={error} />}
              {total !== null && total > 0 && (
                <Text style={[s.muted, { marginBottom: 10 }]}>{fmt(total)} {total === 1 ? 'paper' : 'papers'}</Text>
              )}
            </>
          }
          ListEmptyComponent={error ? undefined : <Empty title="No papers found" body="Try another word, or clear the filters." />}
          ListFooterComponent={more ? <ActivityIndicator color={C.brand} style={{ marginVertical: 16 }} /> : undefined}
        />
      )}

      <Modal visible={orgOpen} animationType="slide" onRequestClose={() => setOrgOpen(false)}>
        <View style={[s.screen, { paddingTop: insets.top }]}>
          <View style={[s.row, { justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.surface }]}>
            <Text style={s.h2}>Organisation</Text>
            <Pressable onPress={() => setOrgOpen(false)} hitSlop={12}><Icon name="close" size={26} /></Pressable>
          </View>
          <FlatList
            data={[{ id: '', slug: '', name: 'All organisations' }, ...orgs]}
            keyExtractor={(o) => o.id || 'all'}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item }) => {
              const on = (org?.id ?? '') === item.id;
              return (
                <Pressable
                  onPress={() => { setOrg(item.id ? item : null); setOrgOpen(false); }}
                  style={[s.row, { justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.surface }]}
                >
                  <Text style={[s.body, { flex: 1 }, on && { color: C.brand, fontWeight: '700' }]}>{item.name}</Text>
                  {on && <Icon name="checkmark" size={20} color={C.brand} />}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

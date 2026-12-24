import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CountLine, FilterBox, Pager, VacancyRow } from '../components/NeatList';
import { Empty, Icon, Loading, Notice, s } from '../components/ui';
import { shortName } from '../lib/shortName';
import { C } from '../lib/theme';
import {
  BUCKETS, freshVacancies, savedVacancies, shortTitle, todayIST, vacancyItems, type VacancyData, type VacancyItem,
} from '../lib/vacancies';

const PAGE = 9;

/** The choices in "Any last date". */
const LAST: [string, string, (v: VacancyItem) => boolean][] = [
  ['7', 'Within 7 days', (v) => v.bucket === 'week'],
  ['30', 'Within 30 days', (v) => v.left !== null && v.left >= 0 && v.left <= 30],
  ['none', 'No fixed date', (v) => v.bucket === 'days' || v.bucket === 'notice'],
  ['closed', 'Closed', (v) => v.bucket === 'closed'],
];
const isOpen = (v: VacancyItem) => v.bucket !== 'closed';

export default function Vacancies() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<VacancyData | null>(null);
  const [q, setQ] = useState('');
  const [last, setLast] = useState('');
  const [group, setGroup] = useState('');
  const [steno, setSteno] = useState(false);
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const saved = await savedVacancies();
      if (live) setData(saved);
      const fresh = await freshVacancies();
      if (live && fresh) setData(fresh);
    })();
    return () => { live = false; };
  }, []);

  async function refresh() {
    setRefreshing(true);
    const fresh = await freshVacancies(true);
    setOffline(!fresh);
    if (fresh) setData(fresh);
    setRefreshing(false);
  }

  const today = todayIST();
  const all = useMemo(() => (data ? vacancyItems(data, today) : []), [data, today]);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const date = LAST.find(([k]) => k === last)?.[2] ?? isOpen;
    return all.filter((v) => date(v) && (!group || v.a.group === group) && (!steno || v.a.star)
      && words.every((w) => `${v.a.org} ${v.a.post} ${shortName(v.a.org)}`.toLowerCase().includes(w)));
  }, [all, q, last, group, steno]);

  if (!data) return <Loading />;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, pages);
  const rows = list.slice((at - 1) * PAGE, at * PAGE);
  const sections = BUCKETS.map(([key, title]) => ({ key, title, rows: rows.filter((v) => v.bucket === key) })).filter((g) => g.rows.length > 0);
  const filtered = Boolean(q.trim() || last || group || steno);
  const first = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const recruiters = data.groups.map((g): [string, number, string] => [g.key, all.filter((v) => isOpen(v) && v.a.group === g.key).length, g.title])
    .filter(([, count]) => count > 0).map(([k, count, title]): [string, string] => [k, `${title} (${count})`]);

  return (
    <View style={s.screen}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.brand]} />}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 2, gap: 8 }}>
          <View style={s.search}>
            <Icon name="search" size={18} color={C.muted} />
            <TextInput value={q} onChangeText={first(setQ)} returnKeyType="search" autoCorrect={false} placeholder="Search organisation or post"
              placeholderTextColor={C.muted} accessibilityLabel="Search vacancies" style={s.searchInput} />
            {q ? <Pressable onPress={() => first(setQ)('')} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <FilterBox label="Any last date" value={last} onChange={first(setLast)}
              options={LAST.map(([k, label, test]) => [k, `${label} (${all.filter(test).length})`])} />
            <FilterBox label="All recruiters" value={group} onChange={first(setGroup)} options={recruiters} />
          </View>
          <Pressable onPress={() => first(setSteno)(!steno)} accessibilityRole="checkbox" accessibilityState={{ checked: steno }}
            style={[s.row, { minHeight: 44, alignSelf: 'flex-start' }]}>
            <Icon name={steno ? 'checkbox' : 'square-outline'} size={22} color={steno ? C.brand : C.muted} />
            <Text style={{ fontSize: 15, fontWeight: '500', color: C.ink }}>Steno & clerical</Text>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 14 }}>
          {offline && <Notice text="Could not get the latest list. Showing the last saved one." tone="warn" />}
          <CountLine count={list.length} right="Closing soonest first"
            text={`${last === 'closed' ? 'closed' : 'open'} vacancy ${list.length === 1 ? 'notice' : 'notices'}`}
            onClear={filtered ? () => { setQ(''); setLast(''); setGroup(''); setSteno(false); setPage(1); } : undefined} />
          {rows.length > 0 ? (
            <View style={[s.card, { padding: 0, overflow: 'hidden' }]}>
              {sections.map((g, k) => (
                <View key={g.key}>
                  <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: C.ink2, backgroundColor: C.mutedSoft, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderTopWidth: k ? 1 : 0, borderColor: C.line }}>{g.title}</Text>
                  {g.rows.map((v, i) => <VacancyRow key={v.a.href} v={v} first={i === 0} />)}
                </View>
              ))}
            </View>
          ) : <Empty icon="briefcase-outline" title="No vacancy matches this" body="Try another word, or clear the filters." />}
          <Pager page={at} pages={pages} onPage={(p) => { setPage(p); scroll.current?.scrollTo({ y: 0, animated: false }); }} />

          <Text style={[s.muted, { fontSize: 12, lineHeight: 18, marginTop: 16 }]}>
            Source: Employment News, {data.issues.map((i) => `${shortTitle(i.title)} (${i.volume})`).join(' and ')}.
            RuleDesk lists these openings for information only. It is not a government app and not the
            recruiting body. The official notification decides eligibility, dates and how to apply.
          </Text>
          <Pressable onPress={() => WebBrowser.openBrowserAsync('https://www.employmentnews.gov.in')} style={{ paddingVertical: 10 }}>
            <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>Open employmentnews.gov.in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, SectionList, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, Empty, Icon, Loading, Notice, s } from '../components/ui';
import VacancyRow from '../components/VacancyRow';
import { C } from '../lib/theme';
import {
  allAdverts, freshVacancies, savedVacancies, shortTitle, statusOf, todayIST, type VacancyData,
} from '../lib/vacancies';

type Show = 'open' | 'steno' | 'soon' | 'all';
const FILTERS: [Show, string][] = [
  ['open', 'Not closed'], ['steno', 'Steno & clerical'], ['soon', 'Closing within 7 days'], ['all', 'All'],
];

export default function Vacancies() {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<VacancyData | null>(null);
  const [show, setShow] = useState<Show>('open');
  const [group, setGroup] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);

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
  const term = q.trim().toLowerCase();
  /** Adverts left after the filter and search, before the recruiter type is applied. */
  const list = useMemo(() => (data ? allAdverts(data) : []).filter((a) => {
    const { status } = statusOf(a, today);
    const fits = show === 'steno' ? a.star
      : show === 'soon' ? status === 'today' || status === 'soon'
      : show === 'open' ? status !== 'closed' : true;
    return fits && (!term || `${a.org} ${a.post}`.toLowerCase().includes(term));
  }), [data, show, term, today]);

  const sections = useMemo(() => (data?.groups ?? [])
    .map((g) => ({ key: g.key, title: g.title, data: list.filter((a) => a.group === g.key) }))
    .filter((g) => g.data.length > 0), [data, list]);

  if (!data) return <Loading />;
  const shownGroup = group && sections.some((g) => g.key === group) ? group : null;
  const visible = shownGroup ? sections.filter((g) => g.key === shownGroup) : sections;
  const total = visible.reduce((t, g) => t + g.data.length, 0);

  return (
    <View style={s.screen}>
      <View style={{ backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.line, paddingTop: 10 }}>
        <View style={[s.search, { marginHorizontal: 16 }]}>
          <Icon name="search" size={18} color={C.muted} />
          <TextInput value={q} onChangeText={setQ} returnKeyType="search" placeholder="Search organisation or post"
            placeholderTextColor={C.muted} style={s.searchInput} />
          {q ? <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.muted} /></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
          {FILTERS.map(([k, label]) => <Chip key={k} label={label} on={show === k} onPress={() => setShow(k)} />)}
        </ScrollView>
      </View>
      <SectionList
        sections={visible}
        keyExtractor={(a) => a.href}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[C.brand]} />}
        ListHeaderComponent={
          <>
            {offline && <View style={{ marginBottom: 12 }}><Notice text="Could not get the latest list. Showing the last saved one." tone="warn" /></View>}
            <Text style={s.muted}>
              Recruitment adverts in Employment News, {data.issues.map((i) => shortTitle(i.title)).join(' and ')}.
            </Text>
            {sections.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 10 }}
                contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
                <Chip label={`All types ${list.length}`} on={!shownGroup} onPress={() => setGroup(null)} />
                {sections.map((g) => (
                  <Chip key={g.key} label={`${g.title} ${g.data.length}`} on={shownGroup === g.key} onPress={() => setGroup(g.key)} />
                ))}
              </ScrollView>
            )}
          </>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>
            {section.title} <Text style={[s.muted, { fontSize: 14 }]}> {section.data.length}</Text>
          </Text>
        )}
        renderItem={({ item }) => <VacancyRow a={item} today={today} />}
        ListEmptyComponent={<Empty icon="briefcase-outline" title="No vacancies found" body={term ? 'Try another word, or clear the search.' : 'Try another filter.'} />}
        ListFooterComponent={total > 0 ? (
          <View style={{ marginTop: 14 }}>
            <Text style={[s.muted, { fontSize: 12, lineHeight: 18 }]}>
              Source: Employment News, {data.issues.map((i) => `${shortTitle(i.title)} (${i.volume})`).join(' and ')}.
              RuleDesk lists these openings for information only. It is not a government app and not the
              recruiting body. The official notification decides eligibility, dates and how to apply.
            </Text>
            <Pressable onPress={() => WebBrowser.openBrowserAsync('https://www.employmentnews.gov.in')} style={{ paddingVertical: 10 }}>
              <Text style={{ color: C.brand, fontWeight: '600', fontSize: 13 }}>Open employmentnews.gov.in</Text>
            </Pressable>
          </View>
        ) : undefined}
      />
    </View>
  );
}


import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nameParts, shortName } from '../lib/shortName';
import { postLabel, type PaperGroup, type PaperItem } from '../lib/paperList';
import { C, fmt } from '../lib/theme';
import { advertSlug, type VacancyItem } from '../lib/vacancies';
import { Icon, s } from './ui';

/**
 * The still, two-line rows for vacancies and question papers, as on the
 * website: the institution's short name in a box, what it is, and the last
 * date or year as plain text at the end.
 */
function Row({ org, title, city, sub, end, tone, onPress, first, boxed, soft, label }: {
  org: string; title: string; city?: string; sub: string; end: string; tone?: VacancyItem['tone'];
  onPress: () => void; first?: boolean; boxed?: boolean; soft?: boolean; label: string;
}) {
  const color = tone === 'bad' ? C.bad : tone === 'warn' ? C.warn : tone === 'muted' ? C.muted : C.ink2;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: C.brandLine }}
      style={({ pressed }) => [n.row, !first && n.line, boxed && n.boxed, pressed && { backgroundColor: C.brandSoft }]}
    >
      <View style={[n.short, soft && { borderRadius: 999 }]}><Text style={n.shortText} numberOfLines={1} maxFontSizeMultiplier={1.1}>{shortName(org)}</Text></View>
      <View style={n.mid}>
        <View style={n.titleRow}>
          <Text style={[n.title, { flexShrink: 1 }]} numberOfLines={1}>{title}</Text>
          {city ? <Text style={[n.title, { flexShrink: 0, marginLeft: 3 }]} numberOfLines={1}>{city.trim()}</Text> : null}
        </View>
        <Text style={n.sub} numberOfLines={1}>{sub}</Text>
      </View>
      <Text style={[n.end, { color }, (tone === 'bad' || tone === 'warn') && { fontWeight: '600' }]}>{end}</Text>
    </Pressable>
  );
}

export function VacancyRow({ v, first, soft }: { v: VacancyItem; first?: boolean; soft?: boolean }) {
  const [title, city] = nameParts(v.a.org);
  return (
    <Row org={v.a.org} title={title} city={city} sub={v.a.post} end={v.date} tone={v.tone} first={first} soft={soft}
      label={`${v.a.org}, ${v.a.post}, last date ${v.a.last}`}
      onPress={() => router.push({ pathname: '/vacancy/[slug]', params: { slug: advertSlug(v.a) } })} />
  );
}

/** A paper in the short list on Home: post, organisation and year only. */
export function HomePaperRow({ p, first }: { p: Pick<PaperItem, 'slug' | 'post' | 'org' | 'year'>; first?: boolean }) {
  return (
    <Row org={p.org} title={postLabel(p.post)} sub={p.org} end={String(p.year)} first={first} soft
      label={`${p.post}, ${p.org}, ${p.year}`} onPress={() => router.push(`/paper/${p.slug}`)} />
  );
}

/** One question paper, or all shifts of one exam: those open in a box to choose from. */
export function PaperGroupRow({ g }: { g: PaperGroup }) {
  const [open, setOpen] = useState(false);
  const p = g.papers[0];
  const many = g.papers.length > 1;
  const shifts = many && g.papers.every((x) => /Shift \d+$/.test(x.post));
  const total = g.papers.reduce((t, x) => t + x.questions, 0);
  const facts = many
    ? [`${g.papers.length} ${shifts ? 'shifts' : 'papers'}`, total ? `${fmt(total)} questions` : '']
    : [p.questions ? `${p.questions} questions` : '', p.minutes ? `${p.minutes} mins` : '',
      p.type === 'descriptive' ? 'model answers' : '', p.type === 'objective' && !p.questions ? 'coming soon' : ''];
  const title = many ? g.label : postLabel(p.post);
  const sub = [p.org, ...facts].filter(Boolean).join(', ');
  const list = many ? [...g.papers].sort((a, b) => a.code.localeCompare(b.code)) : [];
  const name = (x: PaperItem, i: number) => {
    const shift = /Shift (\d+)$/.exec(x.post);
    if (shift) return `Shift ${Number(shift[1])}`;
    return /\((Set [A-Z])\)$/.exec(x.post)?.[1] ?? `Paper ${i + 1}`;
  };
  return (
    <>
      <Row org={p.org} title={title} sub={sub} end={String(p.year)} first boxed label={`${title}, ${sub}, ${p.year}`}
        onPress={() => (many ? setOpen(true) : router.push(`/paper/${p.slug}`))} />
      {many && (
        <Sheet title={`${g.label} ${p.year}, ${p.org}`} open={open} onClose={() => setOpen(false)}>
          <View style={n.shifts}>
            {list.map((x, i) => (
              <Pressable key={x.code} accessibilityRole="button" android_ripple={{ color: C.brandLine }}
                onPress={() => { setOpen(false); router.push(`/paper/${x.slug}`); }} style={n.shift}>
                <Text style={n.shiftName}>{name(x, i)}</Text>
                <Text style={n.shiftText}>{x.when || x.code}</Text>
                <Text style={n.shiftText}>{x.questions ? `${x.questions} questions` : 'Coming soon'}</Text>
              </Pressable>
            ))}
          </View>
        </Sheet>
      )}
    </>
  );
}

/** A box that comes up from the bottom of the screen. */
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={n.shade}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        <View style={n.sheet}>
          <View style={n.sheetHead}>
            <Text style={[s.h3, { flex: 1 }]}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Icon name="close" size={24} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 20 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A filter: a box that opens the full list of choices. '' means no filter. */
export function FilterBox({ label, value, options, onChange }: {
  label: string; value: string; options: [string, string][]; onChange: (v: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const now = options.find(([v]) => v === value)?.[1];
  const all: [string, string][] = [['', label], ...options];
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={now ?? label}
        style={[n.filter, now ? { borderColor: C.brand, backgroundColor: C.brandSoft } : null]}>
        <Text numberOfLines={1} style={[n.filterText, now ? { color: C.brand, fontWeight: '600' } : null]}>{now ?? label}</Text>
        <Icon name="chevron-down" size={16} color={now ? C.brand : C.muted} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[s.screen, { paddingTop: insets.top }]}>
          <View style={[s.row, s.sheetHead]}>
            <Text style={[s.h2, { flex: 1 }]}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close"><Icon name="close" size={26} /></Pressable>
          </View>
          <FlatList
            data={all}
            keyExtractor={([v]) => v || 'all'}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item: [v, text] }) => (
              <Pressable onPress={() => { onChange(v); setOpen(false); }} accessibilityRole="button" style={[s.row, s.sheetRow]}>
                <Text numberOfLines={2} style={[{ flex: 1, fontSize: 15, color: C.ink }, v === value && { color: C.brand, fontWeight: '700' }]}>{text}</Text>
                {v === value && <Icon name="checkmark" size={20} color={C.brand} />}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

/** Line above a list: how many, and the way to clear the filters. */
export function CountLine({ count, text, right, onClear }: { count: number; text: string; right: string; onClear?: () => void }) {
  return (
    <View style={n.countLine}>
      <Text style={s.muted}><Text style={{ color: C.ink, fontWeight: '600' }}>{fmt(count)}</Text> {text}</Text>
      {onClear
        ? <Pressable onPress={onClear} hitSlop={12} accessibilityRole="button"><Text style={{ color: C.brand, fontWeight: '600', fontSize: 14 }}>Clear filters</Text></Pressable>
        : <Text style={s.muted}>{right}</Text>}
    </View>
  );
}

/** Previous, "Page 2 of 9", Next. */
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages < 2) return null;
  const btn = (to: number, label: string) => {
    const off = to < 1 || to > pages;
    return (
      <Pressable onPress={off ? undefined : () => onPage(to)} accessibilityRole="button" accessibilityState={{ disabled: off }}
        style={[n.page, off && { opacity: 0.45 }]}>
        <Text style={{ fontSize: 15, fontWeight: '500', color: C.ink }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={n.pager}>
      {btn(page - 1, 'Previous')}
      <Text style={[s.muted, { minWidth: 96, textAlign: 'center' }]}>Page {page} of {pages}</Text>
      {btn(page + 1, 'Next')}
    </View>
  );
}

const n = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: C.surface },
  line: { borderTopWidth: 1, borderTopColor: C.line },
  boxed: { borderWidth: 1, borderColor: C.line, borderRadius: 8, minHeight: 48, overflow: 'hidden', marginBottom: 6 },
  short: { width: 72, height: 26, borderRadius: 6, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  shortText: { fontSize: 12, fontWeight: '600', color: C.brand },
  mid: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row' },
  title: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: C.ink },
  sub: { fontSize: 12, lineHeight: 17, color: C.muted },
  end: { fontSize: 13, minWidth: 42, textAlign: 'right', fontVariant: ['tabular-nums'] },
  shade: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)' },
  sheet: { maxHeight: '86%', backgroundColor: C.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  shifts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shift: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  shiftName: { fontSize: 15, fontWeight: '600', color: C.brand },
  shiftText: { fontSize: 13, lineHeight: 18, color: C.muted },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, borderWidth: 1, borderColor: C.lineStrong, borderRadius: 8, backgroundColor: C.surface, paddingHorizontal: 12 },
  filterText: { flex: 1, fontSize: 15, color: C.ink },
  countLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 16 },
  page: { height: 44, paddingHorizontal: 16, borderWidth: 1, borderColor: C.line, borderRadius: 8, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
});

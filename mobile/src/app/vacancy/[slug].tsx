import { useLocalSearchParams, router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ShareRow from '../../components/ShareRow';
import { Button, Card, Empty, Icon, Loading, SectionTitle, s } from '../../components/ui';
import { StatusTag } from '../../components/StatusTag';
import { SITE } from '../../lib/supabase';
import { C } from '../../lib/theme';
import { isOnTop, openLinks, type OpenLinks } from '../../lib/vacancyOpen';
import {
  findAdvert, freshVacancies, placeText, safeLink, savedVacancies, statusOf,
  type Advert, type Issue, type Official, type VacancyData,
} from '../../lib/vacancies';

const open = (url: string) => () => { void WebBrowser.openBrowserAsync(url); };

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ paddingVertical: 11, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: C.muted, marginBottom: 3 }}>{label}</Text>
      {typeof children === 'string' ? <Text style={s.body} selectable>{children}</Text> : children}
    </View>
  );
}

/** Open website and Open notification, at the top of the screen, above the share row. */
function OpenButtons({ top, toNotices }: { top: OpenLinks; toNotices: () => void }) {
  const { website, notice } = top;
  if (!website && !notice) {
    return <Text style={[s.muted, { fontSize: 13, marginBottom: 12 }]}>Official notification not found yet</Text>;
  }
  // They share one line where both fit, and take a line each on a narrow phone or with large letters.
  const half = { flexGrow: 1, paddingHorizontal: 8 };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
      {website ? <Button title="Open website" kind={notice ? 'outline' : 'primary'} style={half} onPress={open(website)} /> : null}
      {notice ? <Button title={notice.label} style={half} onPress={notice.href ? open(notice.href) : toNotices} /> : null}
    </View>
  );
}

function OfficialPart({ o, top }: { o: Official | null; top: OpenLinks }) {
  if (!o) {
    return (
      <Card>
        <Text style={s.body}>
          We have not found the official notification on the organisation&apos;s website yet. Please check the
          official website before you apply.
        </Text>
      </Card>
    );
  }
  const page = safeLink(o.page);
  const apply = safeLink(o.apply);
  // The main notice and the website stand at the top of the screen; the other links stay here.
  const links = ([
    ...(o.docs ?? []).map(([label, url]) => [label, safeLink(url)]),
    [o.pageLabel ?? 'Official notice page', page],
    ...(apply !== page ? [['Apply / official page', apply]] : []),
  ] as [string, string | null][]).flatMap(([label, url]) => (url && !isOnTop(url, top) ? [[label, url] as [string, string]] : []));
  const ref = o.ref ?? top.notice?.title;
  const rows = [['Last date (official)', o.last], ['How to apply', o.how], ['Selection', o.select], ['Note', o.note]]
    .filter((r): r is [string, string] => Boolean(r[1]));
  return (
    <>
      <Card>
        {ref ? <Text style={[s.muted, links.length || rows.length || o.scan ? { marginBottom: 10 } : null]}>{ref}</Text> : null}
        <View style={{ gap: 8 }}>
          {links.map(([label, url]) => (
            <Button key={url} title={label} icon="open-outline" kind="outline" onPress={open(url)} />
          ))}
        </View>
        {o.scan ? (
          <Text style={[s.muted, { fontSize: 13, marginTop: 10 }]}>
            The official notice is a scanned copy, so its details could not be read in full here. Please read the PDF itself.
          </Text>
        ) : null}
        <View style={{ marginTop: links.length ? 12 : 0 }}>
          {rows.map(([label, text]) => <Row key={label} label={label}>{text}</Row>)}
        </View>
      </Card>
      {(o.posts ?? []).length > 0 && (
        <>
          <SectionTitle title="Post-wise details" />
          {(o.posts ?? []).map((p, i) => {
            const doc = safeLink(p.doc);
            return (
              <Card key={i} style={{ marginBottom: 10 }}>
                <Text style={[s.h3, { fontSize: 15 }]}>{p.name}</Text>
                {([['Vacancies', p.vac], ['Pay', p.pay], ['Age limit', p.age], ['Qualification', p.qual]] as const)
                  .filter(([, v]) => v).map(([k, v]) => (
                    <Text key={k} style={[s.body, { fontSize: 14, marginTop: 5 }]} selectable>
                      <Text style={{ fontWeight: '600', color: C.muted }}>{k}: </Text>{v}
                    </Text>
                  ))}
                {doc ? <Pressable onPress={open(doc)} style={{ marginTop: 8 }}><Text style={{ color: C.brand, fontWeight: '600' }}>Official PDF</Text></Pressable> : null}
              </Card>
            );
          })}
        </>
      )}
    </>
  );
}

export default function Vacancy() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const noticesAt = useRef(0);
  const [hit, setHit] = useState<{ advert: Advert; issue: Issue; data: VacancyData } | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    (async () => {
      let data = await savedVacancies();
      let found = findAdvert(data, slug ?? '');
      if (!found) {
        const fresh = await freshVacancies(true);
        if (fresh) { data = fresh; found = findAdvert(fresh, slug ?? ''); }
      }
      if (live) setHit(found && { ...found, data });
    })();
    return () => { live = false; };
  }, [slug]);

  if (hit === undefined) return <Loading />;
  if (!hit) {
    return <Empty icon="briefcase-outline" title="Vacancy not found" body="It may have been taken off the list." action={<Button title="All vacancies" onPress={() => router.replace('/vacancies')} />} />;
  }
  const { advert: a, issue, data } = hit;
  const { status, days } = statusOf(a);
  const site = safeLink(a.site);
  const top = openLinks(a, a.official);

  return (
    <ScrollView ref={scroll} style={s.screen} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 28 }]}>
      <Stack.Screen options={{ title: 'Vacancy' }} />
      <Card>
        <StatusTag status={status} days={days} />
        <Text style={[s.h1, { fontSize: 20, lineHeight: 27, marginTop: 10 }]}>{a.org}</Text>
        <Text style={[s.body, { marginTop: 6, marginBottom: 14, color: C.ink2 }]}>{a.post}</Text>
        <OpenButtons top={top} toNotices={() => scroll.current?.scrollTo({ y: noticesAt.current, animated: true })} />
        <View style={{ marginBottom: 14 }}>
          <ShareRow shared={{
            text: `${a.org}: ${a.post.length > 120 ? `${a.post.slice(0, 117)}...` : a.post}. Last date: ${a.last}. Full details on RuleDesk:`,
            url: `${SITE}${a.href}`,
          }} />
        </View>
        <Row label="Last date to apply">{a.last}</Row>
        <Row label="Place of posting">{placeText(data, a)}</Row>
        <Row label="Total vacancies">{a.vac}</Row>
        <Row label="Eligibility">{a.elig}</Row>
        <Row label="Age limit">{a.age}</Row>
        <Row label="Official website">
          {site ? (
            <Pressable onPress={open(site)} style={[s.row, { gap: 6 }]}>
              <Text style={{ color: C.brand, fontWeight: '600', flexShrink: 1 }}>{site.replace(/^https:\/\//, '').replace(/\/$/, '')}</Text>
              <Icon name="open-outline" size={15} color={C.brand} />
            </Pressable>
          ) : a.site}
        </Row>
        <Row label="Source">{`${issue.title} (${issue.volume}), page ${a.page}`}</Row>
      </Card>

      <View onLayout={(e) => { noticesAt.current = e.nativeEvent.layout.y; }}>
        <SectionTitle title="Official notification" />
      </View>
      <OfficialPart o={a.official} top={top} />

      <Text style={[s.muted, { marginTop: 16, fontSize: 12, lineHeight: 18 }]}>
        RuleDesk lists this opening for information only. It is not a government app and not the recruiting
        body. The official notification decides eligibility, dates and how to apply, so read it before you apply.
      </Text>
    </ScrollView>
  );
}

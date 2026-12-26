import { useLocalSearchParams, router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ShareRow from '../../components/ShareRow';
import { Button, Card, Empty, Icon, Loading, SectionTitle, s } from '../../components/ui';
import { StatusTag } from '../../components/StatusTag';
import { SITE } from '../../lib/supabase';
import { C } from '../../lib/theme';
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

function OfficialPart({ o }: { o: Official | null }) {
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
  const pdf = safeLink(o.pdf);
  const page = safeLink(o.page);
  const apply = safeLink(o.apply);
  const links: [string, string][] = [
    ...(pdf ? [[o.pdfLabel ?? 'Official notification (PDF)', pdf] as [string, string]] : []),
    ...(o.docs ?? []).flatMap(([label, url]) => { const u = safeLink(url); return u ? [[label, u] as [string, string]] : []; }),
    ...(page ? [[o.pageLabel ?? 'Official notice page', page] as [string, string]] : []),
    ...(apply && apply !== page ? [['Apply / official page', apply] as [string, string]] : []),
  ];
  return (
    <>
      <Card>
        {o.ref ? <Text style={[s.muted, { marginBottom: 10 }]}>{o.ref}</Text> : null}
        <View style={{ gap: 8 }}>
          {links.map(([label, url], i) => (
            <Button key={url} title={label} icon="open-outline" kind={i === 0 ? 'primary' : 'outline'} onPress={open(url)} />
          ))}
        </View>
        {o.scan ? (
          <Text style={[s.muted, { fontSize: 13, marginTop: 10 }]}>
            The official notice is a scanned copy, so its details could not be read in full here. Please read the PDF itself.
          </Text>
        ) : null}
        <View style={{ marginTop: links.length ? 12 : 0 }}>
          {o.last ? <Row label="Last date (official)">{o.last}</Row> : null}
          {o.how ? <Row label="How to apply">{o.how}</Row> : null}
          {o.select ? <Row label="Selection">{o.select}</Row> : null}
          {o.note ? <Row label="Note">{o.note}</Row> : null}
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 28 }]}>
      <Stack.Screen options={{ title: 'Vacancy' }} />
      <Card>
        <StatusTag status={status} days={days} />
        <Text style={[s.h1, { fontSize: 20, lineHeight: 27, marginTop: 10 }]}>{a.org}</Text>
        <Text style={[s.body, { marginTop: 6, marginBottom: 12, color: C.ink2 }]}>{a.post}</Text>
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
        <View style={{ marginTop: 6 }}>
          <ShareRow shared={{
            text: `${a.org}: ${a.post.length > 120 ? `${a.post.slice(0, 117)}...` : a.post}. Last date: ${a.last}. Full details on RuleDesk:`,
            url: `${SITE}${a.href}`,
          }} />
        </View>
      </Card>

      <SectionTitle title="Official notification" />
      <OfficialPart o={a.official} />

      <Text style={[s.muted, { marginTop: 16, fontSize: 12, lineHeight: 18 }]}>
        RuleDesk lists this opening for information only. It is not a government app and not the recruiting
        body. The official notification decides eligibility, dates and how to apply, so read it before you apply.
      </Text>
    </ScrollView>
  );
}

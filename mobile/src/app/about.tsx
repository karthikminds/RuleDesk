import * as WebBrowser from 'expo-web-browser';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, Icon, Logo, SectionTitle, s } from '../components/ui';
import { SITE } from '../lib/supabase';
import { C, F } from '../lib/theme';

/** Official places to check what RuleDesk shows. Google Play asks for these in apps that carry government information. */
const SOURCES: [string, string, string][] = [
  ['Employment News', 'Vacancy adverts and last dates', 'https://www.employmentnews.gov.in'],
  ['Department of Personnel and Training', 'Service rules: FR and SR, CCS rules, leave, conduct', 'https://dopt.gov.in'],
  ['Department of Expenditure', 'General Financial Rules, pay matrix, DA, HRA and TA orders', 'https://doe.gov.in'],
];

export default function About() {
  const insets = useSafeAreaInsets();
  const row = (label: string, sub: string, url: string, first = false) => (
    <Pressable key={url} onPress={() => WebBrowser.openBrowserAsync(url)}
      style={[s.row, { paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: C.line }]}>
      <View style={{ flex: 1 }}>
        <Text style={s.h3}>{label}</Text>
        <Text style={[s.muted, { fontSize: 13 }]}>{sub}</Text>
        <Text style={{ color: C.brand, fontSize: 13, marginTop: 2 }}>{url.replace('https://', '')}</Text>
      </View>
      <Icon name="open-outline" size={18} color={C.muted} />
    </Pressable>
  );
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 24 }]}>
      <Card>
        <View style={s.row}>
          <Logo size={40} />
          <Text style={{ fontFamily: F.bold, fontSize: 22, color: C.ink }}>RuleDesk</Text>
        </View>
        <Text style={[s.body, { marginTop: 12 }]}>
          RuleDesk is an independent study app for central government recruitment and departmental exams.
        </Text>
        <Text style={[s.body, { marginTop: 10, fontWeight: '700' }]}>
          RuleDesk is not a government app. It does not represent, and is not linked to or approved by, any
          government department, university or recruiting body.
        </Text>
        <Text style={[s.body, { marginTop: 10 }]}>
          Question papers are for reference and practice. Always check rules, dates, eligibility and answer
          keys with the official source before you act on them.
        </Text>
      </Card>
      <SectionTitle title="Official sources" />
      <Card style={{ paddingVertical: 4 }}>
        {SOURCES.map(([a, b, c], i) => row(a, b, c, i === 0))}
      </Card>
      <SectionTitle title="Policies" />
      <Card style={{ paddingVertical: 4 }}>
        {row('Privacy policy', 'What we collect and why', `${SITE}/privacy`, true)}
        {row('Terms of use', 'The terms for the app and the website', `${SITE}/terms`)}
      </Card>
    </ScrollView>
  );
}

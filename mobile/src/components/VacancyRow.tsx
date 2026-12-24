import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { C } from '../lib/theme';
import { advertSlug, postCount, statusOf, type Advert, type Status } from '../lib/vacancies';
import { Card, Icon, Tag, s } from './ui';

/** Where an advert's last date stands today. */
export function StatusTag({ status, days }: { status: Status; days: number | null }) {
  switch (status) {
    case 'closed': return <Tag text="Closed" tone="muted" />;
    case 'today': return <Tag text="Closes today" tone="bad" />;
    case 'soon': return <Tag text={days === 1 ? 'Closes tomorrow' : `${days} days left`} tone="warn" />;
    case 'open': return <Tag text="Open" tone="ok" />;
    default: return <Tag text="See last date" tone="brand" />;
  }
}

export default function VacancyRow({ a, today }: { a: Advert; today: string }) {
  const { status, days } = statusOf(a, today);
  const count = postCount(a.vac);
  return (
    <Card onPress={() => router.push({ pathname: '/vacancy/[slug]', params: { slug: advertSlug(a) } })}
      style={[{ marginBottom: 10 }, status === 'closed' && { opacity: 0.6 }]}>
      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.h3, { fontSize: 15, lineHeight: 21 }]}>{a.org}</Text>
          <Text style={[s.muted, { marginTop: 3, fontSize: 13 }]} numberOfLines={3}>{a.post}</Text>
          <Text style={[s.muted, { marginTop: 6, fontSize: 13, color: C.ink2 }]}>
            <Text style={{ fontWeight: '600' }}>Last date: </Text>{a.last}
          </Text>
          <View style={[s.row, { marginTop: 8, flexWrap: 'wrap', gap: 6 }]}>
            <StatusTag status={status} days={days} />
            {count && <Tag text={count} tone="muted" />}
          </View>
        </View>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </View>
    </Card>
  );
}

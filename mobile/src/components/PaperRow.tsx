import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { C } from '../lib/theme';
import { PAPER_TYPE_LABEL, type PaperRowT } from '../lib/types';
import { Card, Icon, Tag, s } from './ui';

export default function PaperRow({ p }: { p: PaperRowT }) {
  const when = p.exam_date_text ?? String(p.exam_year);
  return (
    <Card onPress={() => router.push(`/paper/${p.slug}`)} style={{ marginBottom: 10 }}>
      <View style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="document-text" size={20} color={C.brand} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.h3, { fontSize: 15, lineHeight: 21 }]} numberOfLines={3}>{p.title}</Text>
          <Text style={[s.muted, { marginTop: 3, fontSize: 13 }]} numberOfLines={1}>
            {[p.organisations?.name, when].filter(Boolean).join(' · ')}
          </Text>
          <View style={[s.row, { marginTop: 8, flexWrap: 'wrap', gap: 6 }]}>
            <Tag text={PAPER_TYPE_LABEL[p.paper_type]} tone={p.paper_type === 'objective' ? 'brand' : 'teal'} />
            {p.question_count > 0 && <Tag text={`${p.question_count} questions`} tone="muted" />}
            {p.duration_min ? <Tag text={`${p.duration_min} min`} tone="muted" /> : null}
          </View>
        </View>
        <Icon name="chevron-forward" size={18} color={C.muted} />
      </View>
    </Card>
  );
}

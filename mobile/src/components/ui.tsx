import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { C, R } from '../lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        android_ripple={{ color: C.brandLine }}
        style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

type BtnKind = 'primary' | 'outline' | 'ghost' | 'danger';

export function Button({
  title, onPress, kind = 'primary', busy, disabled, icon, style,
}: {
  title: string; onPress: () => void; kind?: BtnKind; busy?: boolean;
  disabled?: boolean; icon?: IconName; style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || busy;
  const fg = kind === 'primary' || kind === 'danger' ? '#fff' : C.brand;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      style={({ pressed }) => [
        s.btn,
        kind === 'primary' && { backgroundColor: C.brand },
        kind === 'danger' && { backgroundColor: C.bad },
        kind === 'outline' && { borderWidth: 1.5, borderColor: C.brand, backgroundColor: C.surface },
        kind === 'ghost' && { backgroundColor: C.brandSoft },
        (pressed || off) && { opacity: off ? 0.55 : 0.85 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : (
        <View style={s.row}>
          {icon && <Icon name={icon} size={18} color={fg} />}
          <Text style={[s.btnText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Tag({ text, tone = 'brand' }: { text: string; tone?: 'brand' | 'ok' | 'warn' | 'bad' | 'muted' | 'teal' | 'review' }) {
  const map = {
    brand: [C.brandSoft, C.brand], ok: [C.okSoft, C.ok], warn: [C.warnSoft, C.warn],
    bad: [C.badSoft, C.bad], muted: [C.mutedSoft, C.muted], teal: [C.tealSoft, C.teal], review: [C.reviewSoft, C.review],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[s.tag, { backgroundColor: bg }]}>
      <Text style={[s.tagText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={C.brand} />
      {label ? <Text style={[s.muted, { marginTop: 10 }]}>{label}</Text> : null}
    </View>
  );
}

export function Notice({ text, tone = 'bad' }: { text: string; tone?: 'bad' | 'warn' | 'ok' | 'brand' }) {
  const bg = { bad: C.badSoft, warn: C.warnSoft, ok: C.okSoft, brand: C.brandSoft }[tone];
  const fg = { bad: C.bad, warn: C.warn, ok: C.ok, brand: C.brand }[tone];
  return (
    <View style={[s.notice, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

export function Empty({ icon = 'document-text-outline', title, body, action }: {
  icon?: IconName; title: string; body?: string; action?: ReactNode;
}) {
  return (
    <View style={[s.center, { paddingVertical: 40 }]}>
      <View style={s.emptyIcon}><Icon name={icon} size={28} color={C.brand} /></View>
      <Text style={[s.h2, { textAlign: 'center', marginTop: 12 }]}>{title}</Text>
      {body ? <Text style={[s.muted, { textAlign: 'center', marginTop: 6, maxWidth: 300 }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 16 }}>{action}</View> : null}
    </View>
  );
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 22, marginBottom: 10 }]}>
      <Text style={s.h2}>{title}</Text>
      {right}
    </View>
  );
}

export function T({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) {
  return <Text style={[s.body, style]} numberOfLines={numberOfLines}>{children}</Text>;
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: C.surface, borderRadius: R.card, borderWidth: 1, borderColor: C.line,
    padding: 16,
  },
  btn: {
    minHeight: 48, borderRadius: R.button, paddingHorizontal: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  btnText: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { alignSelf: 'flex-start', borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  h1: { color: C.ink, fontSize: 24, fontWeight: '800' },
  h2: { color: C.ink, fontSize: 18, fontWeight: '800' },
  h3: { color: C.ink, fontSize: 16, fontWeight: '700' },
  notice: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16, paddingBottom: 32 },
  input: {
    borderWidth: 1, borderColor: C.lineStrong, borderRadius: 10, backgroundColor: '#fafbfd',
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink,
  },
  label: { color: C.ink, fontSize: 14, fontWeight: '700', marginBottom: 6, marginTop: 14 },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, R, SOFT } from '../lib/theme';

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
        style={({ pressed }) => [s.card, { overflow: 'hidden' }, pressed && { opacity: 0.85 }, style]}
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

/** The RuleDesk mark: a blue tile holding a bookmark with a tick, as on the site. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="bookmark" size={size * 0.62} color="#fff" />
      <Ionicons name="checkmark" size={size * 0.3} color={C.brand} style={{ position: 'absolute', top: size * 0.28 }} />
    </View>
  );
}

/** A filter button: filled when it is the current choice. */
export function Chip({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      style={[s.chip, on && { borderColor: C.brand, backgroundColor: C.brand }]}
    >
      <Text style={{ color: on ? '#fff' : C.ink2, fontWeight: '600', fontSize: 13 }}>{label}</Text>
      {icon && <Icon name={icon} size={14} color={on ? '#fff' : C.muted} />}
    </Pressable>
  );
}

export type Option<T> = { value: T; label: string };

/** A labelled box that opens a full list to pick one value from. */
export function SelectField<T extends string | number>({ label, hint, value, options, onChange }: {
  label: string; hint?: string; value: T; options: Option<T>[]; onChange: (v: T) => void;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.findIndex((o) => o.value === value);
  return (
    <View>
      <Text style={s.label}>{label}</Text>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${options[current]?.label ?? 'not chosen'}`}
        style={[s.input, s.row, { justifyContent: 'space-between' }]}>
        <Text style={{ flex: 1, fontSize: 15, color: C.ink }}>{options[current]?.label ?? 'Choose'}</Text>
        <Icon name="chevron-down" size={18} color={C.muted} />
      </Pressable>
      {hint ? <Text style={[s.muted, { fontSize: 12, lineHeight: 17, marginTop: 4 }]}>{hint}</Text> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={[s.screen, { paddingTop: insets.top }]}>
          <View style={[s.row, s.sheetHead]}>
            <Text style={[s.h2, { flex: 1 }]}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={12} accessibilityLabel="Close"><Icon name="close" size={26} /></Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={(o) => String(o.value)}
            initialScrollIndex={current > 8 ? current - 4 : 0}
            getItemLayout={(_, i) => ({ length: 54, offset: 54 * i, index: i })}
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            renderItem={({ item }) => (
              <Pressable onPress={() => { onChange(item.value); setOpen(false); }} style={[s.row, s.sheetRow]}>
                <Text numberOfLines={2} style={[{ flex: 1, fontSize: 15, color: C.ink }, item.value === value && { color: C.brand, fontWeight: '700' }]}>{item.label}</Text>
                {item.value === value && <Icon name="checkmark" size={20} color={C.brand} />}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

export const s = StyleSheet.create({
  search: {
    ...SOFT, flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: R.pill, paddingHorizontal: 15,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: 10, paddingHorizontal: 8, color: C.ink },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface,
  },
  sheetHead: { justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.surface },
  sheetRow: { height: 54, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.surface },
  card: {
    ...SOFT, backgroundColor: C.surface, padding: 16,
  },
  btn: {
    // Half the height: fully round on one line, and still a tidy box when the words take three or four.
    minHeight: 48, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 5,
    alignItems: 'center', justifyContent: 'center',
  },
  btnText: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 3 },
  tagText: { fontSize: 12, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: C.muted, fontSize: 14, lineHeight: 20 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  h1: { color: C.ink, fontSize: 24, fontFamily: F.bold },
  h2: { color: C.ink, fontSize: 18, fontFamily: F.semi },
  h3: { color: C.ink, fontSize: 16, fontWeight: '600' },
  notice: { borderRadius: R.field, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 16, paddingBottom: 32 },
  input: {
    borderWidth: 1, borderColor: C.lineStrong, borderRadius: R.field, backgroundColor: C.surface,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink,
  },
  label: { color: C.ink, fontSize: 14, fontWeight: '700', marginBottom: 6, marginTop: 14 },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { openDownload, useNewVersion } from '../lib/newVersion';
import { C, F, R, SOFT } from '../lib/theme';
import { Icon } from './ui';

/** On top of Home when ruledesk.in has a newer version of the app. "Later" hides it for 3 days. */
export function NewVersion() {
  const { found, putOff, later } = useNewVersion();
  if (!found || putOff) return null;
  return (
    <View style={v.box}>
      <View style={v.icon}><Icon name="arrow-down-circle-outline" size={24} color={C.brand} /></View>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={v.title}>New version {found.version} is out</Text>
        <Text style={v.line}>
          {found.must ? 'This version no longer works fully. ' : ''}Download it from ruledesk.in and install it over this one. Your account and scores stay.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <Pressable onPress={() => void openDownload()} accessibilityRole="button" style={({ pressed }) => [v.btn, { backgroundColor: C.brand }, pressed && { opacity: 0.85 }]}>
            <Text style={[v.btnText, { color: '#fff' }]} maxFontSizeMultiplier={1.2}>Download</Text>
          </Pressable>
          {!found.must && (
            <Pressable onPress={later} accessibilityRole="button" style={({ pressed }) => [v.btn, pressed && { backgroundColor: C.brandSoft }]}>
              <Text style={[v.btnText, { color: C.brand }]} maxFontSizeMultiplier={1.2}>Later</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const v = StyleSheet.create({
  box: { ...SOFT, flexDirection: 'row', gap: 12, padding: 14, marginBottom: 14, backgroundColor: C.surface },
  icon: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.semi, fontSize: 17, lineHeight: 23, color: C.ink },
  line: { marginTop: 2, fontSize: 13.5, lineHeight: 19, color: C.muted },
  btn: { minHeight: 44, borderRadius: R.pill, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14.5, fontWeight: '600' },
});

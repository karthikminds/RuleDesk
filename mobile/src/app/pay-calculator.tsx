import { useMemo, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, Chip, Icon, SectionTitle, SelectField, s } from '../components/ui';
import {
  DA_RATES, DEFAULT_INPUT, FITMENT_PRESETS, LEVELS, TA_CITIES, calculate, inr, levelById, npaAmount, toQuery,
  type Extra, type HraClass, type PayInput, type TaCity, type Tax,
} from '../lib/payCalc';
import { SITE } from '../lib/supabase';
import { C, F } from '../lib/theme';

/** The website's 8th Pay Commission calculator. The sums are the same file: src/lib/payCalc.ts. */
const LEVEL_OPTIONS = LEVELS.map((l) => ({ value: l.id, label: l.label }));
const CITY_OPTIONS = [
  { value: '', label: 'Choose to fill HRA and TA for you' },
  ...TA_CITIES.map((c) => ({ value: c.name, label: c.name })),
  { value: 'other', label: 'Another city (set HRA class below)' },
];
const HRA_OPTIONS: { value: HraClass; label: string }[] = [
  { value: 'Z', label: 'Z class or other: 10% now, 8% after' },
  { value: 'Y', label: 'Y class: 20% now, 16% after' },
  { value: 'X', label: 'X class: 30% now, 24% after' },
  { value: 'none', label: 'No HRA (government quarters)' },
];
const TA_OPTIONS: { value: TaCity; label: string }[] = [
  { value: 'big', label: 'Higher TA city' }, { value: 'other', label: 'Any other place' }, { value: 'none', label: 'No TA' },
];
const DA_OPTIONS = DA_RATES.map((d) => ({ value: d, label: `${d}%${d === 63 ? ' (from 1 July 2026, current)' : ' (January to June 2026)'}` }));

const lakh = (n: number) => (n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function PayCalculator() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [p, setP] = useState<PayInput>(DEFAULT_INPUT);
  const [city, setCity] = useState('');
  const [notes, setNotes] = useState(false);
  const set = (patch: Partial<PayInput>) => setP((cur) => ({ ...cur, ...patch }));
  const res = useMemo(() => calculate(p), [p]);
  const level = levelById(p.level)!;

  function pickCity(name: string) {
    setCity(name);
    const c = TA_CITIES.find((x) => x.name === name);
    if (c) set({ hra: c.hra, ta: 'big' });
    else if (name === 'other') set({ ta: 'other' });
  }
  const step = (by: number) => set({ fitment: Math.min(4, Math.max(1, round2(p.fitment + by))) });

  function share() {
    void Share.share({
      message: `My 8th Pay Commission estimate on RuleDesk: pay in hand ${inr(res.now.net)} now, about ${inr(res.next.net)} at fitment ${p.fitment.toFixed(2)}. Try yours: ${SITE}/pay-calculator?${toQuery(p)}`,
    }).catch(() => {});
  }

  const extras = (key: 'allowances' | 'deductions', title: string, note: string) => {
    const items = p[key];
    const update = (i: number, patch: Partial<Extra>) => set({ [key]: items.map((e, k) => (k === i ? { ...e, ...patch } : e)) });
    return (
      <View style={{ marginTop: 14 }}>
        <Text style={[s.label, { marginTop: 0, marginBottom: 2 }]}>{title}</Text>
        <Text style={[s.muted, { fontSize: 12, lineHeight: 17 }]}>{note}</Text>
        {items.map((x, i) => (
          <View key={i} style={[s.row, { marginTop: 8 }]}>
            <TextInput value={x.name} onChangeText={(t) => update(i, { name: t })} maxLength={40} placeholder="Name"
              placeholderTextColor={C.muted} accessibilityLabel={`${title} ${i + 1} name`} style={[s.input, { flex: 1 }]} />
            <TextInput value={x.amount ? String(x.amount) : ''} keyboardType="number-pad" placeholder="₹ a month"
              onChangeText={(t) => update(i, { amount: Math.min(1000000, Number(t.replace(/\D/g, '')) || 0) })}
              placeholderTextColor={C.muted} accessibilityLabel={`${title} ${i + 1} amount`} style={[s.input, { width: 116 }]} />
            <Pressable onPress={() => set({ [key]: items.filter((_, k) => k !== i) })} hitSlop={10} accessibilityLabel={`Remove ${x.name || 'row'}`}>
              <Icon name="close" size={20} color={C.muted} />
            </Pressable>
          </View>
        ))}
        {items.length < 6 && (
          <Pressable onPress={() => set({ [key]: [...items, { name: '', amount: 0 }] })} style={{ paddingVertical: 10, alignSelf: 'flex-start' }}>
            <Text style={{ color: C.brand, fontWeight: '600' }}>+ Add</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView style={s.screen} contentContainerStyle={[s.pad, { paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled">
        <View style={[s.notice, { marginTop: 0, backgroundColor: C.warnSoft }]}>
          <Text style={{ color: C.ink, fontSize: 13, lineHeight: 19 }}>
            <Text style={{ fontWeight: '700' }}>The 8th Pay Commission has not fixed new pay yet. </Text>
            Today&apos;s figures follow the 7th CPC rules in force. Every 8th CPC figure is an estimate.
          </Text>
        </View>

        <Card style={{ marginTop: 14 }}>
          <Text style={s.muted}>In hand each month now (7th CPC)</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 28, color: C.ink }}>{inr(res.now.net)}</Text>
          <View style={{ marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: C.ok, backgroundColor: C.okSoft, padding: 12 }}>
            <Text style={[s.muted, { color: C.ink2 }]}>After the 8th CPC (estimate, {p.fitment.toFixed(2)}×)</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 28, color: C.ok }}>{inr(res.next.net)}</Text>
          </View>
          <View style={[s.row, { flexWrap: 'wrap', marginTop: 12 }]}>
            {([
              ['Change in hand', `${res.hikePct >= 0 ? '+' : ''}${res.hikePct.toFixed(1)}%`],
              ['More each month', inr(res.moreMonthly)],
              ['More each year', inr(res.moreYearly)],
              ['Arrears for 2026*', inr(res.arrears)],
            ] as const).map(([k, v]) => (
              <View key={k} style={{ width: '47%', flexGrow: 1, backgroundColor: C.mutedSoft, borderRadius: 12, padding: 10 }}>
                <Text style={{ fontSize: 12, color: C.muted }}>{k}</Text>
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>{v}</Text>
              </View>
            ))}
          </View>
          <Text style={[s.muted, { fontSize: 12, marginTop: 8 }]}>*If the new pay counts from 1 January 2026.</Text>
          <Button title="Share my estimate" kind="ghost" icon="share-social-outline" style={{ marginTop: 10 }} onPress={share} />
        </Card>

        <SectionTitle title="Your pay" />
        <Card>
          <SelectField label="Pay level" hint="Shown on your payslip, for example Level 7." value={p.level} options={LEVEL_OPTIONS}
            onChange={(id) => set({ level: id, basic: levelById(id)!.cells[0] })} />
          <SelectField label="Basic pay now" value={p.basic} onChange={(basic) => set({ basic })}
            options={level.cells.map((c, i) => ({ value: c, label: `${inr(c)} (cell ${i + 1})` }))} />
          <SelectField label="Quick pick: your city" hint="Lists the 19 cities with the higher Transport Allowance." value={city} options={CITY_OPTIONS} onChange={pickCity} />
          <SelectField label="HRA class of the city" value={p.hra} options={HRA_OPTIONS} onChange={(hra) => set({ hra })} />
          <SelectField label="Transport Allowance" value={p.ta} options={TA_OPTIONS} onChange={(ta) => set({ ta })} />
          <SelectField label="Dearness Allowance now" value={p.da} options={DA_OPTIONS} onChange={(da) => set({ da })} />
        </Card>

        <SectionTitle title="Fitment factor" />
        <Card>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Pressable onPress={() => step(-0.01)} onLongPress={() => step(-0.1)} accessibilityLabel="Lower the fitment factor" style={stepBtn}><Icon name="remove" size={22} color={C.brand} /></Pressable>
            <Text style={{ fontFamily: F.bold, fontSize: 26, color: C.brand }}>{p.fitment.toFixed(2)}×</Text>
            <Pressable onPress={() => step(0.01)} onLongPress={() => step(0.1)} accessibilityLabel="Raise the fitment factor" style={stepBtn}><Icon name="add" size={22} color={C.brand} /></Pressable>
          </View>
          <View style={[s.row, { flexWrap: 'wrap', marginTop: 12 }]}>
            {FITMENT_PRESETS.map((f) => <Chip key={f} label={f.toFixed(2)} on={p.fitment === f} onPress={() => set({ fitment: f })} />)}
          </View>
          <Text style={[s.muted, { fontSize: 12, lineHeight: 17, marginTop: 10 }]}>
            New basic pay = basic pay now × this number. 1.92 is a common guess, not an official figure. Hold − or + for bigger steps.
          </Text>
        </Card>

        <SectionTitle title="Anything extra" />
        <Card>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>I am a doctor drawing NPA</Text>
              <Text style={[s.muted, { fontSize: 12, lineHeight: 17 }]}>20% of basic pay ({inr(npaAmount(p.basic))} now), with DA on it.</Text>
            </View>
            <Switch value={p.npa} onValueChange={(npa) => set({ npa })} trackColor={{ true: C.brand, false: C.lineStrong }} thumbColor="#fff" accessibilityLabel="I am a doctor drawing NPA" />
          </View>
          {extras('allowances', 'Other allowances', 'A fixed amount each month, added to pay now and after the 8th CPC.')}
          {extras('deductions', 'Other deductions', 'For example licence fee or a loan repayment. NPS, CGHS and tax are already taken out.')}
        </Card>

        <SectionTitle title="Your pay, part by part" />
        <Card style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
          <Line head k="Each month" a="Now" b="8th CPC" />
          <Line k="Basic pay" a={res.now.basic} b={res.next.basic} />
          <Line k={`DA (${res.now.daRate}% → 0%)`} a={res.now.da} b={res.next.da} />
          <Line k={`HRA (${res.now.hraRate}% → ${res.next.hraRate}%)`} a={res.now.hra} b={res.next.hra} />
          <Line k="Transport Allowance" a={res.now.ta} b={res.next.ta} />
          <Line k="DA on TA" a={res.now.daOnTa} b={res.next.daOnTa} />
          {p.npa && <Line k="NPA (20% of basic)" a={res.now.npa} b={res.next.npa} />}
          {p.npa && <Line k="DA on NPA" a={res.now.daOnNpa} b={res.next.daOnNpa} />}
          {p.allowances.map((x, i) => (x.amount > 0 ? <Line key={i} k={x.name || 'Other allowance'} a={x.amount} b={x.amount} /> : null))}
          <Line strong k="Gross pay" a={res.now.gross} b={res.next.gross} />
          <Line k="NPS, your 10%" a={-res.now.nps} b={-res.next.nps} />
          <Line k="CGHS" a={-res.now.cghs} b={-res.next.cghs} />
          <Line k="Income tax (TDS)" a={-res.now.tax.monthly} b={-res.next.tax.monthly} />
          {p.deductions.map((x, i) => (x.amount > 0 ? <Line key={i} k={x.name || 'Other deduction'} a={-x.amount} b={-x.amount} /> : null))}
          <Line strong k="Total taken out" a={-res.now.totalCut} b={-res.next.totalCut} />
          <Line strong good k="Pay in hand" a={res.now.net} b={res.next.net} />
          <Line k="Government's NPS share (14%), not in your pay" a={res.now.employerNps} b={res.next.employerNps} />
        </Card>

        <SectionTitle title="Income tax, new regime, FY 2026-27" />
        <TaxBox title="Now" tax={res.now.tax} />
        <TaxBox title="8th CPC (estimate)" tax={res.next.tax} />

        <SectionTitle title="Looking ahead" />
        <Card>
          {res.projection.map((y) => (
            <View key={y.year} style={[s.row, { justifyContent: 'space-between', paddingVertical: 6 }]}>
              <Text style={s.muted}>{y.year}</Text>
              <Text style={{ fontWeight: '700', color: C.ink }}>{inr(y.net)}</Text>
            </View>
          ))}
          <Text style={[s.muted, { fontSize: 13, marginTop: 8 }]}>
            A rough path of 8th CPC pay in hand, growing about 7% a year for increments and new DA. Your own NPS
            share after the 8th CPC, {inr(res.next.nps)} a month, could grow to about ₹{lakh(res.npsCorpus20y)} lakh
            in 20 years at 8% a year.
          </Text>
        </Card>

        <Pressable onPress={() => setNotes(!notes)} style={[s.row, { marginTop: 18, paddingVertical: 8 }]} accessibilityRole="button">
          <Text style={[s.h3, { flex: 1 }]}>How this is worked out, and the rules behind it</Text>
          <Icon name={notes ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
        </Pressable>
        {notes && (
          <Card>
            <Text style={s.h3}>Pay now (7th CPC rules in force)</Text>
            <Bullet>Basic pay cells follow the 7th CPC pay matrix (Government resolution of 25 July 2016).</Bullet>
            <Bullet>DA is 63% of basic pay from 1 July 2026, up from 60% (Cabinet decision announced by PIB).</Bullet>
            <Bullet>HRA is 10%, 20% or 30% for Z, Y and X class cities, the rates once DA passes 50% (DoE OM of 7 July 2017).</Bullet>
            <Bullet>Transport Allowance is ₹7,200 / ₹3,600 (Level 9 and above), ₹3,600 / ₹1,800 (Levels 3 to 8, and Levels 1 to 2 drawing ₹24,200 or more) and ₹1,350 / ₹900 (Levels 1 and 2), for higher TA cities / other places, plus DA on it (DoE OM of 7 July 2017).</Bullet>
            <Bullet>NPA is 20% of basic pay, with basic pay plus NPA capped at ₹2,37,500, and DA is paid on it.</Bullet>
            <Bullet>NPS takes 10% of basic pay plus DA (and NPA); the Government adds 14%. UPS takes the same 10%.</Bullet>
            <Bullet>CGHS is ₹250 (Levels 1 to 5), ₹450 (Level 6), ₹650 (Levels 7 to 11) or ₹1,000 (Level 12 and above) a month.</Bullet>
            <Bullet>Income tax uses the new regime for FY 2026-27: slabs of 5% to 30% above ₹4 lakh, a ₹75,000 standard deduction, no tax up to ₹12 lakh of taxable income (Sec 87A), surcharge on very high incomes and 4% cess.</Bullet>
            <Text style={[s.h3, { marginTop: 14 }]}>After the 8th CPC: assumptions, not orders</Text>
            <Bullet>New basic pay is basic pay now times the fitment factor you choose. Others quote 1.83 to 2.86.</Bullet>
            <Bullet>DA starts again at 0%, as it did after the 7th CPC. HRA drops to 8%, 16% and 24%.</Bullet>
            <Bullet>Transport Allowance is multiplied by the same fitment factor. NPA stays at 20% of the new basic pay.</Bullet>
            <Bullet>Other allowances, deductions, CGHS rates and tax slabs stay as they are today.</Bullet>
            <Bullet>Arrears assume the new pay counts from 1 January 2026 and cover 12 months.</Bullet>
          </Card>
        )}
        <Text style={[s.muted, { marginTop: 12, fontSize: 12, lineHeight: 18 }]}>
          This is a guide for planning, not a pay slip. Your pay section&apos;s figures and the final 8th CPC orders
          decide your actual pay. RuleDesk is not connected with any government body.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const stepBtn = { width: 52, height: 44, borderRadius: 999, backgroundColor: C.brandSoft, alignItems: 'center', justifyContent: 'center' } as const;

function Bullet({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      <Text style={s.muted}>•</Text>
      <Text style={[s.muted, { flex: 1, fontSize: 13, lineHeight: 19 }]}>{children}</Text>
    </View>
  );
}

function Line({ k, a, b, strong, good, head }: { k: string; a: number | string; b: number | string; strong?: boolean; good?: boolean; head?: boolean }) {
  const show = (v: number | string) => (typeof v === 'number' ? inr(v) : v);
  const text = { fontSize: 13, color: head ? C.muted : strong ? C.ink : C.ink2, fontWeight: strong || head ? '700' : '400' } as const;
  return (
    <View style={[
      { flexDirection: 'row', gap: 6, paddingVertical: 9, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: C.line },
      good && { backgroundColor: C.okSoft },
    ]}>
      <Text style={[text, { flex: 1 }]}>{k}</Text>
      <Text style={[text, { width: 86, textAlign: 'right' }]}>{show(a)}</Text>
      <Text style={[text, { width: 86, textAlign: 'right' }]}>{show(b)}</Text>
    </View>
  );
}

function TaxBox({ title, tax }: { title: string; tax: Tax }) {
  const line = (k: string, v: string, bold = false) => (
    <View key={k} style={[s.row, { justifyContent: 'space-between', paddingVertical: 3 }]}>
      <Text style={{ flex: 1, fontSize: 13, color: bold ? C.ink : C.ink2, fontWeight: bold ? '700' : '400' }}>{k}</Text>
      <Text style={{ fontSize: 13, color: bold ? C.ink : C.ink2, fontWeight: bold ? '700' : '400' }}>{v}</Text>
    </View>
  );
  return (
    <Card style={{ marginBottom: 10 }}>
      <Text style={[s.h3, { marginBottom: 6 }]}>{title}</Text>
      {line('Pay for the year', inr(tax.annualGross))}
      {line('Standard deduction', inr(-75000))}
      {line('Taxable income', inr(tax.taxable), true)}
      {tax.lines.map((l) => line(`₹${lakh(l.from)}L to ₹${lakh(l.to)}L at ${l.rate}%`, inr(l.tax)))}
      {tax.rebate > 0 && line('Rebate (Sec 87A)', inr(-tax.rebate))}
      {tax.surcharge > 0 && line('Surcharge', inr(tax.surcharge))}
      {tax.cess > 0 && line('Cess 4%', inr(tax.cess))}
      {line('Tax for the year', inr(tax.total), true)}
      {line('Each month', inr(tax.monthly), true)}
      {tax.total === 0 && <Text style={[s.muted, { fontSize: 12, marginTop: 4 }]}>No tax: taxable income is ₹12 lakh or less.</Text>}
    </Card>
  );
}

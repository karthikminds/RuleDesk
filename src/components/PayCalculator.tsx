'use client';

import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import {
  DA_RATES, FITMENT_PRESETS, LEVELS, TA_CITIES, calculate, inr, levelById, npaAmount, toQuery,
  type Extra, type HraClass, type PayInput, type TaCity, type Tax,
} from '@/lib/payCalc';

const box = 'min-w-0 rounded-lg border border-line bg-input px-3 py-2.5 text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft';
const field = `mt-1 w-full ${box}`;
const label = 'text-sm font-semibold text-ink';
const hint = 'mt-1 text-xs text-muted';

const lakh = (n: number) => (n / 100000).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function PayCalculator({ initial }: { initial: PayInput }) {
  const [p, setP] = useState<PayInput>(initial);
  const [city, setCity] = useState('');
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<PayInput>) => setP((cur) => ({ ...cur, ...patch }));

  const res = useMemo(() => calculate(p), [p]);
  const level = levelById(p.level)!;
  const query = toQuery(p);

  // Keep the address bar in step with the form, so the page's own link is always shareable.
  useEffect(() => {
    const url = `${window.location.pathname}?${query}`;
    window.history.replaceState(window.history.state, '', url);
  }, [query]);

  const shareUrl = () => `${window.location.origin}/pay-calculator?${query}`;
  const shareText = `My 8th Pay Commission estimate on RuleDesk: pay in hand ${inr(res.now.net)} now, about ${inr(res.next.net)} at fitment ${p.fitment.toFixed(2)}. Try yours:`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl());
    } catch {
      window.prompt('Copy this link', shareUrl());
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function share() {
    const url = shareUrl();
    if (navigator.share) {
      try { await navigator.share({ title: '8th Pay Commission salary estimate', text: shareText, url }); return; }
      catch { return; }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`, '_blank', 'noopener');
  }

  function pickLevel(id: string) {
    const l = levelById(id)!;
    // A new level starts at its first cell; the person then picks their own cell.
    set({ level: id, basic: l.cells[0] });
  }

  function pickCity(name: string) {
    setCity(name);
    const c = TA_CITIES.find((x) => x.name === name);
    if (c) set({ hra: c.hra, ta: 'big' });
    else if (name === 'other') set({ ta: 'other' });
  }

  const updateExtra = (key: 'allowances' | 'deductions', i: number, patch: Partial<Extra>) =>
    set({ [key]: p[key].map((e, k) => (k === i ? { ...e, ...patch } : e)) });
  const addExtra = (key: 'allowances' | 'deductions') =>
    p[key].length < 6 && set({ [key]: [...p[key], { name: '', amount: 0 }] });
  const removeExtra = (key: 'allowances' | 'deductions', i: number) =>
    set({ [key]: p[key].filter((_, k) => k !== i) });

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <p className="mb-5 rounded-lg border border-line bg-warn-soft px-4 py-3 text-sm text-ink">
        <strong>The 8th Pay Commission has not fixed new pay yet.</strong> Today&rsquo;s figures follow the
        7th CPC rules in force. Every 8th CPC figure here is an estimate built on the assumptions listed
        at the bottom of this page.
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ---------------- Form ---------------- */}
        <form className="card p-5 space-y-5 self-start" onSubmit={(e) => e.preventDefault()}>
          <fieldset className="space-y-4">
            <legend className="eyebrow mb-2">1. Your pay now</legend>
            <label className="block">
              <span className={label}>Pay level</span>
              <select className={field} value={p.level} onChange={(e) => pickLevel(e.target.value)}>
                {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
              </select>
              <span className={`${hint} block`}>Shown on your payslip, for example &ldquo;Level 7&rdquo;.</span>
            </label>
            <label className="block">
              <span className={label}>Basic pay now</span>
              <select className={field} value={p.basic} onChange={(e) => set({ basic: Number(e.target.value) })}>
                {level.cells.map((c, i) => <option key={c} value={c}>{inr(c)} (cell {i + 1})</option>)}
              </select>
            </label>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="eyebrow mb-2">2. Where you work</legend>
            <label className="block">
              <span className={label}>Quick pick: your city</span>
              <select className={field} value={city} onChange={(e) => pickCity(e.target.value)}>
                <option value="">Choose to fill HRA and TA for you</option>
                {TA_CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                <option value="other">Another city (set HRA class below)</option>
              </select>
              <span className={`${hint} block`}>Lists the 19 cities with the higher Transport Allowance.</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={label}>HRA class of the city</span>
                <select className={field} value={p.hra} onChange={(e) => set({ hra: e.target.value as HraClass })}>
                  <option value="Z">Z class or other: 10% now, 8% after 8th CPC</option>
                  <option value="Y">Y class: 20% now, 16% after 8th CPC</option>
                  <option value="X">X class: 30% now, 24% after 8th CPC</option>
                  <option value="none">No HRA (government quarters)</option>
                </select>
              </label>
              <label className="block">
                <span className={label}>Transport Allowance</span>
                <select className={field} value={p.ta} onChange={(e) => set({ ta: e.target.value as TaCity })}>
                  <option value="big">Higher TA city</option>
                  <option value="other">Any other place</option>
                  <option value="none">No TA</option>
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="eyebrow mb-2">3. DA and fitment factor</legend>
            <label className="block">
              <span className={label}>Dearness Allowance now</span>
              <select className={field} value={p.da} onChange={(e) => set({ da: Number(e.target.value) })}>
                {DA_RATES.map((d) => (
                  <option key={d} value={d}>{d}%{d === 63 ? ' (from 1 July 2026, current)' : ' (January to June 2026)'}</option>
                ))}
              </select>
            </label>
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="ff" className={label}>8th CPC fitment factor</label>
                <span className="font-display text-xl font-bold text-brand">{p.fitment.toFixed(2)}×</span>
              </div>
              <input id="ff" type="range" min={1} max={4} step={0.01} value={p.fitment}
                onChange={(e) => set({ fitment: Number(e.target.value) })}
                className="mt-2 w-full accent-(--brand)" aria-describedby="ff-hint" />
              <div className="mt-2 flex flex-wrap gap-2">
                {FITMENT_PRESETS.map((f) => (
                  <button key={f} type="button" onClick={() => set({ fitment: f })}
                    className={`chip ${p.fitment === f ? 'on' : ''}`}>{f.toFixed(2)}</button>
                ))}
              </div>
              <p id="ff-hint" className={hint}>
                New basic pay = basic pay now × this number. 1.92 is a common guess, not an official figure.
              </p>
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="eyebrow mb-2">4. Anything extra (skip if none)</legend>
            <label className="flex items-start gap-2.5">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-(--brand)" checked={p.npa}
                onChange={(e) => set({ npa: e.target.checked })} />
              <span>
                <span className={label}>I am a doctor drawing NPA</span>
                <span className={`${hint} block`}>
                  Non-Practising Allowance: 20% of basic pay ({inr(npaAmount(p.basic))} now), with DA on it.
                </span>
              </span>
            </label>
            <ExtraList title="Other allowances" note="A fixed amount each month, added to pay now and after the 8th CPC."
              items={p.allowances} onAdd={() => addExtra('allowances')}
              onChange={(i, x) => updateExtra('allowances', i, x)} onRemove={(i) => removeExtra('allowances', i)} />
            <ExtraList title="Other deductions" note="For example licence fee or a loan repayment. NPS, CGHS and tax are already taken out."
              items={p.deductions} onAdd={() => addExtra('deductions')}
              onChange={(i, x) => updateExtra('deductions', i, x)} onRemove={(i) => removeExtra('deductions', i)} />
          </fieldset>
        </form>

        {/* ---------------- Results ---------------- */}
        <div className="space-y-5" aria-live="polite">
          <section className="card p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-4">
                <p className="eyebrow">In hand each month now (7th CPC)</p>
                <p className="mt-1 font-display text-3xl font-bold text-ink">{inr(res.now.net)}</p>
                <p className="text-sm text-muted">{inr(res.now.net * 12)} a year</p>
              </div>
              <div className="rounded-xl border border-ok bg-ok-soft p-4">
                <p className="eyebrow">After the 8th CPC (estimate)</p>
                <p className="mt-1 font-display text-3xl font-bold text-ok">{inr(res.next.net)}</p>
                <p className="text-sm text-muted">{inr(res.next.net * 12)} a year, at {p.fitment.toFixed(2)}×</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
              <Stat k="Change in hand" v={`${res.hikePct >= 0 ? '+' : ''}${res.hikePct.toFixed(1)}%`} />
              <Stat k="More each month" v={inr(res.moreMonthly)} />
              <Stat k="More each year" v={inr(res.moreYearly)} />
              <Stat k="Arrears for 2026" v={inr(res.arrears)} note="If the new pay counts from 1 January 2026" />
            </dl>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              <button type="button" onClick={copyLink} className="btn btn-primary btn-sm">
                <Icon name="link" size={16} />{copied ? 'Link copied' : 'Copy share link'}
              </button>
              <button type="button" onClick={share} className="btn btn-outline btn-sm">
                <Icon name="share" size={16} />Share
              </button>
              <p className="w-full text-xs text-muted">
                The link opens this calculator with the same choices. Anyone can open it; no sign-in needed.
              </p>
            </div>
          </section>

          <section className="card overflow-hidden">
            <h2 className="px-5 pt-5 text-lg">Your pay, part by part</h2>
            <div className="overflow-x-auto">
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-muted">
                    <th className="py-2 pl-4 pr-2 font-medium sm:px-5">Part of pay</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-medium sm:px-3">Now</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-medium sm:px-3">8th CPC</th>
                    <th className="whitespace-nowrap py-2 pl-2 pr-4 text-right font-medium sm:px-5">Change</th>
                  </tr>
                </thead>
                <tbody>
                  <Group title="Pay you get" />
                  <Row k="Basic pay" a={res.now.basic} b={res.next.basic} />
                  <Row k={`DA (${res.now.daRate}% → 0%)`} a={res.now.da} b={res.next.da} />
                  <Row k={`HRA (${res.now.hraRate}% → ${res.next.hraRate}%)`} a={res.now.hra} b={res.next.hra} />
                  <Row k="Transport Allowance" a={res.now.ta} b={res.next.ta} />
                  <Row k="DA on TA" a={res.now.daOnTa} b={res.next.daOnTa} />
                  {p.npa && <Row k="NPA (20% of basic)" a={res.now.npa} b={res.next.npa} />}
                  {p.npa && <Row k="DA on NPA" a={res.now.daOnNpa} b={res.next.daOnNpa} />}
                  {p.allowances.filter((x) => x.amount > 0).map((x, i) => <Row key={`a${i}`} k={x.name || 'Other allowance'} a={x.amount} b={x.amount} />)}
                  <Row k="Gross pay" a={res.now.gross} b={res.next.gross} strong />
                  <Group title="Taken out of pay" />
                  <Row k="NPS, your 10%" a={-res.now.nps} b={-res.next.nps} />
                  <Row k="CGHS" a={-res.now.cghs} b={-res.next.cghs} />
                  <Row k="Income tax (TDS)" a={-res.now.tax.monthly} b={-res.next.tax.monthly} />
                  {p.deductions.filter((x) => x.amount > 0).map((x, i) => <Row key={`d${i}`} k={x.name || 'Other deduction'} a={-x.amount} b={-x.amount} />)}
                  <Row k="Total taken out" a={-res.now.totalCut} b={-res.next.totalCut} strong />
                  <Row k="Pay in hand" a={res.now.net} b={res.next.net} strong highlight />
                  <Group title="Not in your pay" />
                  <Row k="Government's NPS share (14%)" a={res.now.employerNps} b={res.next.employerNps} />
                </tbody>
              </table>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-lg">Income tax, new regime, FY 2026-27</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <TaxBox title="Now" tax={res.now.tax} />
              <TaxBox title="8th CPC (estimate)" tax={res.next.tax} />
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-lg">Looking ahead</h2>
            <p className="mt-1 text-sm text-muted">
              A rough path of 8th CPC pay in hand, growing about 7% a year for increments and new DA.
              Real increases depend on DA orders and your increment date.
            </p>
            <div className="mt-3 grid grid-cols-5 gap-2 text-center">
              {res.projection.map((y) => (
                <div key={y.year} className="rounded-lg border border-line px-1 py-2">
                  <p className="eyebrow">{y.year}</p>
                  <p className="text-sm font-semibold text-ink">{inr(y.net)}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm text-ink-2">
              Your own NPS share after the 8th CPC, {inr(res.next.nps)} a month, could grow to about{' '}
              <strong>₹{lakh(res.npsCorpus20y)} lakh</strong> in 20 years at 8% a year. This leaves out the
              Government&rsquo;s share and any rise in pay.
            </p>
          </section>
        </div>
      </div>

      <Notes />
    </div>
  );
}

function Stat({ k, v, note }: { k: string; v: string; note?: string }) {
  return (
    <div className="rounded-lg bg-muted-soft px-3 py-2">
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="font-semibold text-ink">{v}</dd>
      {note && <dd className="text-[11px] leading-tight text-muted">{note}</dd>}
    </div>
  );
}

function Group({ title }: { title: string }) {
  return (
    <tr><td colSpan={4} className="px-4 pt-4 pb-1 text-xs sm:px-5 font-semibold uppercase tracking-wide text-muted">{title}</td></tr>
  );
}

function Row({ k, a, b, strong, highlight }: { k: string; a: number; b: number; strong?: boolean; highlight?: boolean }) {
  const d = b - a;
  return (
    <tr className={`border-b border-line ${highlight ? 'bg-ok-soft' : ''} ${strong ? 'font-semibold text-ink' : 'text-ink-2'}`}>
      <td className="py-2 pl-4 pr-2 sm:px-5">{k}</td>
      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums sm:px-3">{inr(a)}</td>
      <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums sm:px-3">{inr(b)}</td>
      <td className={`whitespace-nowrap py-2 pl-2 pr-4 text-right tabular-nums sm:px-5 ${d > 0 ? 'text-ok' : d < 0 ? 'text-bad' : 'text-muted'}`}>
        {d === 0 ? '—' : `${d > 0 ? '+' : ''}${inr(d)}`}
      </td>
    </tr>
  );
}

function TaxBox({ title, tax }: { title: string; tax: Tax }) {
  const line = (k: string, v: string, bold = false) => (
    <div className={`flex justify-between gap-3 ${bold ? 'font-semibold text-ink' : 'text-ink-2'}`}><span>{k}</span><span className="tabular-nums">{v}</span></div>
  );
  return (
    <div className="rounded-lg border border-line p-3 text-sm space-y-1">
      <p className="eyebrow">{title}</p>
      {line('Pay for the year', inr(tax.annualGross))}
      {line('Standard deduction', inr(-75000))}
      {line('Taxable income', inr(tax.taxable), true)}
      {tax.lines.map((l) => line(`₹${lakh(l.from)}L to ₹${lakh(l.to)}L at ${l.rate}%`, inr(l.tax)))}
      {tax.rebate > 0 && line('Rebate (Sec 87A)', inr(-tax.rebate))}
      {tax.surcharge > 0 && line('Surcharge', inr(tax.surcharge))}
      {tax.cess > 0 && line('Cess 4%', inr(tax.cess))}
      {line('Tax for the year', inr(tax.total), true)}
      {line('Each month', inr(tax.monthly), true)}
      {tax.total === 0 && <p className="text-xs text-muted">No tax: taxable income is ₹12 lakh or less.</p>}
    </div>
  );
}

function ExtraList({ title, note, items, onAdd, onChange, onRemove }: {
  title: string; note: string; items: Extra[];
  onAdd: () => void; onChange: (i: number, x: Partial<Extra>) => void; onRemove: (i: number) => void;
}) {
  return (
    <div>
      <p className={label}>{title}</p>
      <p className={hint}>{note}</p>
      {items.map((x, i) => (
        <div key={i} className="mt-2 grid grid-cols-[minmax(0,1fr)_7rem_auto] items-center gap-2">
          <input aria-label={`${title} ${i + 1} name`} placeholder="Name" maxLength={40} value={x.name}
            onChange={(e) => onChange(i, { name: e.target.value })} className={box} />
          <input aria-label={`${title} ${i + 1} amount`} placeholder="₹ a month" inputMode="numeric" value={x.amount || ''}
            onChange={(e) => onChange(i, { amount: Math.min(1000000, Math.max(0, Math.round(Number(e.target.value.replace(/\D/g, '')) || 0))) })}
            className={box} />
          <button type="button" onClick={() => onRemove(i)} className="btn btn-ghost btn-sm" aria-label={`Remove ${x.name || 'row'}`}>✕</button>
        </div>
      ))}
      {items.length < 6 && (
        <button type="button" onClick={onAdd} className="btn btn-ghost btn-sm mt-2">+ Add</button>
      )}
    </div>
  );
}

function Notes() {
  return (
    <section className="card mt-6 p-5 text-sm text-ink-2 space-y-4">
      <h2 className="text-lg text-ink">How this is worked out, and where each rule comes from</h2>
      <div>
        <h3 className="text-base text-ink">Pay now (7th CPC rules in force)</h3>
        <ul className="mt-1 list-disc pl-5 space-y-1">
          <li>Basic pay cells follow the 7th CPC pay matrix (Government resolution of 25 July 2016).</li>
          <li>DA is 63% of basic pay from 1 July 2026, up from 60% (Cabinet decision announced by PIB).</li>
          <li>HRA is 10%, 20% or 30% of basic pay for Z, Y and X class cities, the rates that apply once DA passes 50% (DoE OM of 7 July 2017).</li>
          <li>Transport Allowance is ₹7,200 / ₹3,600 (Level 9 and above), ₹3,600 / ₹1,800 (Levels 3 to 8, and Levels 1 to 2 drawing ₹24,200 or more) and ₹1,350 / ₹900 (Levels 1 and 2), for higher TA cities / other places, plus DA on it (DoE OM of 7 July 2017).</li>
          <li>NPA for doctors is 20% of basic pay, with basic pay plus NPA capped at ₹2,37,500, and DA is paid on it.</li>
          <li>NPS takes 10% of basic pay plus DA (and NPA); the Government adds 14%. UPS takes the same 10%.</li>
          <li>CGHS is ₹250 (Levels 1 to 5), ₹450 (Level 6), ₹650 (Levels 7 to 11) or ₹1,000 (Level 12 and above) a month.</li>
          <li>Income tax uses the new regime for FY 2026-27: slabs of 5% to 30% above ₹4 lakh, a ₹75,000 standard deduction, no tax up to ₹12 lakh of taxable income (Sec 87A, with marginal relief just above it), surcharge on very high incomes and 4% cess. The whole gross pay, TA included, is treated as taxable.</li>
        </ul>
      </div>
      <div>
        <h3 className="text-base text-ink">After the 8th CPC: assumptions, not orders</h3>
        <ul className="mt-1 list-disc pl-5 space-y-1">
          <li>New basic pay is basic pay now times the fitment factor you choose. 1.92 is a common guess; others quote 1.83 to 2.86.</li>
          <li>DA starts again at 0%, as it did after the 7th CPC.</li>
          <li>HRA drops to 8%, 16% and 24% for Z, Y and X class cities, the 7th CPC&rsquo;s starting rates while DA was low.</li>
          <li>Transport Allowance is multiplied by the same fitment factor, with no DA on it yet. NPA stays at 20% of the new basic pay.</li>
          <li>Other allowances and deductions you add stay the same. CGHS rates and tax slabs stay as they are today.</li>
          <li>Arrears assume the new pay counts from 1 January 2026 and cover 12 months at the difference shown.</li>
        </ul>
      </div>
      <p className="text-xs text-muted">
        This is a guide for planning, not a pay slip. Your pay section&rsquo;s figures, any other allowances
        and the final 8th CPC orders decide your actual pay. RuleDesk is not connected with any government body.
      </p>
    </section>
  );
}

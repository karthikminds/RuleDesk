/**
 * 8th Pay Commission salary estimate: pure functions and tables.
 *
 * Today's pay follows the 7th CPC rules in force now. The 8th CPC side is an
 * estimate: the Commission has not reported, so the fitment factor and the new
 * HRA rates are assumptions, and the page says so.
 */

// ---- 7th CPC pay matrix ---------------------------------------------------
// Each cell is the one before it plus 3%, rounded to the nearest ₹100, which is
// how the 7th CPC built the matrix (Resolution of 25 July 2016).
const LEVEL_START: [id: string, entry: number, cells: number][] = [
  ['1', 18000, 40], ['2', 19900, 40], ['3', 21700, 40], ['4', 25500, 40], ['5', 29200, 40],
  ['6', 35400, 40], ['7', 44900, 40], ['8', 47600, 40], ['9', 53100, 40], ['10', 56100, 40],
  ['11', 67700, 39], ['12', 78800, 34], ['13', 123100, 20], ['13A', 131100, 18],
  ['14', 144200, 15], ['15', 182200, 8], ['16', 205400, 4], ['17', 225000, 1], ['18', 250000, 1],
];

export type Level = { id: string; label: string; rank: number; cells: number[] };

export const LEVELS: Level[] = LEVEL_START.map(([id, entry, count], rank) => {
  const cells = [entry];
  while (cells.length < count) cells.push(Math.round((cells[cells.length - 1] * 1.03) / 100) * 100);
  return { id, label: `Level ${id}`, rank, cells };
});

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);

/** Pay level as a number for the rate tables (13A sits between 13 and 14). */
const levelNo = (id: string) => (id === '13A' ? 13.5 : Number(id));

// ---- Choices ---------------------------------------------------------------
export type HraClass = 'X' | 'Y' | 'Z' | 'none';
export type TaCity = 'big' | 'other' | 'none';
export type Extra = { name: string; amount: number };

export type PayInput = {
  level: string;
  basic: number;
  hra: HraClass;
  ta: TaCity;
  da: number;          // DA rate now, in per cent
  fitment: number;     // 8th CPC fitment factor
  npa: boolean;        // doctors: Non-Practising Allowance
  allowances: Extra[]; // fixed monthly amounts, same in both columns
  deductions: Extra[]; // fixed monthly amounts, same in both columns
};

export const DA_RATES = [63, 60];
export const FITMENT_PRESETS = [1.92, 2.28, 2.57, 2.86];
export const DEFAULT_FITMENT = 1.92;

/** HRA in per cent of basic pay. Now: DA above 50% (DoE OM 7 July 2017). 8th CPC: assumed restart. */
const HRA_NOW: Record<HraClass, number> = { X: 30, Y: 20, Z: 10, none: 0 };
const HRA_8TH: Record<HraClass, number> = { X: 24, Y: 16, Z: 8, none: 0 };

/**
 * Transport Allowance a month (DoE OM 7 July 2017). Levels 1-2 drawing ₹24,200
 * or more get the Level 3-8 rate.
 */
export function transportAllowance(level: string, basic: number, city: TaCity) {
  if (city === 'none') return 0;
  const n = levelNo(level);
  const big = city === 'big';
  if (n >= 9) return big ? 7200 : 3600;
  if (n >= 3 || basic >= 24200) return big ? 3600 : 1800;
  return big ? 1350 : 900;
}

/** CGHS subscription a month by pay level (MoHFW order of 2017). */
export function cghs(level: string) {
  const n = levelNo(level);
  if (n <= 5) return 250;
  if (n === 6) return 450;
  if (n <= 11) return 650;
  return 1000;
}

/** NPA is 20% of basic pay, but basic + NPA may not pass ₹2,37,500. */
export function npaAmount(basic: number) {
  return Math.max(0, Math.min(Math.round(basic * 0.2), 237500 - basic));
}

const r = (x: number) => Math.round(x + 1e-7);

// ---- Income tax, new regime, FY 2026-27 ---------------------------------------
const SLABS: [upTo: number, rate: number][] = [
  [400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [Infinity, 30],
];
export const STANDARD_DEDUCTION = 75000;
const REBATE_LIMIT = 1200000;

export type TaxLine = { from: number; to: number; rate: number; tax: number };
export type Tax = {
  annualGross: number; taxable: number; lines: TaxLine[]; slabTax: number;
  rebate: number; surcharge: number; cess: number; total: number; monthly: number;
};

export function incomeTax(monthlyGross: number): Tax {
  const annualGross = monthlyGross * 12;
  const taxable = Math.max(0, annualGross - STANDARD_DEDUCTION);
  const lines: TaxLine[] = [];
  let slabTax = 0;
  let from = 0;
  for (const [upTo, rate] of SLABS) {
    if (taxable <= from) break;
    const to = Math.min(taxable, upTo);
    const tax = ((to - from) * rate) / 100;
    if (rate > 0) lines.push({ from, to, rate, tax });
    slabTax += tax;
    from = upTo;
  }
  // Sec 87A: no tax up to ₹12 lakh; just above it, tax is capped at the income over ₹12 lakh.
  let afterRebate = slabTax;
  if (taxable <= REBATE_LIMIT) afterRebate = 0;
  else afterRebate = Math.min(slabTax, taxable - REBATE_LIMIT);
  const rebate = slabTax - afterRebate;
  // Surcharge on high incomes (new regime caps it at 25%), with marginal relief.
  let surcharge = 0;
  const steps: [over: number, rate: number][] = [[20000000, 25], [10000000, 15], [5000000, 10]];
  for (const [over, rate] of steps) {
    if (taxable > over) {
      const full = (afterRebate * rate) / 100;
      // Relief: tax + surcharge may not rise by more than the income over the threshold.
      const atThreshold = taxOnly(over) * (1 + prevRate(over) / 100);
      surcharge = Math.min(full, atThreshold + (taxable - over) - afterRebate);
      surcharge = Math.max(0, surcharge);
      break;
    }
  }
  const cess = ((afterRebate + surcharge) * 4) / 100;
  const exact = afterRebate + surcharge + cess;
  return { annualGross, taxable, lines, slabTax, rebate, surcharge, cess, total: r(exact), monthly: r(exact / 12) };
}

function taxOnly(taxable: number) {
  let t = 0; let from = 0;
  for (const [upTo, rate] of SLABS) {
    if (taxable <= from) break;
    t += ((Math.min(taxable, upTo) - from) * rate) / 100;
    from = upTo;
  }
  return t;
}
function prevRate(over: number) {
  return over === 20000000 ? 15 : over === 10000000 ? 10 : 0;
}

// ---- The two columns ----------------------------------------------------------
export type Column = {
  basic: number; da: number; hra: number; ta: number; daOnTa: number; npa: number; daOnNpa: number;
  allowances: Extra[]; gross: number;
  nps: number; cghs: number; tax: Tax; deductions: Extra[]; totalCut: number;
  net: number; employerNps: number;
  hraRate: number; daRate: number;
};

function column(p: PayInput, basic: number, daRate: number, hraRate: number, ta: number): Column {
  const da = r((basic * daRate) / 100);
  const hra = r((basic * hraRate) / 100);
  const daOnTa = r((ta * daRate) / 100);
  const npa = p.npa ? npaAmount(basic) : 0;
  const daOnNpa = r((npa * daRate) / 100);
  const extras = p.allowances.reduce((s, a) => s + a.amount, 0);
  const gross = basic + da + hra + ta + daOnTa + npa + daOnNpa + extras;
  // Pension share: 10% of (basic + NPA + DA); the Government adds 14%.
  const pensionPay = basic + npa + da + daOnNpa;
  const nps = r(pensionPay * 0.1);
  const employerNps = r(pensionPay * 0.14);
  const cg = cghs(p.level);
  const tax = incomeTax(gross);
  const other = p.deductions.reduce((s, d) => s + d.amount, 0);
  const totalCut = nps + cg + tax.monthly + other;
  return {
    basic, da, hra, ta, daOnTa, npa, daOnNpa, allowances: p.allowances, gross,
    nps, cghs: cg, tax, deductions: p.deductions, totalCut, net: gross - totalCut, employerNps,
    hraRate, daRate,
  };
}

export type Result = {
  now: Column; next: Column;
  moreMonthly: number; moreYearly: number; hikePct: number; arrears: number;
  /** Employee's own pension share for 20 years at 8% a year, 8th CPC column. */
  npsCorpus20y: number;
  /** Rough path of 8th CPC pay in hand, 2026-2030. */
  projection: { year: number; net: number }[];
};

export function calculate(p: PayInput): Result {
  const ta = transportAllowance(p.level, p.basic, p.ta);
  const now = column(p, p.basic, p.da, HRA_NOW[p.hra], ta);
  // 8th CPC: basic × fitment factor, DA from 0, lower HRA, TA × fitment factor.
  const next = column(p, r(p.basic * p.fitment), 0, HRA_8TH[p.hra], r(ta * p.fitment));
  const moreMonthly = next.net - now.net;
  const i = 0.08 / 12;
  const npsCorpus20y = next.nps * ((Math.pow(1 + i, 240) - 1) / i);
  return {
    now, next, moreMonthly, moreYearly: moreMonthly * 12,
    hikePct: now.net > 0 ? (next.net / now.net - 1) * 100 : 0,
    arrears: moreMonthly * 12,
    npsCorpus20y,
    projection: [0, 1, 2, 3, 4].map((k) => ({ year: 2026 + k, net: r(next.net * (1 + 0.07 * k)) })),
  };
}

// ---- Share link ----------------------------------------------------------------
export const DEFAULT_INPUT: PayInput = {
  level: '7', basic: 44900, hra: 'X', ta: 'big', da: 63, fitment: DEFAULT_FITMENT,
  npa: false, allowances: [], deductions: [],
};

type Params = Record<string, string | string[] | undefined> | URLSearchParams;
const get = (sp: Params, k: string) => {
  const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? undefined;
};

function readExtras(raw: string | undefined): Extra[] {
  if (!raw) return [];
  return raw.split('|').slice(0, 6).map((part) => {
    const at = part.lastIndexOf('~');
    const name = (at >= 0 ? part.slice(0, at) : part).slice(0, 40).trim();
    const amount = Math.round(Number(at >= 0 ? part.slice(at + 1) : 0));
    return { name, amount: Number.isFinite(amount) ? Math.min(Math.max(amount, 0), 1000000) : 0 };
  }).filter((e) => e.name || e.amount);
}

/** Reads a shared link's values; anything missing or wrong falls back to the defaults. */
export function readParams(sp: Params): PayInput & { fromLink: boolean } {
  const level = levelById(get(sp, 'l') ?? '') ?? levelById(DEFAULT_INPUT.level)!;
  const b = Number(get(sp, 'b'));
  const basic = level.cells.includes(b) ? b : level.cells[0];
  const h = get(sp, 'h');
  const t = get(sp, 't');
  const da = Number(get(sp, 'da'));
  const ff = Number(get(sp, 'ff'));
  return {
    level: level.id,
    basic,
    hra: h === 'X' || h === 'Y' || h === 'Z' || h === 'none' ? h : DEFAULT_INPUT.hra,
    ta: t === 'big' || t === 'other' || t === 'none' ? t : DEFAULT_INPUT.ta,
    da: DA_RATES.includes(da) ? da : DEFAULT_INPUT.da,
    fitment: Number.isFinite(ff) && ff >= 1 && ff <= 4 ? Math.round(ff * 100) / 100 : DEFAULT_FITMENT,
    npa: get(sp, 'npa') === '1',
    allowances: readExtras(get(sp, 'a')),
    deductions: readExtras(get(sp, 'd')),
    fromLink: Boolean(get(sp, 'l')),
  };
}

const writeExtras = (xs: Extra[]) =>
  xs.filter((e) => e.name.trim() || e.amount).map((e) => `${e.name.replace(/[|~]/g, ' ').trim()}~${e.amount}`).join('|');

export function toQuery(p: PayInput) {
  const q = new URLSearchParams({
    l: p.level, b: String(p.basic), h: p.hra, t: p.ta, da: String(p.da), ff: String(p.fitment),
  });
  if (p.npa) q.set('npa', '1');
  const a = writeExtras(p.allowances);
  const d = writeExtras(p.deductions);
  if (a) q.set('a', a);
  if (d) q.set('d', d);
  return q.toString();
}

// ---- Cities ---------------------------------------------------------------------
/** The higher Transport Allowance cities (DoE OM 7 July 2017 annexure) and their HRA class. */
export const TA_CITIES: { name: string; hra: 'X' | 'Y' }[] = [
  { name: 'Ahmedabad', hra: 'X' }, { name: 'Bengaluru', hra: 'X' }, { name: 'Chennai', hra: 'X' },
  { name: 'Delhi', hra: 'X' }, { name: 'Greater Mumbai', hra: 'X' }, { name: 'Hyderabad', hra: 'X' },
  { name: 'Kolkata', hra: 'X' }, { name: 'Pune', hra: 'X' },
  { name: 'Coimbatore', hra: 'Y' }, { name: 'Ghaziabad', hra: 'Y' }, { name: 'Indore', hra: 'Y' },
  { name: 'Jaipur', hra: 'Y' }, { name: 'Kanpur', hra: 'Y' }, { name: 'Kochi', hra: 'Y' },
  { name: 'Kozhikode', hra: 'Y' }, { name: 'Lucknow', hra: 'Y' }, { name: 'Nagpur', hra: 'Y' },
  { name: 'Patna', hra: 'Y' }, { name: 'Surat', hra: 'Y' },
];

export const inr = (n: number) =>
  `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

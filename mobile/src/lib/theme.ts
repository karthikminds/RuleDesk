// Day-mode colours of the website's blue layout (src/app/globals.css on the site).
export const C = {
  bg: '#f8fafc',
  surface: '#ffffff',
  ink: '#0f172a',
  ink2: '#334155',
  muted: '#475569',
  line: '#e2e8f0',
  lineStrong: '#cbd5e1',
  brand: '#1d4ed8',
  brandDark: '#1e3a8a',
  brandSoft: '#eff6ff',
  brandLine: '#dbeafe',
  gold: '#facc15',
  ok: '#15803d',
  okSoft: '#dcfce7',
  warn: '#a16207',
  warnSoft: '#fef9c3',
  bad: '#b91c1c',
  badSoft: '#fee2e2',
  review: '#6d3fd6',
  reviewSoft: '#f1ecfd',
  teal: '#0d7d8c',
  tealSoft: '#e6f6f8',
  mutedSoft: '#f1f5f9',
  ruleBg: '#f8fafc',
};

export const R = { card: 10, button: 8, pill: 999 };

/** Outfit for headings, as on the site. Loaded in src/app/_layout.tsx; never add fontWeight to it. */
export const F = { bold: 'Outfit_700Bold', semi: 'Outfit_600SemiBold' };

export const fmt = (n: number) => n.toLocaleString('en-IN');

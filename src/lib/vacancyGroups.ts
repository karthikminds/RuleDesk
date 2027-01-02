import { issueOf, type Advert } from './vacancies';

/**
 * Groups for the /vacancies tables, by type of recruiter. Each advert goes into the first
 * group whose rule matches its organisation name; OVERRIDES fixes the few that the words
 * get wrong (key: '<issue key>-<advert number>').
 */
export type GroupKey = 'rail' | 'def' | 'bank' | 'psu' | 'med' | 'edu' | 'gov';

export const GROUPS: { key: GroupKey; title: string }[] = [
  { key: 'rail', title: 'Railways' },
  { key: 'def', title: 'Defence, police and security' },
  { key: 'bank', title: 'Banks and finance' },
  { key: 'psu', title: 'Public sector companies' },
  { key: 'med', title: 'Medical and health' },
  { key: 'edu', title: 'Universities, schools and research' },
  { key: 'gov', title: 'Ministries, departments and other bodies' },
];

const OVERRIDES: Record<string, GroupKey> = {
  'en40-1': 'psu', // NDFDC
  'en40-15': 'gov', // Department of Economic Affairs
  'en40-20': 'gov', // Department of Economic Affairs
  'en40-39': 'med', // Central Drugs Testing Laboratory
  'en40-74': 'edu', // SETS
  'en40-83': 'edu', // National Institute of Social Defence
  'en39-4': 'gov', // ESIC
  'en39-29': 'med', // New Delhi Tuberculosis Centre
  'en39-30': 'psu', // NTPC (Vindhya Hospital)
  'en39-31': 'edu', // CBSE
  'en39-57': 'edu', // NIPHM (plant health)
  'en39-67': 'edu', // C-DAC
  'en39-86': 'med', // Institute of Serology
  'en38-9': 'edu', // Sainik School Korukonda
  'en38-18': 'gov', // CFQCTI, Ministry of Agriculture
  'en38-20': 'gov', // DPIIT
  'en38-44': 'psu', // India Optel Limited
  'en38-68': 'gov', // PDUNIPPD
  'en38-74': 'gov', // NCMEI
  'en37-55': 'edu', // AJNIFM
  'en37-63': 'med', // CCRAS
  'en37-70': 'psu', // HURL
};

const RULES: [GroupKey, RegExp][] = [
  ['psu', /RailTel/],
  ['rail', /Railway Recruitment|RRC|Eastern Railway|Central Railway|Western Railway|Northern Railway|Southern Railway|Frontier Railway|Coast Railway/],
  ['bank', /Bank|NaBFID|Baroda|IPPB|Payments|NABARD|SIDBI|Insurance|Financ/],
  ['def', /Navy|Army|Air Force|BSF|Border Security|CRPF|CISF|ITBP|Sashastra|Assam Rifles|Police|Ordnance|Munitions|DRDO|Narcotics|Armed Forces|Coast Guard|Defence/],
  ['med', /AIIMS|Medical|Health|Hospital|PGI|Tata Memorial|ICMR|NHSRC|PMSSY|Pasteur/],
  ['edu', /Universit|IIIT|NIT\b|Sainik School|School|College|IUCAA|TIFR|Research|CSIR|ICAR|IARI|Krishi Vigyan|Academy|Akademi|NIEPA|Institute|Laborator|Design/],
  ['psu', /Limited|Ltd|Corporation|Port Authority|Factory/],
];

export function groupOf(a: Advert): GroupKey {
  const o = OVERRIDES[`${issueOf(a).key}-${a.n}`];
  if (o) return o;
  for (const [key, re] of RULES) if (re.test(a.org)) return key;
  return 'gov';
}

/** '60 posts' from '60', '01 (SC)' or '2300+'; null when the count is not a number. */
export function postCount(vac: string): string | null {
  const m = /^0*(\d[\d,]*)\s*(\+)?/.exec(vac.trim());
  if (!m) return null;
  const many = m[1] !== '1' || !!m[2];
  return `${m[1]}${m[2] ?? ''} post${many ? 's' : ''}`;
}

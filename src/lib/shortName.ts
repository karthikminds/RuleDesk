/**
 * The institution's short name for the small box in front of every row of the
 * vacancy and question paper lists: "IIT Bombay" -> IIT, "Telecom Regulatory
 * Authority of India (TRAI)" -> TRAI. The Android app has the same file
 * (mobile/src/lib/shortName.ts); change both together.
 */

/** Names whose short form can't be worked out from the words. */
const KNOWN: Record<string, string> = {
  'CGPDTM (IP India)': 'CGPDTM',
  'HNB Garhwal University': 'HNBGU',
  'University of Hyderabad': 'UoH',
  'India Meteorological Department': 'IMD',
  'ICFRE - FRI Dehradun': 'ICFRE',
  'ICFRE - IFGTB Coimbatore': 'ICFRE',
  'NCSM - BITM Kolkata': 'BITM',
  'Railway Recruitment Boards': 'RRB',
  'KVS and NVS': 'KVS',
  'NESTS (EMRS)': 'NESTS',
  'IIT (ISM) Dhanbad': 'IIT',
  'C-DAC': 'C-DAC',
  'C-DOT': 'C-DOT',
};

/** Families of names that share one short form. */
const PATTERNS: [RegExp, string][] = [
  [/^Office of the Chief Comm/, 'CGST'],
  [/^Sainik School/, 'SAINIK'],
  [/^Indian Navy/, 'NAVY'],
  [/^University of Delhi/, 'DU'],
  [/^RailTel/, 'RailTel'],
  [/ICAR-IARI|ICAR - IARI/, 'IARI'],
  [/^DRDO/, 'DRDO'],
  [/^CSIR/, 'CSIR'],
  [/^ICAR/, 'ICAR'],
  [/Krishi Vigyan Kendra/, 'KVK'],
  [/^Ordnance Factory Badmal/, 'OFBL'],
  [/NIPER Guwahati/, 'NIPER'],
  [/^Protection of Plant/, 'PPVFRA'],
  [/^Pt\. Deendayal/, 'PDUNIPPD'],
  [/^AIIMS/, 'AIIMS'],
  [/^Government of Puducherry/, 'PY'],
  [/^Balmer/, 'BL'],
  [/^Ministry of Home Affairs/, 'MHA'],
  [/Commissioner of Income Tax/, 'ITD'],
  [/^Institute of Serology/, 'IOSK'],
  [/^Department of Water Resources/, 'DoWR'],
  [/^Indian Army/, 'ARMY'],
  [/^Railway Recruitment Boards/, 'RRB'],
  [/^Bhaskaracharya/, 'BISAG'],
  [/BRIC-NABI/, 'NABI'],
  [/^Indian Cyber Crime/, 'I4C'],
  [/^TIFR/, 'TIFR'],
];

export function shortName(org: string): string {
  if (KNOWN[org]) return KNOWN[org];
  for (const [re, short] of PATTERNS) if (re.test(org)) return short;

  // "(TRAI)" written in the name itself.
  const inName = /\(([A-Z][A-Za-z&]{2,6})\)/.exec(org);
  if (inName && /[A-Z&]{2}/.test(inName[1])) return inName[1];

  // "NIT Delhi", "ISRO - SAC": the name already starts with its short form.
  const head = org.split(/\s[–-]\s|[,(]/)[0].trim();
  const words = head.split(/[\s.]+/).filter(Boolean);
  if (words[0] && /^[A-Z&]{2,7}$/.test(words[0])) return words[0];

  // Otherwise the first letters of its main words.
  const initials = (list: string[]) => list
    .filter((w) => (/^[A-Z]/.test(w) && !/^(The|Ltd|Limited|Co)$/.test(w)) || (w === 'Limited' && words.length < 4))
    .map((w) => w[0]).join('');
  if (/^Ministry of/.test(org)) {
    return `Mo${initials(org.split(/\s–\s|\(/)[0].split(' ').slice(2)).slice(0, 3)}`;
  }
  const short = initials(words).slice(0, 4);
  return short.length > 1 ? short : head.slice(0, 3).toUpperCase();
}

/** The full name without "(TRAI)", which the box in front already shows. */
export function nameWithoutShort(org: string): string {
  return org.replace(` (${shortName(org)})`, '');
}

/**
 * A long name is cut in the middle, so a city at its end stays in view:
 * ["Institute of ..., ", "Hyderabad"]. The second part is '' when there is none.
 */
export function nameParts(org: string): [string, string] {
  const name = nameWithoutShort(org);
  const m = /^(.*,)( [^,()]{2,16})$/.exec(name);
  return m ? [m[1], m[2]] : [name, ''];
}

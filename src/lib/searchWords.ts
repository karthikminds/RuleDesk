/**
 * Search in the lists of question papers, vacancies and tests. The website and
 * the Android app have the same file; change both together. Questions are
 * searched in the database (db/20270101_master_search.sql).
 *
 * Words of four letters or more match from their start ("superintend" finds
 * Superintendent). Shorter ones match whole, so NIT finds NIT Delhi and not
 * "Unit", "Technician" or NITTTR; only when no entry has the whole word do
 * they match from the start too ("Jun" finds Junior).
 */

/** Two names for one thing: a search for either finds both. */
const SAME: [string, string][] = [
  // Organisations
  ['nit', 'national institute of technology'], ['iit', 'indian institute of technology'],
  ['iiit', 'indian institute of information technology'], ['iiser', 'indian institute of science education and research'],
  ['iim', 'indian institute of management'], ['nid', 'national institute of design'],
  ['aiims', 'all india institute of medical sciences'], ['ssc', 'staff selection commission'],
  ['upsc', 'union public service commission'], ['rrb', 'railway recruitment board'],
  ['rpf', 'railway protection force'], ['kvs', 'kendriya vidyalaya sangathan'], ['nvs', 'navodaya vidyalaya samiti'],
  ['emrs', 'eklavya model residential school'], ['cbse', 'central board of secondary education'],
  ['csir', 'council of scientific and industrial research'], ['icar', 'indian council of agricultural research'],
  ['isro', 'indian space research organisation'], ['drdo', 'defence research and development organisation'],
  ['aai', 'airports authority of india'], ['fci', 'food corporation of india'], ['dda', 'delhi development authority'],
  ['iocl', 'indian oil corporation'], ['bel', 'bharat electronics limited'], ['bdl', 'bharat dynamics limited'],
  ['hpcl', 'hindustan petroleum corporation'], ['bhel', 'bharat heavy electricals'], ['bsnl', 'bharat sanchar nigam'],
  ['imd', 'india meteorological department'], ['bis', 'bureau of indian standards'], ['ib', 'intelligence bureau'],
  ['nic', 'national informatics centre'], ['nfl', 'national fertilizers limited'], ['uoh', 'university of hyderabad'],
  ['crpf', 'central reserve police force'], ['bsf', 'border security force'], ['cisf', 'central industrial security force'],
  // Posts and exams
  ['steno', 'stenographer'], ['jts', 'junior technical superintendent'], ['jta', 'junior technical assistant'],
  ['jsa', 'junior secretariat assistant'], ['je', 'junior engineer'], ['aso', 'assistant section officer'],
  ['so', 'section officer'], ['aao', 'assistant accounts officer'], ['pa', 'personal assistant'],
  ['mts', 'multi tasking staff'], ['ldc', 'lower division clerk'], ['udc', 'upper division clerk'],
  ['pgt', 'post graduate teacher'], ['tgt', 'trained graduate teacher'], ['prt', 'primary teacher'],
  ['alp', 'assistant loco pilot'], ['acio', 'assistant central intelligence officer'],
  ['apfc', 'assistant provident fund commissioner'], ['eo', 'enforcement officer'],
  ['asi', 'assistant sub inspector'], ['cgl', 'combined graduate level'], ['chsl', 'combined higher secondary level'],
  ['ldce', 'limited departmental competitive examination'],
];
/** NITs that go by another name. */
const ALSO: [string, string][] = [['manit', 'nit bhopal'], ['svnit', 'nit surat']];

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** What a search looks through: ' words of the entry | its other names '. */
export function searchText(...parts: (string | number)[]): string {
  const text = ` ${plain(parts.join(' '))} `;
  const more = ALSO.filter(([name]) => text.includes(` ${name} `)).map(([, other]) => other);
  const all = `${text}| ${more.join(' | ')} `;
  for (const [short, full] of SAME) {
    const [s, f] = [all.includes(` ${short} `), all.includes(` ${full}`)];
    if (s !== f) more.push(s ? full : short);
  }
  return more.length ? `${text}| ${more.join(' | ')} ` : text;
}

const FILLER = new Set(['the', 'of', 'is', 'an', 'to', 'and', 'for', 'are', 'by', 'in', 'on', 'with', 'what', 'which']);
const TAIL = new Set(['question', 'questions', 'mcq', 'mcqs', 'paper', 'papers', 'vacancy', 'vacancies']);

/** The words that count: "NIT question papers" looks for NIT. */
export function searchWords(typed: string): string[] {
  const words = plain(typed).split(' ').filter(Boolean);
  while (words.length > 1 && TAIL.has(words[words.length - 1])) words.pop();
  const main = words.filter((w) => !FILLER.has(w));
  return main.length ? main : words;
}

const singular = (w: string) => (/^[a-z]{2,}[^su]s$/.test(w) ? w.slice(0, -1) : null);
const has = (text: string, w: string, anyStart: boolean) => {
  if (text.includes(anyStart || w.length > 3 ? ` ${w}` : ` ${w} `)) return true;
  const one = singular(w);
  return one !== null && text.includes(` ${one} `);
};

/**
 * The entries that match what was typed. `found`: those with the words one
 * after another if there are any, else those with every word. `more`: the
 * others that have every word, apart from each other.
 */
export function searchList<T>(list: T[], text: (x: T) => string, typed: string): { found: T[]; more: T[] } {
  const words = searchWords(typed);
  if (!words.length) return { found: list, more: [] };
  const texts = list.map(text);
  let hit = list.map((_, i) => words.every((w) => has(texts[i], w, false)));
  if (!hit.some(Boolean)) hit = list.map((_, i) => words.every((w) => has(texts[i], w, true)));
  const all = list.filter((_, i) => hit[i]);
  if (words.length < 2) return { found: all, more: [] };
  // The last word may go on ("junior assist"), or be a plural.
  const last = words[words.length - 1];
  const ends = [last.length > 3 ? last : `${last} `, ...(singular(last) ? [`${singular(last)} `] : [])];
  const start = ` ${words.slice(0, -1).join(' ')} `;
  const together = new Set(list.filter((_, i) => hit[i] && ends.some((e) => withoutFiller(texts[i]).includes(start + e))));
  if (!together.size) return { found: all, more: [] };
  return { found: all.filter((x) => together.has(x)), more: all.filter((x) => !together.has(x)) };
}

const withoutFiller = (text: string) => ` ${text.split(' ').filter((w) => w && !FILLER.has(w)).join(' ')} `;

/** Finds the typed words inside a question, to mark them: whole words and their plurals, as the database matches them. */
export function searchPattern(typed: string, fromStart = false): RegExp | null {
  const words = [...new Set(searchWords(typed))].flatMap((w) => {
    const y = /[^aeiou]y$/.test(w) ? [`${w.slice(0, -1)}ies`] : /ies$/.test(w) ? [`${w.slice(0, -3)}y`] : [];
    return [w, singular(w) ?? '', ...y].filter(Boolean);
  }).sort((a, b) => b.length - a.length);
  if (!words.length) return null;
  const body = words.map((w) => (/^[a-z]{3,}$/.test(w) ? `${w}(?:s|es)?` : w)).join('|');
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${body})${fromStart ? '[\\p{L}\\p{M}\\p{N}]*' : ''}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
}

/** Every entry that has the words typed, in the order of the list. */
export function searchAny<T>(list: T[], text: (x: T) => string, typed: string): T[] {
  const { found, more } = searchList(list, text, typed);
  if (!more.length) return found;
  const hit = new Set([...found, ...more]);
  return list.filter((x) => hit.has(x));
}

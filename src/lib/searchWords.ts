/**
 * Search in the vacancy and question paper lists. Words match from their
 * start, so "NIT" finds NIT and not "Unit" or "Technician". The website and
 * the Android app have the same file; change both together.
 */
export const searchText = (...parts: (string | number)[]) =>
  ` ${parts.join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;

/** True when the text holds the words typed, one after another. */
export const hasPhrase = (text: string, typed: string) => text.includes(searchText(typed).trimEnd());

/** True when the text holds every word typed, in any order. */
export const hasWords = (text: string, typed: string) =>
  searchText(typed).split(' ').filter(Boolean).every((w) => text.includes(` ${w}`));

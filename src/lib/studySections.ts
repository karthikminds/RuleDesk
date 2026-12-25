/**
 * The signed-in page (/dashboard) holds these sections one after another. The
 * tabs above it go to a section; /mistakes and /attempts are the full lists.
 */
export const SECTIONS = [
  ['dashboard', 'Dashboard'],
  ['mistakes', 'Mistakes'],
  ['revision', 'Revision'],
  ['progress', 'Progress'],
  ['tests', 'My tests'],
] as const;
export type SectionId = (typeof SECTIONS)[number][0];

export const sectionHref = (id: SectionId) => (id === 'dashboard' ? '/dashboard' : `/dashboard#${id}`);

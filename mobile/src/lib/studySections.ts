import { router } from 'expo-router';

/** The sections of My study, in the order they stand on the screen (as on the website's /dashboard). */
export const SECTIONS = [
  ['dashboard', 'Dashboard'], ['mistakes', 'Mistakes'], ['revision', 'Revision'], ['progress', 'Progress'], ['tests', 'My tests'],
] as const;
export type SectionId = (typeof SECTIONS)[number][0];

/** Opens My study at a section, from any screen. */
export const openStudy = (s: SectionId) => router.navigate({ pathname: '/study', params: { s, at: String(Date.now()) } });

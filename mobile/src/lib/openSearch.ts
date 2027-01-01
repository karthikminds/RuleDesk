import { router } from 'expo-router';

/** The kinds of things the search finds, as on the website's /search. */
export type Kind = 'questions' | 'papers' | 'vacancies' | 'tests' | 'written';

/** Opens the one search of the app; `at` changes each time, so the same words work twice. */
export const openSearch = (q = '', kind?: Kind) =>
  router.push({ pathname: '/search', params: { q: q.trim(), ...(kind ? { in: kind } : {}), at: String(Date.now()) } });

import { loadPapers, type PaperItem } from './paperList';
import { anonClient, publicCached } from './publicCache';

/**
 * The published papers, found by address or by RD code, from the copy the
 * Papers page keeps (publicCache), so naming the institution of a test or a
 * question needs no database call. Empty when that list can't be read.
 */
export async function publishedPapers(): Promise<{ bySlug: Map<string, PaperItem>; byCode: Map<string, PaperItem> }> {
  const list = await publicCached('papers-list', () => loadPapers(anonClient())).catch(() => [] as PaperItem[]);
  return { bySlug: new Map(list.map((p) => [p.slug, p])), byCode: new Map(list.map((p) => [p.code, p])) };
}

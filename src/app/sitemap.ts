import type { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';
import { allRows } from '@/lib/allRows';
import { rpcFlag } from '@/lib/rpcFlag';
import { infoPagesPublished } from '@/lib/siteInfo';
import { ISSUES, advertHref } from '@/lib/vacancies';

const BASE = 'https://ruledesk.in';

// Built on each request from the published papers, so new papers appear at once.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE}/papers`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE}/custom-test`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${BASE}/concepts`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE}/pay-calculator`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/vacancies`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${BASE}/contribute`, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${BASE}/feedback`, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${BASE}/privacy`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${BASE}/terms`, changeFrequency: 'yearly', priority: 0.1 },
    { url: `${BASE}/delete-account`, changeFrequency: 'yearly', priority: 0.1 },
  ];
  for (const a of ISSUES.flatMap((i) => i.adverts)) {
    pages.push({ url: `${BASE}${advertHref(a)}`, changeFrequency: 'weekly', priority: 0.5 });
  }
  if (infoPagesPublished()) {
    pages.push(
      { url: `${BASE}/about`, changeFrequency: 'yearly', priority: 0.2 },
      { url: `${BASE}/contact`, changeFrequency: 'yearly', priority: 0.2 },
      { url: `${BASE}/refunds`, changeFrequency: 'yearly', priority: 0.1 },
    );
  }

  try {
    const supabase = await createClient();
    if (await rpcFlag(supabase, 'daily_quiz_visible')) {
      pages.push({ url: `${BASE}/daily-quiz`, changeFrequency: 'daily', priority: 0.8 });
    }
    // Plans is listed only while visitors can open it.
    if (await rpcFlag(supabase, 'plans_visible')) {
      pages.push({ url: `${BASE}/plans`, changeFrequency: 'monthly', priority: 0.4 });
    }
    if (await rpcFlag(supabase, 'most_asked_visible')) {
      pages.push({ url: `${BASE}/concepts/most-asked`, changeFrequency: 'weekly', priority: 0.8 });
    }
    const { data } = await allRows<{ slug: string; updated_at: string | null }>((from, to) => supabase
      .from('papers')
      .select('slug,updated_at')
      .eq('status', 'published')
      .order('code')
      .range(from, to));
    for (const p of data ?? []) {
      pages.push({
        url: `${BASE}/paper/${p.slug}`,
        lastModified: p.updated_at ?? undefined,
        changeFrequency: 'monthly',
        priority: 0.8,
      });
    }
  } catch {
    // If the database can't be reached, the fixed pages still go out.
  }
  return pages;
}

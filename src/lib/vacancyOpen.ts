import { safeLink, type Advert } from './vacancies';
import type { OfficialRecord } from './vacancyOfficial';

/** The two "Open" buttons at the top of an advert's page. The app keeps the same rules in mobile/src/lib/vacancyOpen.ts. */
export type OpenLinks = {
  website: string | null;
  /** href is null when there are several notices: the button then leads down to their list. */
  notice: { label: string; href: string | null; title?: string } | null;
};

const bare = (host: string) => host.toLowerCase().replace(/^www\./, '');
const originOf = (url: string) => /^https:\/\/[^/?#]+/.exec(url)?.[0] ?? '';
const hostOf = (url: string) => bare(originOf(url).slice(8));
/** Website names written in the paper, such as 'www.midhani-india.in'. E-mail addresses don't count. */
const hostsIn = (text: string) =>
  [...text.matchAll(/(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}/gi)].map((m) => bare(m[0]));
const same = (a: string | null, b: string | null) => !!a && !!b && a.replace(/\/$/, '') === b.replace(/\/$/, '');

export function openLinks(a: Advert, o: OfficialRecord | null | undefined): OpenLinks {
  const pdf = safeLink(o?.pdf);
  const page = safeLink(o?.page);
  const apply = safeLink(o?.apply);
  const docs = (o?.docs ?? []).flatMap(([label, url]) => { const u = safeLink(url); return u ? [{ label, url: u }] : []; });
  const postDocs = (o?.posts ?? []).filter((p) => safeLink(p.doc)).length;
  // A page that only takes applications is not the notice.
  const formOnly = /application page|apply online/i.test(o?.pageLabel ?? '');

  let notice: OpenLinks['notice'] = null;
  if (pdf) notice = { label: 'Open notification', href: pdf, title: o?.pdfLabel };
  else if (docs.length === 1) notice = { label: 'Open notification', href: docs[0].url, title: docs[0].label };
  else if (docs.length > 1 || postDocs > 0) notice = { label: 'Open notifications', href: null };
  else if (page && !formOnly) notice = { label: 'Open notice page', href: page, title: o?.pageLabel };
  else if (apply && !page) notice = { label: 'Open notice page', href: apply };

  let website = safeLink(a.site);
  if (!website) {
    // The paper gives the name without https. Use it only where a checked https link is on the same website.
    const hosts = hostsIn(a.site);
    const onSite = (u: string | null): u is string => !!u && hosts.includes(hostOf(u));
    const own = onSite(page) && !formOnly && !same(page, notice?.href ?? null) ? page : null;
    const any = [page, apply, pdf, ...docs.map((d) => d.url)].find(onSite);
    website = own ?? (any ? `${originOf(any)}/` : null);
  }
  // One button is enough where both lead to the same place.
  if (notice?.href && same(website, notice.href)) {
    if (same(notice.href, originOf(notice.href))) notice = null;
    else website = null;
  }
  return { website, notice };
}

/** True for a link that already stands at the top of the page. */
export function isOnTop(url: string | null, top: OpenLinks): boolean {
  return same(url, top.website) || same(url, top.notice?.href ?? null);
}

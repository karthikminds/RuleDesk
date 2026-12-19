import Link from 'next/link';
import { OWNER } from '@/lib/siteInfo';

/**
 * Shared layout and contact block for the Privacy and Terms pages.
 *
 * CONTACT holds the person and address shown for privacy and grievance
 * requests. Fill them in src/lib/siteInfo.ts. While either is empty, the
 * pages point to the feedback form.
 */
export const CONTACT: { name: string; email: string } = { name: OWNER.name, email: OWNER.email };

export const POLICY_UPDATED = '9 December 2026';

export function PolicyShell({
  title, intro, children, updated = POLICY_UPDATED,
}: { title: string; intro: React.ReactNode; children: React.ReactNode; updated?: string }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl sm:text-3xl">{title}</h1>
      <p className="text-muted text-sm mt-2">Last updated: {updated}</p>
      <div className="mt-6 text-ink-2 leading-relaxed space-y-4">{intro}</div>
      <div className="mt-8 space-y-8 text-ink-2 leading-relaxed">{children}</div>
    </div>
  );
}

export function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="space-y-3 scroll-mt-24">
      <h2 className="text-lg sm:text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-5 space-y-1.5">{children}</ul>;
}

export function ContactLine() {
  if (CONTACT.name && CONTACT.email) {
    return (
      <p>
        Write to {CONTACT.name} at{' '}
        <a href={`mailto:${CONTACT.email}`} className="text-brand underline">{CONTACT.email}</a>.
        Please write from the email address on your RuleDesk account, so we can
        confirm the request is yours. We reply within 7 days and settle
        complaints within 30 days.
      </p>
    );
  }
  return (
    <p>
      Use the{' '}
      <Link href="/feedback" className="text-brand underline">feedback form</Link>{' '}
      and leave an email address we can reply to. Please send it while signed in,
      or give the email address on your RuleDesk account, so we can confirm the
      request is yours. We reply within 7 days and settle complaints within 30 days.
    </p>
  );
}

/**
 * A detail still to be filled in (see src/lib/siteInfo.ts). Admins see a
 * marked blank in the preview; the pages never go live while one is empty.
 */
export function Blank({ value, label }: { value: string; label: string }) {
  if (value) return <>{value}</>;
  return (
    <span className="rounded border border-dashed border-warn bg-warn-soft px-1.5 py-0.5 text-warn font-semibold">
      [{label}]
    </span>
  );
}

/** Banner on a page that only admins can see yet. */
export function PreviewBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <div className="rounded-xl border border-warn bg-warn-soft p-4 text-sm text-ink-2 space-y-1">
        <p>
          <strong className="text-ink">Preview, only admins can see this page.</strong>{' '}
          Visitors get &ldquo;page not found&rdquo; until the marked details are
          filled in and the pages are published.
        </p>
        {children}
      </div>
    </div>
  );
}

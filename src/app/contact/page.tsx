import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Blank, PolicyShell, PreviewBanner, Section } from '@/components/Policy';
import { createClient } from '@/lib/supabase/server';
import { OWNER, infoPageAccess, infoPagesPublished } from '@/lib/siteInfo';

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'How to reach RuleDesk.in for questions, complaints, payments and account requests.',
  robots: infoPagesPublished() ? undefined : { index: false },
};

/** Contact page. Hidden from visitors until published (see src/lib/siteInfo.ts). */
export default async function ContactPage() {
  const supabase = await createClient();
  const access = await infoPageAccess(supabase);
  if (access === 'hidden') notFound();
  const preview = access === 'preview';

  return (
    <>
      {preview && (
        <PreviewBanner>
          <p>Phone and postal address are optional. While empty, they don&rsquo;t show on the live page.</p>
        </PreviewBanner>
      )}
      <PolicyShell
        title="Contact us"
        intro={
          <p>
            We&rsquo;re happy to help with questions about papers and answers, your
            account, plans and payments, or anything else on RuleDesk.in.
          </p>
        }
      >
        <div className="card p-5 space-y-3">
          <p>
            <span className="text-muted">Run by: </span>
            <span className="text-ink font-semibold"><Blank value={OWNER.name} label="Your name" /></span>
          </p>
          <p>
            <span className="text-muted">Email: </span>
            {OWNER.email
              ? <a href={`mailto:${OWNER.email}`} className="text-brand underline">{OWNER.email}</a>
              : <Blank value="" label="Contact email" />}
          </p>
          {(OWNER.phone || preview) && (
            <p>
              <span className="text-muted">Phone: </span>
              {OWNER.phone
                ? <a href={`tel:${OWNER.phone.replace(/\s+/g, '')}`} className="text-brand underline">{OWNER.phone}</a>
                : <Blank value="" label="Phone (optional)" />}
            </p>
          )}
          {(OWNER.address || preview) && (
            <p>
              <span className="text-muted">Address: </span>
              <Blank value={OWNER.address} label="Postal address (optional)" />
            </p>
          )}
        </div>

        <Section title="How to write to us">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Please write from the email address on your RuleDesk account, so we can
              confirm the request is yours.
            </li>
            <li>For a payment or refund, give the payment ID from your receipt.</li>
            <li>We reply within 7 days and settle complaints within 30 days.</li>
          </ul>
        </Section>

        <Section title="Feedback and mistakes in answers">
          <p>
            For a mistake in a question or answer, or an idea for the site, the{' '}
            <Link href="/feedback" className="text-brand underline">feedback form</Link>{' '}
            is the quickest way to reach us.
          </p>
        </Section>

        <Section title="Grievances">
          <p>
            Complaints about the site, takedown requests for a question paper, and
            requests to see or delete your data go to{' '}
            <Blank value={OWNER.name} label="Your name" /> at the email above. Our{' '}
            <Link href="/terms" className="text-brand underline">Terms</Link>,{' '}
            <Link href="/privacy" className="text-brand underline">Privacy policy</Link> and{' '}
            <Link href="/refunds" className="text-brand underline">Refund policy</Link>{' '}
            explain how we handle each.
          </p>
        </Section>
      </PolicyShell>
    </>
  );
}

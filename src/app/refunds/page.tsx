import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Blank, List, PolicyShell, PreviewBanner, Section } from '@/components/Policy';
import { createClient } from '@/lib/supabase/server';
import { OWNER, infoPageAccess, infoPagesPublished } from '@/lib/siteInfo';

export const metadata: Metadata = {
  title: 'Refund and cancellation policy',
  description: 'How RuleDesk plans work, how to stop one, and when we refund a payment.',
  robots: infoPagesPublished() ? undefined : { index: false },
};

/**
 * Refund and cancellation policy. Hidden from visitors until published
 * (see src/lib/siteInfo.ts). The terms below are a DRAFT default for the
 * owner to approve or replace before publishing.
 */
export default async function RefundsPage() {
  const supabase = await createClient();
  const access = await infoPageAccess(supabase);
  if (access === 'hidden') notFound();

  const email = OWNER.email
    ? <a href={`mailto:${OWNER.email}`} className="text-brand underline">{OWNER.email}</a>
    : <Blank value="" label="Contact email" />;

  return (
    <>
      {access === 'preview' && (
        <PreviewBanner>
          <p>
            <strong className="text-ink">The refund terms here are a draft for you to approve or replace.</strong>{' '}
            In short: no refund once a plan has started, a full refund for a double
            charge or a plan that didn&rsquo;t start, asked within 7 days. It assumes
            plans are one-time payments that don&rsquo;t renew by themselves.
          </p>
        </PreviewBanner>
      )}
      <PolicyShell
        title="Refund and cancellation policy"
        intro={
          <p>
            This policy explains how RuleDesk plans work, how to stop one and when we
            refund a payment. It sits alongside our{' '}
            <Link href="/terms" className="text-brand underline">Terms of use</Link>.
          </p>
        }
      >
        <Section title="1. How plans work">
          <List>
            <li>
              A plan opens all of RuleDesk for a fixed length of time: 15 days, 30
              days, 60 days or 1 year. Prices are on the{' '}
              <Link href="/plans" className="text-brand underline">Plans page</Link>.
            </li>
            <li>You pay once. Your plan starts as soon as the payment goes through.</li>
            <li>Plans do not renew by themselves, and we never charge you again without you choosing a new plan.</li>
            <li>During the free trial run nothing is charged.</li>
          </List>
        </Section>

        <Section title="2. Cancelling">
          <p>
            Because plans don&rsquo;t renew, there is nothing to cancel. You can stop
            using RuleDesk at any time, and your plan simply ends on its last day. If
            you ask us to delete your account, your plan ends with it.
          </p>
        </Section>

        <Section title="3. When we refund">
          <p>
            A plan opens every paper, answer and test the moment it starts, so we
            don&rsquo;t refund a plan once it has started, including for days you
            didn&rsquo;t use. We do give a full refund when:
          </p>
          <List>
            <li>you were charged but your plan wasn&rsquo;t added to your account and we can&rsquo;t fix it; or</li>
            <li>you were charged more than once for the same plan.</li>
          </List>
        </Section>

        <Section title="4. How to ask for a refund">
          <p>
            Write to {email} within 7 days of the payment, from the email address on
            your RuleDesk account. Give the payment ID from your receipt and tell us
            what went wrong.
          </p>
        </Section>

        <Section title="5. When the money comes back">
          <p>
            We reply within 7 days. If we approve a refund, we send it back to the
            same card, UPI or bank account you paid with. Your bank may take a few
            working days more to show it.
          </p>
        </Section>

        <Section title="6. Questions">
          <p>
            For anything else about a payment, see the{' '}
            <Link href="/contact" className="text-brand underline">Contact page</Link>.
          </p>
        </Section>
      </PolicyShell>
    </>
  );
}

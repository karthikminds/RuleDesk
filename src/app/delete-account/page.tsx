import Link from 'next/link';
import { List, PolicyShell, Section } from '@/components/Policy';
import { createClient } from '@/lib/supabase/server';
import DeleteAccountForm from './DeleteAccountForm';

export const metadata = {
  title: 'Delete your RuleDesk account',
  description:
    'How to delete your RuleDesk account and its data, from the RuleDesk Android app or on this page, and what is deleted.',
  alternates: { canonical: '/delete-account' },
};

// Shows the delete button only to the signed-in person, so it is never cached.
export const dynamic = 'force-dynamic';

/** Google Play asks every app with sign-up for this page (Play Console Help 13327111). */
export default async function DeleteAccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <PolicyShell
      title="Delete your RuleDesk account"
      updated="24 December 2026"
      intro={
        <p>
          You can delete your account on RuleDesk (the RuleDesk Android app and
          ruledesk.in) yourself, at any time. The app and the website share one
          account, so deleting it in one place deletes it in both.
        </p>
      }
    >
      <Section id="delete" title="Delete it here">
        {user ? (
          <DeleteAccountForm email={user.email ?? 'your account'} />
        ) : (
          <div className="card p-5 space-y-3">
            <p>Log in first, so we know the account is yours. The delete button then shows here.</p>
            <Link href="/login?next=/delete-account" className="btn btn-primary">Log in to delete my account</Link>
          </div>
        )}
      </Section>

      <Section title="Delete it in the app">
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Open the RuleDesk app and tap <strong className="text-ink">Me</strong>.</li>
          <li>Tap <strong className="text-ink">Delete my account</strong>.</li>
          <li>Type DELETE and confirm.</li>
        </ol>
      </Section>

      <Section title="What is deleted">
        <p>These go at once, and we cannot bring them back:</p>
        <List>
          <li>your account: name, email address, password and Google sign-in link;</li>
          <li>your tests, answers, scores, paused tests and revision sessions;</li>
          <li>your mistakes, saved questions, notes and study goals;</li>
          <li>papers you uploaded, and any free access or plan on the account;</li>
          <li>your Discussion Desk posts, with the replies to discussions you started; and</li>
          <li>feedback you sent while signed in.</li>
        </List>
      </Section>

      <Section title="What may stay for a while">
        <List>
          <li>
            Database backups and technical logs kept by our hosting and database
            providers, which clear by themselves after a short period.
          </li>
          <li>
            Feedback you sent while signed out, because it is not linked to an
            account. Tell us in the feedback form if you want it removed.
          </li>
          <li>Anything the law requires us to keep.</li>
        </List>
      </Section>

      <Section title="If you cannot log in">
        <p>
          Use{' '}
          <Link href="/forgot-password" className="text-brand underline">Forgot password</Link>{' '}
          to get back in. If that does not work, write to us with the{' '}
          <Link href="/feedback?from=/delete-account" className="text-brand underline">feedback form</Link>.
          Say that you want your RuleDesk account deleted and give the email address
          on it. We will write to that address to confirm the request is yours, and
          delete the account within 30 days.
        </p>
        <p>
          More on the data we hold is in our{' '}
          <Link href="/privacy" className="text-brand underline">Privacy policy</Link>.
        </p>
      </Section>
    </PolicyShell>
  );
}

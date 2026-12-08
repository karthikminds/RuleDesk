import FeedbackForm from './FeedbackForm';

export const metadata = { title: 'Feedback' };

export default async function FeedbackPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.from) ? sp.from[0] : sp.from;
  // Only a path on this site, never an outside address.
  const from = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw.slice(0, 300) : '';

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl sm:text-3xl">Send feedback</h1>
      <p className="text-muted mt-2">
        RuleDesk is in its trial run and everything is free. Tell us what helped,
        what was wrong or missing, and which papers you want added.
      </p>
      <FeedbackForm from={from} />
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Blank, PolicyShell, PreviewBanner, Section } from '@/components/Policy';
import { allRows } from '@/lib/allRows';
import { createClient } from '@/lib/supabase/server';
import { OWNER, infoPageAccess, infoPagesPublished } from '@/lib/siteInfo';

export const metadata: Metadata = {
  title: 'About us',
  description: 'What RuleDesk.in is, what it offers and who runs it.',
  robots: infoPagesPublished() ? undefined : { index: false },
};

const n = (v: number) => v.toLocaleString('en-IN');

/** About page. Hidden from visitors until published (see src/lib/siteInfo.ts). */
export default async function AboutPage() {
  const supabase = await createClient();
  const access = await infoPageAccess(supabase);
  if (access === 'hidden') notFound();

  const { data } = await allRows<{ org_id: string; paper_type: string; question_count: number | null }>((from, to) => supabase
    .from('papers').select('org_id,paper_type,question_count').eq('status', 'published').order('code').range(from, to));
  const rows = data ?? [];
  const papers = rows.length;
  const questions = rows.filter((r) => r.paper_type === 'objective').reduce((s, r) => s + (r.question_count ?? 0), 0);
  const orgs = new Set(rows.map((r) => r.org_id)).size;

  return (
    <>
      {access === 'preview' && <PreviewBanner />}
      <PolicyShell
        title="About us"
        intro={
          <p>
            RuleDesk.in is a place to prepare for central government recruitment
            exams with reference question papers. Every answer comes with
            an explanation and the rule position behind it, so you learn the rule
            and not just the option.
          </p>
        }
      >
        {papers > 0 && (
          <div className="grid grid-cols-3 gap-3">
            {[
              [n(papers), 'question papers'],
              [n(questions), 'MCQs'],
              [n(orgs), 'organisations'],
            ].map(([v, label]) => (
              <div key={label} className="card p-4 text-center">
                <p className="text-2xl font-extrabold text-ink">{v}</p>
                <p className="text-sm text-muted mt-1">{label}</p>
              </div>
            ))}
          </div>
        )}

        <Section title="What you can do here">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Read question papers from central government recruitments and competitive exams, credited to the body that set each one.</li>
            <li>Practise them as tests, or by topic in topic-wise and mock tests.</li>
            <li>See the explanation and rule position for each MCQ, and model answers for written papers.</li>
            <li>Keep a mistake notebook, revise and track your progress.</li>
            <li>Ask and answer questions on the Discussion Desk.</li>
            <li>Search a rule or concept across all the questions.</li>
          </ul>
        </Section>

        <Section title="Who runs RuleDesk">
          <p>
            RuleDesk is run by <Blank value={OWNER.name} label="Your name" />.
          </p>
          <p>
            <strong className="text-ink">
              RuleDesk is an independent site. It is not run by, connected with or
              endorsed by any ministry, department, recruitment board, commission or
              other government body.
            </strong>{' '}
            Always check notifications, syllabi and results on the official website of
            the body concerned.
          </p>
        </Section>

        <Section title="Help us grow">
          <p>
            If you have a question paper from a central government recruitment, you
            can <Link href="/contribute" className="text-brand underline">upload it</Link>.
            If you spot a mistake in an answer, please tell us through the{' '}
            <Link href="/feedback" className="text-brand underline">feedback form</Link>.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            See the <Link href="/contact" className="text-brand underline">Contact page</Link>{' '}
            to reach us. Plans and prices are on the{' '}
            <Link href="/plans" className="text-brand underline">Plans page</Link>.
          </p>
        </Section>
      </PolicyShell>
    </>
  );
}

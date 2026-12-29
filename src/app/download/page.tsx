import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Icon, { type IconName } from '@/components/Icon';
import Logo from '@/components/Logo';
import { ANDROID_APP } from '@/lib/androidApp';

const TITLE = 'Download the RuleDesk Android app';
const DESCRIPTION =
  'The free RuleDesk app for Android phones, straight from ruledesk.in: question papers as tests, the Daily quiz, central government vacancies and your mistakes to revise.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/download' },
  openGraph: {
    type: 'website', siteName: 'RuleDesk.in', locale: 'en_IN', url: '/download', title: TITLE, description: DESCRIPTION,
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'RuleDesk' }],
  },
  twitter: { card: 'summary', title: TITLE, description: DESCRIPTION, images: ['/icons/icon-512.png'] },
};

const HAS: [IconName, string][] = [
  ['doc', 'Question papers in Practice or Exam mode, with the rule behind each answer'],
  ['flame', 'Daily quiz: 30 office rules questions every day, with a top 10'],
  ['briefcase', 'Central government vacancies, closing soonest first'],
  ['chart', 'Your mistakes, scores and paused tests, the same as on this website'],
];

const SHOTS: [string, string][] = [
  ['home', 'Home: vacancies, question papers and the Daily quiz'],
  ['exam', 'A question in Exam mode, with the clock on top'],
  ['answer', 'Practice mode: the answer with its rule'],
  ['asked', 'Most asked: the rules exams ask again and again'],
];

const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold text-ink">{children}</strong>;

const STEPS: [string, React.ReactNode][] = [
  ['Download', <>Tap <B>Download the app</B> above. If your browser says the file might be harmful, tap <B>Download anyway</B>. It says this for every app file that is not from Google Play.</>],
  ['Open the file', <>Tap <B>Open</B> when the download ends, or find <B>RuleDesk-{ANDROID_APP.version}.apk</B> in Downloads.</>],
  ['Allow it once', <>The first time, Android asks about apps from this source. Tap <B>Settings</B>, turn on <B>Allow from this source</B> and go back.</>],
  ['Install', <>Tap <B>Install</B>. If Google Play Protect offers to scan the app, let it scan, then install.</>],
  ['Log in', <>Open RuleDesk and log in with the account you use here. Your tests, scores and mistakes are already there.</>],
];

export default function DownloadPage() {
  const { live, version, date, sizeMB, android, sha256 } = ANDROID_APP;
  if (!live) notFound();
  const facts: [string, string][] = [
    ['Version', version], ['Date', date], ['Size', `${sizeMB} MB`], ['Works on', `Android ${android} or newer`],
  ];
  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-5xl px-4 pt-7 pb-7">
          <div className="flex items-center gap-4">
            <Logo size={56} />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl leading-tight">RuleDesk for Android</h1>
              <p className="mt-1 text-muted">Free, straight from ruledesk.in</p>
            </div>
          </div>
          {/* A plain link, not Next's: the address answers with the file. */}
          <a href="/download/RuleDesk.apk" className="btn btn-primary !px-6 !py-3.5 mt-5 w-full sm:w-auto text-base">
            <Icon name="download" size={20} /> Download the app
          </a>
          <p className="mt-3 text-sm text-muted">On a computer? Open <B>ruledesk.in/download</B> on your phone.</p>
          <dl className="card mt-5 grid grid-cols-2 sm:grid-cols-4">
            {facts.map(([k, v], i) => (
              <div key={k} className={`px-4 py-3 border-line ${i % 2 ? 'border-l' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''} sm:border-l sm:first:border-l-0`}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className="mt-0.5 font-semibold text-[0.95rem]">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 pt-7 space-y-8">
        <ul className="-mx-4 px-4 flex gap-3 overflow-x-auto pb-2 snap-x" aria-label="Pictures of the app">
          {SHOTS.map(([file, alt]) => (
            <li key={file} className="snap-start shrink-0">
              <Image src={`/app/${file}.webp`} alt={alt} width={200} height={400} unoptimized className="rounded-xl border border-line" />
            </li>
          ))}
        </ul>

        <section>
          <h2 className="text-xl">What is in the app</h2>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 text-ink-2">
            {HAS.map(([icon, text]) => (
              <li key={icon} className="flex items-start gap-2.5"><Icon name={icon} size={20} className="mt-0.5 text-brand" />{text}</li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-xl">How to install it</h2>
          <ol className="card mt-3 divide-y divide-line">
            {STEPS.map(([name, text], i) => (
              <li key={name} className="flex gap-3.5 px-4 py-3.5">
                <span className="grid place-items-center size-7 rounded-full bg-brand text-white text-sm font-semibold shrink-0">{i + 1}</span>
                <div>
                  <p className="font-semibold text-ink">{name}</p>
                  <p className="text-ink-2 text-[0.95rem] leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-muted">The words can differ a little from phone to phone. If you had a test version of the app, uninstall it once first.</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="card p-5">
            <h2 className="text-lg">Keep it safe</h2>
            <p className="mt-2 text-ink-2">
              Take the app only from <B>ruledesk.in/download</B>, not from a file sent on WhatsApp or another site. It does not ask
              for your contacts, messages, photos, camera or location.
            </p>
          </div>
          <div className="card p-5">
            <h2 className="text-lg">New versions</h2>
            <p className="mt-2 text-ink-2">
              Small changes arrive by themselves. When there is a new version to install, the app tells you and brings you
              here. Install it over the old one and everything stays.
            </p>
          </div>
        </section>

        <div className="text-sm text-muted space-y-2">
          <p>
            RuleDesk is an independent study app, not a government app. An iPhone can&rsquo;t install it, but this website works there
            the same way. See <Link href="/privacy" className="text-brand underline">Privacy</Link> for what the app sends, or{' '}
            <Link href="/feedback" className="text-brand underline">tell us</Link> if it does not install.
          </p>
          {sha256 && <p className="break-all">SHA-256 of the file: <span className="code">{sha256}</span></p>}
        </div>
      </div>
    </>
  );
}

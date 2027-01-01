'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import {
  exams, placeOf, startAsked, type AskedExam, type AskedRule, type AskedSame, type AskedSimilar, type MostAskedData,
} from '@/lib/mostAsked';
import { questionText } from '@/lib/questionText';

type Tab = 'rules' | 'same' | 'similar';

const NOTE: Record<Tab, string> = {
  rules: 'Rules asked in 8 or more exams. Press a rule to see the exams and years.',
  same: 'The same question, word for word, in 2 or more exams.',
  similar: 'The same point asked in different words, in 3 or more exams.',
};
const FIRST: Record<Tab, number> = { rules: 12, same: 10, similar: 10 };
const MORE = 20;

/** The three lists of Most asked, with a search and a subject filter over all of them. */
export default function MostAsked({ data }: { data: MostAskedData }) {
  const [tab, setTab] = useState<Tab>('rules');
  const [q, setQ] = useState('');
  const [book, setBook] = useState('');
  const [shown, setShown] = useState(FIRST);
  // Open rules and answers, by list and id.
  const [open, setOpen] = useState<Set<string>>(() => new Set(data.rules[0] ? [`r${data.rules[0].key}`] : []));
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });

  const byId = useMemo(() => new Map(data.exams.map((e) => [e[0], e])), [data.exams]);
  const years = useMemo(() => [...new Set(data.exams.map((e) => e[3]))].sort().slice(-6), [data.exams]);
  const books = useMemo(() => [...new Set([...data.rules, ...data.same, ...data.similar].map((x) => x.book))].sort(), [data]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (b: string, ...texts: string[]) => {
    if (book && b !== book) return false;
    const all = texts.join(' ').toLowerCase();
    return words.every((w) => all.includes(w));
  };
  const lists = {
    rules: data.rules.filter((x) => hit(x.book, x.title, x.label, x.book, ...x.points.map((p) => p[0]))),
    same: data.same.filter((x) => hit(x.book, x.question, x.answer, x.label, x.book)),
    similar: data.similar.filter((x) => hit(x.book, x.point, x.label, x.book, ...x.ways.map((w) => w[0]))),
  };
  const total = lists[tab].length;
  const cards: ReactNode[] = tab === 'rules'
    ? lists.rules.slice(0, shown.rules).map((x) => <RuleCard key={x.key} x={x} years={years} byId={byId} open={open.has(`r${x.key}`)} toggle={() => toggle(`r${x.key}`)} />)
    : tab === 'same'
      ? lists.same.slice(0, shown.same).map((x) => <SameCard key={x.id} x={x} byId={byId} open={open.has(`s${x.id}`)} show={() => toggle(`s${x.id}`)} />)
      : lists.similar.slice(0, shown.similar).map((x) => <SimilarCard key={x.id} x={x} byId={byId} open={open.has(`v${x.id}`)} show={() => toggle(`v${x.id}`)} />);
  const left = total - cards.length;
  const field = 'h-11 w-full min-w-0 rounded-full border border-transparent bg-surface text-base shadow-[var(--soft-shadow)] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft';

  return (
    <>
      <div className="mt-4 grid items-center gap-2.5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Show">
          {([['rules', 'By rule'], ['same', 'Same question'], ['similar', 'Similar questions']] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}
              className={`min-h-[54px] cursor-pointer rounded-[14px] px-1.5 py-1.5 text-[13px] leading-tight font-semibold shadow-[var(--soft-shadow)] sm:text-sm ${tab === k ? 'bg-brand text-white' : 'bg-surface text-ink-2 hover:text-brand'}`}>
              <b className={`block font-display text-lg font-semibold ${tab === k ? '' : 'text-brand'}`}>{lists[k].length}</b>
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-2 md:grid-cols-[minmax(0,1fr)_190px]">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rules" aria-label="Search the lists" className={`${field} px-4`} />
          <select value={book} onChange={(e) => setBook(e.target.value)} aria-label="Subject" className={`${field} pr-2 pl-3`}>
            <option value="">All subjects</option>
            {books.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
      </div>
      <p className="mt-3.5 mb-2.5 px-0.5 text-sm text-muted" aria-live="polite">{total ? NOTE[tab] : 'Nothing found here. Try another word, subject or list.'}</p>
      <div className={`grid items-start gap-2.5 ${tab === 'rules' ? '' : 'md:grid-cols-2'}`}>{cards}</div>
      {left > 0 && (
        <div className="mt-4 text-center">
          <button type="button" className="btn btn-outline min-h-11 w-full sm:w-auto sm:min-w-64" onClick={() => setShown({ ...shown, [tab]: shown[tab] + MORE })}>
            Show {Math.min(left, MORE)} more
          </button>
        </div>
      )}
    </>
  );
}

type ById = Map<number, AskedExam>;

/** The exams it came in, newest year first; each opens its paper. */
function Papers({ ids, byId }: { ids: number[]; byId: ById }) {
  const list = ids.map((i) => byId.get(i)).filter((e): e is AskedExam => Boolean(e));
  return (
    <div className="grid gap-2">
      {[...new Set(list.map((e) => e[3]))].sort((a, b) => b - a).map((y) => (
        <div key={y} className="grid grid-cols-[44px_minmax(0,1fr)] gap-2.5">
          <span className="font-display text-sm leading-[26px] font-semibold">{y}</span>
          <span className="flex flex-wrap gap-1.5">
            {list.filter((e) => e[3] === y).map(([id, org, label, , slug]) => (
              <Link key={id} href={`/paper/${slug}`} prefetch={false}
                className="rounded-[13px] bg-brand-soft px-2.5 py-[3px] text-[13px] leading-5 text-brand hover:bg-brand-line dark:text-[#7ba0ff]">
                {org}, {label.replace(` ${y}`, '')}
              </Link>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function RuleCard({ x, years, byId, open, toggle }: { x: AskedRule; years: number[]; byId: ById; open: boolean; toggle: () => void }) {
  const inYear = (y: number) => x.exams.filter((i) => byId.get(i)?.[3] === y).length;
  return (
    <article className="card overflow-hidden">
      <h2 className="font-sans text-base tracking-normal">
        <button type="button" onClick={toggle} aria-expanded={open}
          className="grid w-full cursor-pointer grid-cols-[44px_minmax(0,1fr)_20px] items-center gap-3 px-3.5 py-3 text-left hover:bg-brand-soft focus-visible:-outline-offset-2 md:grid-cols-[52px_minmax(0,1fr)_330px_20px] md:gap-4 md:px-4.5 md:py-2.5">
          <span className="grid size-11 place-content-center rounded-xl bg-brand-soft text-center font-display text-lg leading-none font-semibold text-brand dark:text-[#7ba0ff]">
            {x.exams.length}<small className="font-sans text-[11px] leading-tight font-medium text-muted">exams</small>
          </span>
          <span>
            <b className="block leading-snug font-semibold">{x.title}</b>
            <span className="block text-[13.5px] font-normal text-muted">{placeOf(x)}</span>
          </span>
          <span aria-hidden className="hidden grid-cols-6 gap-1.5 md:grid">
            {years.map((y) => {
              const n = inYear(y);
              return (
                <span key={y} className={`rounded-lg py-1 text-center text-xs leading-tight font-normal ${n ? 'bg-brand-line text-brand-dark dark:text-ink' : 'bg-muted-soft text-muted'}`}>
                  {y}<b className="block font-display text-sm font-semibold">{n || '·'}</b>
                </span>
              );
            })}
          </span>
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
            className={`text-brand transition-transform ${open ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h2>
      {open && (
        <div className="grid gap-x-8 gap-y-4 border-t border-line p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:p-4.5">
          <div>
            <h3 className="mb-1 text-[15px]">What they ask</h3>
            <ul className="divide-y divide-line">
              {x.points.map(([point, n, note]) => (
                <li key={point} className="flex items-baseline justify-between gap-2.5 py-1.5 text-[14.5px]">
                  <span>{point}{note && <small className="block text-[13px] text-warn">{note}</small>}</span>
                  <span className="shrink-0 text-[13.5px] whitespace-nowrap text-muted">{exams(n)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-1.5 text-[15px]">Where it came</h3>
            <Papers ids={x.exams} byId={byId} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:col-span-2">
            <Link href={startAsked(x.key)} prefetch={false} className="btn btn-primary min-h-11">Practise this rule</Link>
            <span className="text-sm text-muted">
              {x.questions} questions from exams{x.chapters > 0 && `, ${x.chapters} more from chapters`}
            </span>
          </div>
        </div>
      )}
    </article>
  );
}

function Head({ tag, tone, x }: { tag: string; tone: string; x: AskedSame | AskedSimilar }) {
  return (
    <p className="flex flex-wrap gap-1.5">
      <span className={`tag !text-[12.5px] ${tone}`}>{tag}, {exams(x.exams.length)}</span>
      <span className="tag tag-muted !text-[12.5px] !whitespace-normal">{placeOf(x)}</span>
    </p>
  );
}

const Changed = ({ note }: { note: string }) => (note ? <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-ink">{note}</p> : null);

function SameCard({ x, byId, open, show }: { x: AskedSame; byId: ById; open: boolean; show: () => void }) {
  return (
    <article className="card grid gap-2.5 p-3.5 sm:p-4">
      <Head tag="Same words" tone="tag-ok" x={x} />
      <h2 className="font-sans text-[15px] leading-snug tracking-normal whitespace-pre-line">{questionText(x.question)}</h2>
      <Changed note={x.note} />
      {open ? (
        <div className="rulebox !text-[14.5px]">
          {x.options && <ol className="mb-1">{x.options.map((o, i) => <li key={i}>{'ABCD'[i]}. {o}</li>)}</ol>}
          <b className="font-semibold">Answer:</b> {x.answer}
        </div>
      ) : <div><button type="button" onClick={show} className="btn btn-outline min-h-11">Show answer</button></div>}
      <Papers ids={x.exams} byId={byId} />
    </article>
  );
}

function SimilarCard({ x, byId, open, show }: { x: AskedSimilar; byId: ById; open: boolean; show: () => void }) {
  return (
    <article className="card grid gap-2.5 p-3.5 sm:p-4">
      <Head tag="Similar" tone="tag-brand" x={x} />
      <h2 className="font-sans text-[15px] leading-snug tracking-normal">{x.point}</h2>
      <Changed note={x.note} />
      {open ? (
        <>
          <ul className="list-disc space-y-1.5 pl-5 text-[14.5px] text-ink-2">
            {x.ways.map(([question, answer], i) => <li key={i}>{question} <b className="font-semibold text-ink">{answer}</b></li>)}
          </ul>
          <Papers ids={x.exams} byId={byId} />
        </>
      ) : (
        <div>
          <button type="button" onClick={show} className="btn btn-outline min-h-11">
            See how it was asked, {x.ways.length} {x.ways.length === 1 ? 'way' : 'ways'}
          </button>
        </div>
      )}
    </article>
  );
}

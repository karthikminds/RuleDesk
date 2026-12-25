'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ShortBox } from './ListRow';
import Sheet from './Sheet';
import { paperAction, postLabel, type PaperGroup, type PaperItem } from '@/lib/paperList';

const num = (n: number) => n.toLocaleString('en-IN');

function Arrow() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
  );
}

function Cells({ p, label, facts, action }: { p: PaperItem; label: string; facts: string[]; action: string }) {
  // Narrow columns say "100 Qs" in place of "100 questions" (.nl-q in globals.css).
  const [before, after] = [p.org, ...facts].join(', ').split(' questions');
  return (
    <>
      <ShortBox org={p.org} />
      <span className="nl-ln nl-two">
        <b>{label}</b>
        <span>{before}{after !== undefined && <><span className="nl-q"> questions</span><span className="nl-qs"> Qs</span>{after}</>}</span>
      </span>
      <span className="nl-wh">{p.year}</span>
      <span className="nl-cta">{action}<Arrow /></span>
    </>
  );
}

/** One question paper, or all shifts of one exam: those open in a box to choose from. */
export default function PaperRow({ group, openAccess }: { group: PaperGroup; openAccess: boolean }) {
  const [open, setOpen] = useState(false);
  const { papers, label } = group;
  const p = papers[0];
  const free = (x: PaperItem) => (openAccess ? '' : x.access === 'premium' ? 'Pass' : x.access === 'free_sample' ? 'Free' : '');

  if (papers.length === 1) {
    const facts = [
      p.questions ? `${p.questions} questions` : '', p.minutes ? `${p.minutes} mins` : '',
      p.type === 'descriptive' ? 'model answers' : '',
      p.type === 'objective' && !p.questions ? 'coming soon' : '', free(p),
    ].filter(Boolean);
    return (
      <Link href={`/paper/${p.slug}`} prefetch={false} className="nl-row" title={[`${p.org}: ${p.post}`, p.year, ...facts].join(', ')}>
        <Cells p={p} label={postLabel(p.post)} facts={facts} action={paperAction(p)} />
      </Link>
    );
  }

  const shifts = papers.every((x) => /Shift \d+$/.test(x.post));
  const total = papers.reduce((s, x) => s + x.questions, 0);
  const facts = [`${papers.length} ${shifts ? 'shifts' : 'papers'}`, total ? `${num(total)} questions` : ''].filter(Boolean);
  const list = [...papers].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  const name = (x: PaperItem, i: number) => {
    const shift = /Shift (\d+)$/.exec(x.post);
    if (shift) return `Shift ${Number(shift[1])}`;
    return /\((Set [A-Z])\)$/.exec(x.post)?.[1] ?? `Paper ${i + 1}`;
  };
  return (
    <>
      <button type="button" className="nl-row" onClick={() => setOpen(true)} title={[`${p.org}: ${label}`, p.year, ...facts].join(', ')}>
        <Cells p={p} label={label} facts={facts} action="Choose" />
      </button>
      <Sheet title={`${label} ${p.year}, ${p.org}`} open={open} onClose={() => setOpen(false)}>
        <div className="shifts">
          {list.map((x, i) => (
            <Link key={x.code} href={`/paper/${x.slug}`} prefetch={false}>
              <b>{name(x, i)}</b>
              <span>{x.when || x.code}</span>
              <span>{[x.questions ? `${x.questions} questions` : 'Coming soon', free(x)].filter(Boolean).join(', ')}</span>
            </Link>
          ))}
        </div>
      </Sheet>
    </>
  );
}

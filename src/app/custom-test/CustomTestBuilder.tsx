'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import Icon from '@/components/Icon';
import {
  encodeCounts, MAX_PER_TOPIC, MAX_TOTAL, MIN_TOTAL, type ExamModel,
} from '@/lib/customTests';

export type BuilderTopic = { code: string; title: string; available: number };

const SCRATCH = 'scratch';

/** Pick an exam model, adjust questions per topic and minutes, then start. */
export default function CustomTestBuilder({
  topics, models, initialModel, signedIn,
}: { topics: BuilderTopic[]; models: ExamModel[]; initialModel: string; signedIn: boolean }) {
  const byCode = useMemo(() => new Map(topics.map((t) => [t.code, t])), [topics]);
  const cap = (code: string, n: number) =>
    Math.max(0, Math.min(n, MAX_PER_TOPIC, byCode.get(code)?.available ?? 0));

  const fromModel = (code: string) => {
    const m = models.find((x) => x.code === code);
    const rows = (m?.sections ?? []).filter((s) => byCode.has(s.set)).map((s) => ({ set: s.set, count: cap(s.set, s.count) }));
    return { rows, minutes: m?.minutes ?? 60 };
  };

  const [model, setModel] = useState(initialModel);
  const [rows, setRows] = useState(() => fromModel(initialModel).rows);
  const [minutes, setMinutes] = useState(() => fromModel(initialModel).minutes);
  const [minutesTouched, setMinutesTouched] = useState(false);
  const [changed, setChanged] = useState(false);

  const total = rows.reduce((a, r) => a + r.count, 0);
  const shownMinutes = model === SCRATCH && !minutesTouched ? Math.max(5, total) : minutes;
  const current = models.find((m) => m.code === model);
  const short = current?.sections.filter((s) => (byCode.get(s.set)?.available ?? 0) < s.count) ?? [];

  function pick(code: string) {
    setModel(code);
    setChanged(false);
    setMinutesTouched(false);
    if (code === SCRATCH) { setRows([]); setMinutes(30); return; }
    const next = fromModel(code);
    setRows(next.rows);
    setMinutes(next.minutes);
  }

  function setCount(set: string, n: number) {
    setChanged(true);
    setRows((rs) => rs.map((r) => (r.set === set ? { ...r, count: cap(set, Number.isFinite(n) ? n : 0) } : r)));
  }
  function remove(set: string) {
    setChanged(true);
    setRows((rs) => rs.filter((r) => r.set !== set));
  }
  function add(set: string) {
    if (!set) return;
    setChanged(true);
    setRows((rs) => [...rs, { set, count: cap(set, 10) }]);
  }

  const unused = topics.filter((t) => t.available > 0 && !rows.some((r) => r.set === t.code));
  const title = current ? (changed ? `${current.title} (my mix)` : current.title) : 'My mock test';

  let problem: string | null = null;
  if (total < MIN_TOTAL) problem = `Add at least ${MIN_TOTAL} questions to start.`;
  else if (total > MAX_TOTAL) problem = `A test can have up to ${MAX_TOTAL} questions. Lower a few counts.`;

  const counts = Object.fromEntries(rows.map((r) => [r.set, r.count]));
  const startHref = `/custom-test/start?${new URLSearchParams({
    c: encodeCounts(counts), t: String(Math.min(240, Math.max(5, shownMinutes))), n: title,
  }).toString()}`;
  const href = signedIn ? startHref : `/login?next=${encodeURIComponent(startHref)}`;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-labelledby="models">
        <h2 id="models" className="text-xl">1. Choose an exam model</h2>
        <p className="text-sm text-muted mt-1">
          RuleDesk practice patterns, worked out from the past papers on the site. They are a guide,
          not the official pattern of any exam.
        </p>
        <ul className="mt-3 space-y-2" role="radiogroup" aria-label="Exam model">
          {[...models, null].map((m) => {
            const code = m?.code ?? SCRATCH;
            const on = model === code;
            const qs = m ? m.sections.reduce((a, s) => a + s.count, 0) : null;
            return (
              <li key={code}>
                <button
                  type="button" role="radio" aria-checked={on} onClick={() => pick(code)}
                  className={`card w-full text-left p-4 transition ${on ? '!border-brand ring-2 ring-brand-soft' : 'hover:border-brand-line'}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-semibold leading-snug">{m?.title ?? 'Start from scratch'}</span>
                    {on && <Icon name="check" size={18} className="shrink-0 text-brand" />}
                  </span>
                  <span className="block mt-1 text-sm text-muted">
                    {m ? m.forPosts : 'Pick your own topics and numbers.'}
                  </span>
                  {m && (
                    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                      <span className="inline-flex items-center gap-1.5"><Icon name="questions" size={14} />{qs} Questions</span>
                      <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{m.minutes} Mins</span>
                      <span className="inline-flex items-center gap-1.5"><Icon name="layers" size={14} />{m.sections.length} topics</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="mix" className="lg:sticky lg:top-20 self-start">
        <h2 id="mix" className="text-xl">2. Questions per topic</h2>
        {current && <p className="text-sm text-muted mt-1">{current.basis}</p>}
        <div className="card mt-3 p-4 sm:p-5">
          {rows.length === 0 ? (
            <p className="text-sm text-muted py-4 text-center">No topics yet. Add one below.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((r) => {
                const t = byCode.get(r.set)!;
                const limit = Math.min(MAX_PER_TOPIC, t.available);
                return (
                  <li key={r.set} className="py-3 flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[12rem]">
                      <span className="block text-[0.925rem] font-medium leading-snug">{t.title}</span>
                      <span className="block text-xs text-muted">{t.available.toLocaleString('en-IN')} in the bank</span>
                    </span>
                    <span className="inline-flex items-center rounded-full border border-line bg-surface">
                      <button type="button" className="px-3 py-1.5 text-lg leading-none text-ink-2 hover:text-brand disabled:opacity-40"
                        aria-label={`Fewer ${t.title} questions`} disabled={r.count <= 0}
                        onClick={() => setCount(r.set, r.count - 5)}>−</button>
                      <input
                        type="number" inputMode="numeric" min={0} max={limit} value={r.count}
                        aria-label={`${t.title} questions`}
                        onChange={(e) => setCount(r.set, parseInt(e.target.value || '0', 10))}
                        className="w-14 border-x border-line bg-transparent py-1.5 text-center tabular-nums outline-none"
                      />
                      <button type="button" className="px-3 py-1.5 text-lg leading-none text-ink-2 hover:text-brand disabled:opacity-40"
                        aria-label={`More ${t.title} questions`} disabled={r.count >= limit}
                        onClick={() => setCount(r.set, r.count + 5)}>+</button>
                    </span>
                    <button type="button" onClick={() => remove(r.set)} className="text-sm text-muted hover:text-bad">Remove</button>
                  </li>
                );
              })}
            </ul>
          )}

          {unused.length > 0 && (
            <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Add a topic</span>
              <select
                value="" onChange={(e) => add(e.target.value)}
                className="flex-1 min-w-0 max-w-full sm:min-w-[12rem] rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-brand"
              >
                <option value="">Choose a topic…</option>
                {unused.map((t) => <option key={t.code} value={t.code}>{t.title}</option>)}
              </select>
            </label>
          )}

          {short.length > 0 && (
            <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
              The bank has fewer questions than this model asks for on {short.map((s) => byCode.get(s.set)?.title).join(', ')}, so
              those counts are set to what is there.
            </p>
          )}

          <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-end gap-4">
            <div>
              <span className="block text-xs text-muted">Total</span>
              <span className="font-display text-2xl font-bold tabular-nums">{total}</span>
              <span className="text-sm text-muted"> questions</span>
            </div>
            <label className="block">
              <span className="block text-xs text-muted">Minutes</span>
              <input
                type="number" inputMode="numeric" min={5} max={240} value={shownMinutes}
                onChange={(e) => { setMinutesTouched(true); setMinutes(parseInt(e.target.value || '0', 10) || 0); }}
                className="mt-0.5 w-20 rounded-lg border border-line bg-surface px-3 py-1.5 tabular-nums outline-none focus:border-brand"
              />
            </label>
            <div className="ml-auto">
              {problem ? (
                <button type="button" disabled className="btn btn-primary">Start the test</button>
              ) : (
                <Link href={href} className="btn btn-primary">{signedIn ? 'Start the test' : 'Log in to start'}</Link>
              )}
            </div>
          </div>
          {problem && <p className="mt-2 text-sm text-bad">{problem}</p>}
          <p className="mt-3 text-xs text-muted">
            One mark a question, no negative marks. Questions come topic by topic, in random order within each topic.
          </p>
        </div>
      </section>
    </div>
  );
}

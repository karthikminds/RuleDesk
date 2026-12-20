'use client';

import { useEffect, useState } from 'react';
import type { Speed } from '@/lib/siteStats';
import type { GoogleProblem } from '@/lib/google';

/**
 * Lab speed test with Google PageSpeed Insights, run from Google's servers
 * against the live site. Shows the last result (kept 6 hours) on open; "Test
 * again" asks for a new one.
 */

const PAGES = ['/', '/papers', '/vacancies', '/topic-tests'];
type Answer = { ok: true; data: Speed } | { ok: false; problem: GoogleProblem };

function tone(score: number | null) {
  if (score === null) return 'text-muted';
  const s = score > 1 ? score / 100 : score;
  return s >= 0.9 ? 'text-ok' : s >= 0.5 ? 'text-warn' : 'text-bad';
}

async function load(path: string, strategy: string, fresh: boolean): Promise<Answer> {
  try {
    const qs = new URLSearchParams({ path, strategy, ...(fresh ? { fresh: '1' } : {}) });
    const res = await fetch(`/api/admin/speed?${qs}`, { cache: 'no-store' });
    const json = (await res.json()) as Answer | { error: string };
    return 'ok' in json ? json : { ok: false, problem: { kind: 'error', detail: json.error } };
  } catch (e) {
    return { ok: false, problem: { kind: 'error', detail: e instanceof Error ? e.message : 'Network error' } };
  }
}

export default function SpeedTest() {
  const [path, setPath] = useState('/');
  const [strategy, setStrategy] = useState<'mobile' | 'desktop'>('mobile');
  // The answer is stored with the choice it belongs to, so a change of page
  // shows "loading" until its own answer arrives.
  const [result, setResult] = useState<{ key: string; answer: Answer } | null>(null);
  const [testing, setTesting] = useState(false);
  const key = `${path}|${strategy}`;

  useEffect(() => {
    let live = true;
    load(path, strategy, false).then((answer) => { if (live) setResult({ key: `${path}|${strategy}`, answer }); });
    return () => { live = false; };
  }, [path, strategy]);

  async function testAgain() {
    setTesting(true);
    const answer = await load(path, strategy, true);
    setResult({ key, answer });
    setTesting(false);
  }

  const answer = result?.key === key ? result.answer : null;
  const busy = testing || !answer;
  const d = answer?.ok ? answer.data : null;
  return (
    <div>
      <h4 className="font-semibold text-sm">Speed test (Google PageSpeed)</h4>
      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        <select value={path} onChange={(e) => setPath(e.target.value)} disabled={testing}
          className="border border-line-strong bg-input rounded-lg px-2 py-1">
          {PAGES.map((p) => <option key={p} value={p}>{p === '/' ? 'Home page' : p}</option>)}
        </select>
        <select value={strategy} onChange={(e) => setStrategy(e.target.value as 'mobile' | 'desktop')} disabled={testing}
          className="border border-line-strong bg-input rounded-lg px-2 py-1">
          <option value="mobile">Phone</option>
          <option value="desktop">Computer</option>
        </select>
        <button type="button" onClick={testAgain} disabled={busy}
          className="px-3 py-1 rounded-lg border border-line hover:bg-muted-soft disabled:opacity-60">
          {testing ? 'Testing, about 20 seconds…' : 'Test again'}
        </button>
      </div>

      {answer && !answer.ok && (
        <div className="mt-3 rounded-xl border border-line bg-warn-soft p-3 text-sm">
          <p className="font-semibold">
            {answer.problem.kind === 'api_off'
              ? 'The PageSpeed Insights API is not turned on in Google Cloud project RuleDesk (ruledesk-517115).'
              : answer.problem.kind === 'not_setup'
                ? 'The Worker has no Google service account key.'
                : 'The speed test did not finish. Try again in a minute.'}
          </p>
          <p className="mt-1 text-xs text-muted break-all">{answer.problem.detail}</p>
        </div>
      )}

      {d && (
        <div className="mt-3 text-sm">
          <p>
            Score{' '}
            <span className={`text-2xl font-extrabold ${tone(d.score)}`}>{d.score ?? '-'}</span>
            <span className="text-muted"> / 100, {d.strategy === 'mobile' ? 'phone' : 'computer'}, tested{' '}
              {new Date(d.testedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
          </p>
          <ul className="mt-2 divide-y divide-line">
            {d.metrics.map((m) => (
              <li key={m.key} className="py-1.5 flex gap-3">
                <span className="flex-1">{m.label}</span>
                <span className={`tabular-nums font-semibold ${tone(m.score)}`}>{m.display}</span>
              </li>
            ))}
          </ul>
          {d.field.some((f) => f.p75 !== null) && (
            <>
              <h4 className="font-semibold mt-3">Chrome users, last 28 days (75th percentile)</h4>
              <ul className="mt-1 divide-y divide-line">
                {d.field.filter((f) => f.p75 !== null).map((f) => (
                  <li key={f.label} className="py-1.5 flex gap-3">
                    <span className="flex-1">{f.label}</span>
                    <span className="tabular-nums font-semibold">{f.p75}</span>
                    <span className="text-xs text-muted w-28 text-right">{(f.category ?? '').toLowerCase().replace('_', ' ')}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {!answer && !testing && <p className="mt-3 text-sm text-muted">Loading the last result…</p>}
    </div>
  );
}

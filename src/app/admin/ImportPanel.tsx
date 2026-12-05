'use client';

import Papa from 'papaparse';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Target = 'questions' | 'topics' | 'rules';
type RowResult = { row: number; ok: boolean; message: string };

const COLUMNS: Record<Target, string[]> = {
  questions: ['paper_id', 'q_no', 'question', 'option_a', 'option_b', 'option_c',
    'option_d', 'correct', 'explanation', 'topic_code', 'rule_code',
    'similar_example', 'similar_answer', 'difficulty', 'language', 'is_free'],
  topics: ['topic_code', 'topic_name', 'group', 'description'],
  rules: ['rule_code', 'rule_name', 'citation', 'plain_statement', 'source_url',
    'verified_by', 'verified_on'],
};

const bool = (v: unknown) =>
  typeof v === 'string' && ['true', 'yes', '1', 'y'].includes(v.trim().toLowerCase());

const clean = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s === '' ? null : s;
};

export default function ImportPanel() {
  const [target, setTarget] = useState<Target>('questions');
  const [text, setText] = useState('');
  const [results, setResults] = useState<RowResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  function parse(): Record<string, string>[] {
    const out = Papa.parse<Record<string, string>>(text.trim(), {
      header: true,
      skipEmptyLines: 'greedy',
      delimiter: text.includes('\t') ? '\t' : ',',
    });
    return out.data;
  }

  async function run(dryRun: boolean) {
    setBusy(true);
    setResults(null);
    setSummary(null);

    const rows = parse();
    if (rows.length === 0) {
      setSummary('Nothing to import. Paste the rows including the header line.');
      setBusy(false);
      return;
    }

    const supabase = createClient();
    const out: RowResult[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const n = i + 2; // +1 for header, +1 for 1-based

      try {
        if (target === 'topics') {
          const code = clean(r.topic_code);
          if (!code) throw new Error('topic_code is required');
          if (!dryRun) {
            const { error } = await supabase.from('topics').upsert({
              code,
              name: clean(r.topic_name) ?? code,
              topic_group: clean(r.group),
              description: clean(r.description),
            });
            if (error) throw error;
          }
          out.push({ row: n, ok: true, message: code });
        } else if (target === 'rules') {
          const code = clean(r.rule_code);
          if (!code) throw new Error('rule_code is required');
          if (!clean(r.citation)) throw new Error('citation is required');
          if (!dryRun) {
            const { error } = await supabase.from('rules').upsert({
              code,
              name: clean(r.rule_name) ?? code,
              citation: clean(r.citation)!,
              plain_statement: clean(r.plain_statement),
              source_url: clean(r.source_url),
              verified_by: clean(r.verified_by),
              verified_on: clean(r.verified_on),
            });
            if (error) throw error;
          }
          out.push({
            row: n, ok: true,
            message: clean(r.verified_on) ? code : `${code} (unverified, stays hidden)`,
          });
        } else {
          const paperCode = clean(r.paper_id);
          if (!paperCode) throw new Error('paper_id is required');
          const qNo = Number(r.q_no);
          if (!Number.isInteger(qNo) || qNo < 1) throw new Error('q_no must be a whole number');
          const correct = clean(r.correct)?.toUpperCase();
          if (!correct || !['A', 'B', 'C', 'D'].includes(correct)) {
            throw new Error('correct must be A, B, C or D');
          }
          if (!clean(r.question)) throw new Error('question is required');
          if (!clean(r.option_a) || !clean(r.option_b)) {
            throw new Error('option_a and option_b are required');
          }

          if (!dryRun) {
            const { error } = await supabase.rpc('upsert_question', {
              p_paper_code: paperCode,
              p_q_no: qNo,
              p_question: clean(r.question),
              p_option_a: clean(r.option_a),
              p_option_b: clean(r.option_b),
              p_option_c: clean(r.option_c),
              p_option_d: clean(r.option_d),
              p_correct: correct,
              p_explanation: clean(r.explanation),
              p_topic_code: clean(r.topic_code),
              p_rule_code: clean(r.rule_code),
              p_similar_example: clean(r.similar_example),
              p_similar_answer: clean(r.similar_answer),
              p_difficulty: clean(r.difficulty),
              p_language: clean(r.language),
              p_is_free: bool(r.is_free),
            });
            if (error) throw error;
          }
          out.push({ row: n, ok: true, message: `${paperCode} Q${qNo}` });
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message
          : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message)
          : String(e);
        out.push({ row: n, ok: false, message: msg });
      }
    }

    const good = out.filter((o) => o.ok).length;
    const bad = out.length - good;
    setResults(out);
    setSummary(
      dryRun
        ? `Checked ${out.length} rows: ${good} would import, ${bad} have problems. Nothing was saved.`
        : `Imported ${good} of ${out.length} rows.` +
          (bad ? ` ${bad} ${bad === 1 ? 'row' : 'rows'} failed and ${bad === 1 ? 'was' : 'were'} skipped.` : ''),
    );
    setBusy(false);
  }

  return (
    <section className="bg-surface border border-line rounded-2xl p-6">
      <h2 className="text-lg font-bold">Import content</h2>
      <p className="text-muted text-sm mt-1">
        Paste rows from the import template, including the header line. Tabs or
        commas both work, so copying straight out of the spreadsheet is fine.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {(['topics', 'rules', 'questions'] as Target[]).map((t) => (
          <button
            key={t}
            onClick={() => { setTarget(t); setResults(null); setSummary(null); }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold border ${
              target === t ? 'bg-brand text-white border-brand' : 'border-line'
            }`}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <p className="mt-3 text-xs text-muted">
        Expected columns: <code>{COLUMNS[target].join(', ')}</code>
      </p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        spellCheck={false}
        placeholder={COLUMNS[target].join('\t')}
        className="mt-3 w-full rounded-xl border border-line px-3 py-2 font-mono text-xs bg-bg"
      />

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={() => run(true)}
          disabled={busy || !text.trim()}
          className="rounded-xl border border-line px-5 py-2.5 font-semibold disabled:opacity-50"
        >
          {busy ? 'Working…' : 'Check without saving'}
        </button>
        <button
          onClick={() => run(false)}
          disabled={busy || !text.trim()}
          className="rounded-xl bg-brand text-white px-5 py-2.5 font-semibold disabled:opacity-50"
        >
          Import rows
        </button>
      </div>

      {summary && (
        <p className="mt-4 text-sm font-semibold">{summary}</p>
      )}

      {results && results.some((r) => !r.ok) && (
        <div className="mt-3 border border-bad/30 bg-bad/5 rounded-xl p-4">
          <h3 className="font-semibold text-bad text-sm">Rows with problems</h3>
          <ul className="mt-2 text-sm space-y-1">
            {results.filter((r) => !r.ok).map((r) => (
              <li key={r.row}>
                <strong>Row {r.row}:</strong> {r.message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

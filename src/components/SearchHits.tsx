import Link from 'next/link';
import { chapterLabel } from '@/lib/chapters';
import type { QuestionHit, WrittenHit } from '@/lib/questionSearch';
import { optionText, questionText } from '@/lib/questionText';
import { searchPattern } from '@/lib/searchWords';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** Text with the words searched for marked in yellow. */
function Marked({ text, re }: { text: string; re: RegExp | null }) {
  if (!re) return text;
  const out: React.ReactNode[] = [];
  let from = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > from) out.push(text.slice(from, m.index));
    out.push(<mark key={m.index}>{m[0]}</mark>);
    from = m.index + m[0].length;
  }
  out.push(text.slice(from));
  return <>{out}</>;
}

const from = (h: QuestionHit) => (h.chapter
  ? `${chapterLabel(h.post)[0] ? `Chapter ${chapterLabel(h.post)[0]}, ` : ''}${chapterLabel(h.post)[1]}`
  : `${h.org ?? h.paper_code}, ${h.post}, ${h.year}`);

/** One question with its options, and its explanation and rule behind a press. */
function Question({ h, q, loose, discuss }: { h: QuestionHit; q: string; loose: boolean; discuss: boolean }) {
  const re = searchPattern(q, loose);
  const options = LETTERS.map((l, i) => [l, optionText(l, h.options?.[i] ?? '')] as const).filter(([, t]) => t.trim());
  const shown = h.in_question || options.some(([, t]) => re && t.search(re) >= 0);
  const notes = (h.notes ?? '').split('\n').map((n) => n.replace(/^[*•]\s*/, '').trim()).filter(Boolean);
  return (
    <article className="card fs-hit st-q">
      <p className="st-meta">{[h.topic_name, h.chapter ? 'Chapter practice' : ''].filter(Boolean).join(', ')}</p>
      <h3><Marked text={questionText(h.question)} re={re} /></h3>
      {options.length > 0 ? options.map(([l, t]) => (
        <div key={l} className={`st-opt ${l === h.correct ? 'ok' : ''}`}>
          <b>{l}</b><span><Marked text={t} re={re} /></span>
          {l === h.correct && <em>Right answer</em>}
        </div>
      )) : h.correct_text && <p className="mt-2 text-sm">Answer: <strong className="text-ok">{h.correct_text}</strong></p>}
      {(h.explanation || h.rule || notes.length > 0 || h.similar || h.locked) && (
        <details className="fs-why" open={!shown}>
          <summary>Explanation and rule position</summary>
          {h.explanation && <p className="st-exp"><Marked text={h.explanation} re={re} /></p>}
          {h.locked ? (
            <p className="mt-3 text-sm text-muted">
              Rule position is part of RuleDesk Pass. <Link href="/pass" className="text-brand font-semibold">See plans</Link>
            </p>
          ) : (h.rule || notes.length > 0 || h.similar) && (
            <div className="rulebox mt-3 space-y-1.5">
              {h.rule && <p><span className="font-semibold">Rule position:</span> <Marked text={h.rule} re={re} /></p>}
              {notes.length > 0 && (
                <ul className="list-disc pl-5 text-ink-2 space-y-0.5">{notes.map((n, i) => <li key={i}><Marked text={n} re={re} /></li>)}</ul>
              )}
              {h.similar && <p><span className="font-semibold">Similar example:</span> <Marked text={h.similar} re={re} /></p>}
            </div>
          )}
        </details>
      )}
      <p className="st-src">
        <Link href={`/paper/${h.paper_slug}`} prefetch={false}>{from(h)}{h.chapter ? '' : `, Q ${h.q_no}`}</Link>
        {discuss && <Link href={`/discuss?q=${h.question_id}`} prefetch={false}>Discuss</Link>}
      </p>
    </article>
  );
}

export function QuestionHits({ hits, q, loose, discuss }: { hits: QuestionHit[]; q: string; loose: boolean; discuss: boolean }) {
  return <div className="fs-list">{hits.map((h) => <Question key={h.question_id} h={h} q={q} loose={loose} discuss={discuss} />)}</div>;
}

/** Questions answered in writing. The model answers need an account, so only the question shows here. */
export function WrittenHits({ hits, q, loose }: { hits: WrittenHit[]; q: string; loose: boolean }) {
  const re = searchPattern(q, loose);
  return (
    <div className="fs-list">
      {hits.map((h) => (
        <article key={h.question_id} className="card fs-hit st-q">
          <p className="st-meta">
            {[h.topic_name, h.marks ? `${h.marks} marks` : '', h.in_answer ? 'found in the model answer' : ''].filter(Boolean).join(', ')}
          </p>
          <h3><Marked text={questionText(h.question)} re={re} /></h3>
          <p className="st-src">
            <Link href={`/paper/${h.paper_slug}/answers#q-${h.question_id}`} prefetch={false}>Read the model answer</Link>
            <Link href={`/paper/${h.paper_slug}`} prefetch={false}>
              {[h.org ?? h.paper_code, h.post, h.year].join(', ')}{h.q_label ? `, ${h.q_label}` : ''}
            </Link>
          </p>
        </article>
      ))}
    </div>
  );
}

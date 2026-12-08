'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

/**
 * Saves a question the student has answered to their saved list, with an
 * optional note. `compact` shows only the save toggle (used in test results).
 */
export default function SaveQuestionButton({
  questionId, initialSaved = false, initialNote = null, compact = false,
}: {
  questionId: string; initialSaved?: boolean; initialNote?: string | null; compact?: boolean;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [note, setNote] = useState(initialNote ?? '');
  const [draft, setDraft] = useState(initialNote ?? '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call(saveIt: boolean, newNote: string | null) {
    setBusy(true);
    setError(null);
    const { error: e } = await createClient().rpc('save_question', {
      p_question: questionId, p_saved: saveIt, p_note: newNote,
    });
    setBusy(false);
    if (e) { setError('Could not save. Try again.'); return false; }
    return true;
  }

  async function toggle() {
    if (await call(!saved, null)) {
      setSaved(!saved);
      if (saved) { setNote(''); setDraft(''); setEditing(false); }
    }
  }

  async function saveNote() {
    if (await call(true, draft)) {
      setSaved(true);
      setNote(draft.trim());
      setEditing(false);
    }
  }

  const star = (
    <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );

  if (compact) {
    return (
      <button type="button" onClick={toggle} disabled={busy}
        aria-pressed={saved}
        className={`inline-flex items-center gap-1 text-xs font-semibold ${saved ? 'text-brand' : 'text-muted hover:text-brand'}`}>
        {star}{saved ? 'Saved' : 'Save'}
        {error && <span className="text-bad font-normal"> {error}</span>}
      </button>
    );
  }

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={toggle} disabled={busy} aria-pressed={saved}
          className={`btn btn-sm ${saved ? 'btn-outline' : 'btn-ghost'}`}>
          {star}{saved ? 'Saved' : 'Save question'}
        </button>
        {!editing && (
          <button type="button" onClick={() => { setDraft(note); setEditing(true); }}
            className="btn btn-ghost btn-sm">
            {note ? 'Edit note' : 'Add a note'}
          </button>
        )}
        {error && <span className="text-bad">{error}</span>}
      </div>
      {note && !editing && (
        <p className="mt-2 rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-ink-2 whitespace-pre-wrap">
          <span className="font-semibold text-warn">My note: </span>{note}
        </p>
      )}
      {editing && (
        <div className="mt-2">
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} rows={3}
            placeholder="A memory aid, the rule in your own words, or where you went wrong"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-brand" />
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={saveNote} disabled={busy} className="btn btn-primary btn-sm">
              {busy ? 'Saving…' : 'Save note'}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="btn btn-ghost btn-sm">Cancel</button>
          </div>
          <p className="mt-1 text-xs text-muted">Saving a note also saves the question.</p>
        </div>
      )}
    </div>
  );
}

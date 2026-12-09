'use client';

import { useActionState } from 'react';
import { createThread, type FormState } from '../actions';

const field = 'mt-1 w-full rounded-lg border border-line bg-input px-3 py-2.5 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft';

export default function NewThreadForm({
  topics, initialTopic, questionId,
}: { topics: { code: string; title: string }[]; initialTopic: string; questionId: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createThread, { error: null });

  return (
    <form action={action} className="mt-6 card p-5 sm:p-6 space-y-4">
      {questionId && <input type="hidden" name="question" value={questionId} />}
      <label className="block">
        <span className="text-sm font-semibold">Title</span>
        <input name="title" required minLength={8} maxLength={150} className={field}
          placeholder={questionId ? 'What do you want to ask about this question?' : 'For example: How is FR 56(j) different from voluntary retirement?'} />
      </label>
      <label className="block">
        <span className="text-sm font-semibold">Topic</span>
        <select name="topic" defaultValue={initialTopic} className={field}>
          {questionId && <option value="">Same as the question</option>}
          {topics.map((t) => <option key={t.code} value={t.code}>{t.title}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-semibold">Your post</span>
        <textarea name="body" required minLength={10} maxLength={5000} rows={8} className={field}
          placeholder="Explain your doubt or share what you know. Mention the rule or source if you can." />
      </label>
      <p className="text-xs text-muted">
        Plain text only. Your first name and the first letter of your last name are shown with
        the post. Be respectful, and don’t share phone numbers, answer keys you aren’t allowed
        to share, or anything that isn’t about preparation.
      </p>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      <button className="btn btn-primary" disabled={pending}>{pending ? 'Posting…' : 'Post discussion'}</button>
    </form>
  );
}

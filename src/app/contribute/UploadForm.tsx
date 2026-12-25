'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const MAX_BYTES = 15 * 1024 * 1024;
const TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Uploads straight from the browser to the private `paper-uploads` bucket, into
 * the user's own folder, then files the submission row. Storage policies and a
 * database trigger check both steps, so nothing here is trusted on its own.
 */
export default function UploadForm({ userId }: { userId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    const file = form.get('file');
    const organisation = String(form.get('organisation') ?? '').trim();
    const post = String(form.get('post') ?? '').trim();
    const year = Number(form.get('year'));
    const note = String(form.get('note') ?? '').trim();

    if (!(file instanceof File) || file.size === 0) return setError('Please choose a file.');
    const ext = TYPES[file.type];
    if (!ext) return setError('Please upload a PDF, JPG, PNG or WebP file.');
    if (file.size > MAX_BYTES) return setError('That file is over 15 MB. Please upload a smaller one.');
    if (organisation.length < 2 || post.length < 2) return setError('Please fill in the organisation and the post.');
    const thisYear = new Date().getFullYear();
    if (!Number.isInteger(year) || year < 1980 || year > thisYear) return setError('Please enter the year of the exam.');

    setBusy(true);
    const supabase = createClient();
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from('paper-uploads')
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) {
      setBusy(false);
      return setError('The file did not upload. Please check your connection and try again.');
    }

    const { error: rowErr } = await supabase.from('paper_submissions').insert({
      organisation: organisation.slice(0, 200),
      post: post.slice(0, 200),
      exam_year: year,
      note: note ? note.slice(0, 1000) : null,
      file_path: path,
      file_name: file.name.slice(0, 300),
      file_size: file.size,
      mime_type: file.type,
    });
    setBusy(false);
    if (rowErr) {
      // The trigger's own messages (daily and pending limits) are written for people.
      const m = rowErr.message || '';
      return setError(/limit|waiting for review/i.test(m) ? m : 'Sorry, that did not save. Please try again.');
    }

    formRef.current?.reset();
    setDone(true);
    router.refresh();
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="mt-6 card p-6 space-y-4"
    >
      {done && (
        <p className="rounded-lg bg-ok-soft text-ok px-4 py-3 text-sm font-semibold">
          Thank you! Your paper is waiting for review. You can upload another one below.
        </p>
      )}
      <label className="block">
        <span className="text-sm font-semibold">Organisation</span>
        <input
          name="organisation" required minLength={2} maxLength={200}
          placeholder="e.g. Salar Jung Museum, KVS, ESIC, NIEPID"
          className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <label className="block">
          <span className="text-sm font-semibold">Post</span>
          <input
            name="post" required minLength={2} maxLength={200}
            placeholder="e.g. Stenographer Grade II"
            className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Exam year</span>
          <input
            name="year" type="number" required min={1980} max={new Date().getFullYear()}
            placeholder={String(new Date().getFullYear())}
            className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-semibold">Question paper file</span>
        <input
          name="file" type="file" required
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:text-brand file:font-semibold"
        />
      </label>
      <label className="block">
        <span className="text-sm font-semibold">Anything we should know? (optional)</span>
        <textarea
          name="note" maxLength={1000} rows={3}
          placeholder="Advertisement number, paper or tier, whether an answer key is included…"
          className="mt-1 w-full rounded-lg border border-line px-3 py-2.5 bg-surface focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-soft"
        />
      </label>
      {error && <p className="text-sm text-bad">{error}</p>}
      <button
        disabled={busy}
        className="btn btn-primary"
      >
        {busy ? 'Uploading…' : 'Upload paper'}
      </button>
      <p className="text-xs text-muted">
        Only upload papers you are free to share. Files stay private until we review them.
      </p>
    </form>
  );
}

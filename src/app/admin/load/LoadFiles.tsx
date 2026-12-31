'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const MAX_CHARS = 400_000;
const MAX_ROWS = 200;

type Part = { line: number; data: unknown }[];

function toParts(text: string): Part[] {
  const parts: Part[] = [];
  let cur: Part = [];
  let size = 0;
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    if (cur.length >= MAX_ROWS || (cur.length > 0 && size + raw.length > MAX_CHARS)) {
      parts.push(cur);
      cur = [];
      size = 0;
    }
    cur.push({ line: i + 1, data: JSON.parse(raw) });
    size += raw.length;
  });
  if (cur.length) parts.push(cur);
  return parts;
}

export default function LoadFiles() {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function send(file: File) {
    setBusy(true);
    const say = (m: string) => setLog((l) => [...l, m]);
    try {
      const text = await file.text();
      const first = JSON.parse(text.slice(0, text.indexOf('\n'))) as { batch?: string };
      if (!first.batch) throw new Error('the first line has no batch name');
      const batch = first.batch;
      const parts = toParts(text);
      const total = parts.reduce((n, p) => n + p.length, 0);
      const supabase = createClient();
      let saved = 0;
      let next = 0;
      const worker = async () => {
        while (next < parts.length) {
          const part = parts[next++];
          let lastError = '';
          for (let attempt = 0; attempt < 4; attempt++) {
            const { data, error } = await supabase.rpc('load27_put', { p_batch: batch, p_rows: part });
            if (!error) { saved += Number(data); lastError = ''; break; }
            lastError = error.message;
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
          }
          if (lastError) throw new Error(lastError);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      say(`DONE ${batch}: ${saved} of ${total} rows saved`);
    } catch (e) {
      say(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  }

  return (
    <div className="mt-6">
      <label className="inline-block cursor-pointer rounded-xl bg-brand px-5 py-2.5 font-semibold text-white">
        {busy ? 'Working…' : 'Choose file'}
        <input
          type="file"
          accept=".txt"
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void send(f);
          }}
        />
      </label>
      <ul className="mt-4 space-y-1 text-sm">
        {log.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
    </div>
  );
}

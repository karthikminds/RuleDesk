'use client';

import { useState, useTransition } from 'react';
import { setPaperAccess, setPaperStatus } from './actions';
import type { AccessLevel, PaperStatus } from '@/lib/types';

export default function PaperRow({
  id, code, title, questionCount, status, access,
}: {
  id: string; code: string; title: string; questionCount: number;
  status: PaperStatus; access: AccessLevel;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [s, setS] = useState(status);
  const [a, setA] = useState(access);

  return (
    <tr className="border-t border-line">
      <td className="py-2 pr-3 font-mono text-xs">{code}</td>
      <td className="py-2 pr-3">{title}</td>
      <td className="py-2 pr-3 text-center">{questionCount}</td>
      <td className="py-2 pr-3">
        <select
          value={a}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value as AccessLevel;
            setA(next);
            start(async () => {
              const r = await setPaperAccess(id, next);
              if (!r.ok) { setError(r.message); setA(access); }
            });
          }}
          className="rounded-lg border border-line px-2 py-1 bg-surface text-sm"
        >
          <option value="free_sample">Free sample</option>
          <option value="free_quota">Counts to quota</option>
          <option value="premium">Pass only</option>
        </select>
      </td>
      <td className="py-2 pr-3">
        <select
          value={s}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value as PaperStatus;
            setS(next);
            start(async () => {
              const r = await setPaperStatus(id, next);
              if (!r.ok) { setError(r.message); setS(status); }
            });
          }}
          className="rounded-lg border border-line px-2 py-1 bg-surface text-sm"
        >
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="hidden">Hidden</option>
        </select>
        {error && <span className="block text-xs text-bad">{error}</span>}
      </td>
    </tr>
  );
}

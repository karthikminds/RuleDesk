'use client';

import { useState } from 'react';
import QuestionList, { type ListQuestion } from '@/components/QuestionList';
import SeeAll from './SeeAll';

type Tab = { key: string; label: string; count: number; what: string; empty: string; rows: ListQuestion[] };

/** The newest few questions of each list. A press opens the answer under the row. */
export default function MistakesList({ tabs, discuss }: { tabs: Tab[]; discuss: boolean }) {
  const [key, setKey] = useState(tabs[0].key);
  const tab = tabs.find((t) => t.key === key) ?? tabs[0];
  return (
    <>
      <div className="st-chips mb-2.5" role="tablist" aria-label="Which questions">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={t.key === tab.key} onClick={() => setKey(t.key)}
            className={`chip cursor-pointer ${t.key === tab.key ? 'on' : ''}`}>
            {t.label}<span className="tabular-nums opacity-80">{t.count}</span>
          </button>
        ))}
      </div>
      {tab.rows.length === 0 ? <p className="card st-none">{tab.empty}</p> : (
        <QuestionList key={tab.key} inline questions={tab.rows} discuss={discuss}
          foot={tab.count > tab.rows.length
            ? <SeeAll href={tab.key === 'wrong' ? '/mistakes' : `/mistakes?view=${tab.key}`}>See all {tab.count} {tab.what}</SeeAll>
            : undefined} />
      )}
    </>
  );
}

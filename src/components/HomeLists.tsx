'use client';

import Link from 'next/link';
import { useState } from 'react';
import Icon from './Icon';

/**
 * The two short lists on top of the home page: vacancies closing soon and new
 * question papers. Side by side on computers; on phones one box with two tabs.
 * Both lists are always in the page, so search engines and people without
 * JavaScript get their links too.
 */
export default function HomeLists({ vacancies, papers, vacancyTotal, paperTotal }: {
  vacancies: React.ReactNode; papers: React.ReactNode;
  vacancyTotal: React.ReactNode; paperTotal: React.ReactNode;
}) {
  const [tab, setTab] = useState<'v' | 'p'>('v');
  const box = (key: 'v' | 'p', icon: 'briefcase' | 'doc', title: string, href: string, total: React.ReactNode, what: string, rows: React.ReactNode) => (
    <section className="hl-box" data-off={tab === key ? undefined : ''} aria-labelledby={`hl-${key}`}>
      <div className="hl-head">
        <h2 id={`hl-${key}`}><Icon name={icon} size={18} className="text-brand" />{title}</h2>
        <Link href={href}>See all {total}</Link>
      </div>
      <div>{rows}</div>
      <div className="hl-all"><Link href={href} className="btn btn-outline w-full">See all {total} {what}</Link></div>
    </section>
  );
  return (
    <div className="hl mx-auto max-w-7xl px-3.5 sm:px-6">
      <div className="hl-tabs" role="group" aria-label="Choose a list">
        <button type="button" aria-pressed={tab === 'v'} onClick={() => setTab('v')}><Icon name="briefcase" size={18} />Vacancies</button>
        <button type="button" aria-pressed={tab === 'p'} onClick={() => setTab('p')}><Icon name="doc" size={18} />Question papers</button>
      </div>
      {box('v', 'briefcase', 'Vacancies closing soon', '/vacancies', vacancyTotal, 'vacancies', vacancies)}
      {box('p', 'doc', 'New question papers', '/papers', paperTotal, 'papers', papers)}
    </div>
  );
}

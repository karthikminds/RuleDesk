import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Exam models for Custom tests. These are RuleDesk practice patterns, worked
 * out from the topic mix of the papers already on the site, not official
 * exam patterns. Each section is a topic set (topic_sets.code) and a count.
 */
export type ExamModel = {
  code: string; title: string; forPosts: string; basis: string;
  minutes: number; sections: { set: string; count: number }[];
};

export const EXAM_MODELS: ExamModel[] = [
  {
    code: 'general', title: 'General recruitment (four sections)',
    forPosts: 'LDC, ASO, CGL Tier 1, Store Keeper, Constable and similar',
    basis: 'Papers for these posts on RuleDesk split evenly across GK, reasoning, maths and English.',
    minutes: 60,
    sections: [{ set: 'TW-08', count: 25 }, { set: 'TW-07', count: 25 }, { set: 'TW-06', count: 25 }, { set: 'TW-09', count: 25 }],
  },
  {
    code: 'steno', title: 'Stenographer and Personal Assistant',
    forPosts: 'Stenographer, Junior Personal Assistant',
    basis: 'Steno papers on RuleDesk are half English, a quarter reasoning and a quarter GK.',
    minutes: 60,
    sections: [{ set: 'TW-09', count: 50 }, { set: 'TW-07', count: 25 }, { set: 'TW-08', count: 25 }],
  },
  {
    code: 'junior-assistant', title: 'Junior Assistant (institutes and universities)',
    forPosts: 'Junior Assistant, Junior Office Assistant',
    basis: 'Built from the topic mix of 12 Junior Assistant papers on RuleDesk.',
    minutes: 90,
    sections: [
      { set: 'TW-08', count: 20 }, { set: 'TW-07', count: 20 }, { set: 'TW-09', count: 10 }, { set: 'TW-06', count: 10 },
      { set: 'TW-10', count: 10 }, { set: 'TW-11', count: 10 }, { set: 'TW-04', count: 10 }, { set: 'TW-02', count: 10 },
    ],
  },
  {
    code: 'junior-superintendent', title: 'Junior Superintendent and Superintendent',
    forPosts: 'Junior Superintendent, Superintendent',
    basis: 'Built from the topic mix of 12 Junior Superintendent papers on RuleDesk.',
    minutes: 90,
    sections: [
      { set: 'TW-02', count: 30 }, { set: 'TW-09', count: 20 }, { set: 'TW-01', count: 10 }, { set: 'TW-06', count: 10 },
      { set: 'TW-04', count: 10 }, { set: 'TW-10', count: 10 }, { set: 'TW-07', count: 5 }, { set: 'TW-11', count: 5 },
    ],
  },
  {
    code: 'senior-assistant', title: 'Senior Assistant and Office Assistant (rules heavy)',
    forPosts: 'Senior Assistant, Office Assistant, Superintendent (promotional)',
    basis: 'Built from the topic mix of Senior Assistant and promotional papers on RuleDesk.',
    minutes: 90,
    sections: [
      { set: 'TW-02', count: 25 }, { set: 'TW-03', count: 15 }, { set: 'TW-01', count: 15 }, { set: 'TW-09', count: 15 },
      { set: 'TW-10', count: 10 }, { set: 'TW-07', count: 10 }, { set: 'TW-06', count: 10 },
    ],
  },
  {
    code: 'assistant-registrar', title: 'Assistant Registrar and Section Officer',
    forPosts: 'Assistant Registrar, Section Officer',
    basis: 'Built from the topic mix of 10 Assistant Registrar papers on RuleDesk.',
    minutes: 120,
    sections: [
      { set: 'TW-02', count: 15 }, { set: 'TW-04', count: 15 }, { set: 'TW-01', count: 15 }, { set: 'TW-09', count: 15 },
      { set: 'TW-07', count: 10 }, { set: 'TW-10', count: 10 }, { set: 'TW-06', count: 10 }, { set: 'TW-08', count: 10 },
    ],
  },
  {
    code: 'computer-it', title: 'Computer and IT posts',
    forPosts: 'Scientific Assistant (CS/IT), Management Trainee (Systems), Technician (CSE)',
    basis: 'IT papers on RuleDesk are half computer science, with the rest across the general sections.',
    minutes: 90,
    sections: [{ set: 'TW-10', count: 50 }, { set: 'TW-06', count: 13 }, { set: 'TW-07', count: 12 }, { set: 'TW-08', count: 13 }, { set: 'TW-09', count: 12 }],
  },
];

export const MAX_PER_TOPIC = 100;
export const MAX_TOTAL = 200;
export const MIN_TOTAL = 5;

/** True when the Custom test tab is live, or when an admin is looking (preview). */
export async function customTestsVisible(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc('custom_tests_visible');
  if (error) return false;
  return Boolean(data);
}

/** True only when the tab is switched on for everyone. */
export async function customTestsLive(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.rpc('custom_tests_live');
  if (error) return false;
  return Boolean(data);
}

/** "TW-08:25,TW-07:25" <-> { 'TW-08': 25, 'TW-07': 25 } for the start link. */
export function encodeCounts(counts: Record<string, number>): string {
  return Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => `${k}:${n}`).join(',');
}

export function decodeCounts(raw: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of (raw ?? '').split(',').slice(0, 30)) {
    const m = /^(TW-\d{2}):(\d{1,3})$/.exec(part.trim());
    if (m) out[m[1]] = Math.min(MAX_PER_TOPIC, Number(m[2]));
  }
  return out;
}

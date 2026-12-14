/**
 * Mock tests: the same exam models as the website's Mock tests page
 * (src/lib/customTests.ts on the site). These are RuleDesk practice patterns,
 * worked out from the topic mix of the papers on the site, not official exam
 * patterns. Each section is a topic set (topic_sets.code) and a count.
 * Keep this list the same as the website's.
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

export const modelTotal = (m: ExamModel) => m.sections.reduce((t, x) => t + x.count, 0);
export const modelCounts = (m: ExamModel) => Object.fromEntries(m.sections.map((x) => [x.set, x.count]));

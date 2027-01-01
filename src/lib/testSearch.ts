import { chapterLabel } from './chapters';
import type { ConceptsData } from './conceptsData';
import { EXAM_MODELS } from './customTests';
import { searchAny, searchText } from './searchWords';

/** A test found by its name: a topic test, a chapter or a mock test. */
export type TestItem = { key: string; href: string; kind: string; title: string; sub: string };
type Entry = TestItem & { text: string };

const qs = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'question' : 'questions'}`;

/** Topic tests, chapters and mock tests whose name, subject or posts have the words typed. */
export function findTests(data: ConceptsData, q: string, show: { topics: boolean; mocks: boolean }): TestItem[] {
  const counts = new Map(data.counts);
  const all: Entry[] = [];
  if (show.topics) {
    for (const s of data.sets) {
      const n = counts.get(s.code) ?? 0;
      if (n > 0) all.push({ key: s.code, href: `/topic-tests/${s.slug}`, kind: 'Topic test', title: s.title, sub: `${qs(n)} in the bank`, text: searchText(s.title, s.description ?? '') });
    }
  }
  for (const c of data.chapters) {
    const [no, name] = chapterLabel(c.title);
    all.push({
      key: c.code, href: `/paper/${c.slug}`, kind: no ? `Chapter ${no}` : 'Chapter', title: name, sub: qs(c.question_count ?? 0),
      text: searchText(c.title, c.topic_name ?? ''),
    });
  }
  if (show.mocks) {
    for (const m of EXAM_MODELS) {
      all.push({ key: m.code, href: `/custom-test?model=${m.code}`, kind: 'Mock test', title: m.title, sub: `For ${m.forPosts}`, text: searchText(m.title, m.forPosts) });
    }
  }
  return searchAny(all, (e) => e.text, q);
}

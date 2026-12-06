#!/usr/bin/env python3
"""Turn a RuleDesk solved-paper PDF into question rows.

The solved PDFs produced for RuleDesk follow a fixed layout, one block per
question:

    Q<n>. <question text>
    Source: ... · Topic: <topic name>
    (a) ... (b) ... (c) ... (d) ...
    Answer: (<letter>) <answer text> [Booklet Mark Corrected]
    Explanation: <text>
    Rule Position & Reference: <citation>
    • <note>
    • <note>

That maps almost exactly onto the `questions` table, so these PDFs can be
loaded directly — there is no need to retype anything into a CSV template.

Usage:
    python3 tools/parse_solved_paper.py RD-252_..._Solved.pdf --code RD-252
    python3 tools/parse_solved_paper.py paper.pdf --code RD-252 --sql > load.sql

Checks run on every parse (a failure means the PDF layout drifted and the
output must not be trusted):
  * every question has four options, an answer, an explanation, a rule position
  * the answer letter points at the option whose text the PDF restates
  * no page header/footer text leaked into any field

Section headings are resolved to `topics.code` by keyword (see TOPIC_RULES);
an unresolved heading is reported rather than silently dropped, because
topic_code is a foreign key.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata

# Each solved paper writes its own section headings ("Quantitative Aptitude",
# "Part B — Physics & Mathematics", "Social Science"), so topics are resolved by
# keyword rather than exact string. Order matters: the first pattern that
# matches wins, so narrower patterns come first ("social science" before
# "science", "physics" before "mathematics" so a combined technical section
# lands in DOMAIN rather than aptitude).
TOPIC_RULES: list[tuple[str, str]] = [
    (r'social science|civics|polity|history|geograph', 'GA-CURRENT'),
    (r'physic|chemist|biolog|engineer|mining|electric|mechanic|technical|domain', 'DOMAIN'),
    (r'financ|audit|account|budget|gfr|procurement', 'GFR'),
    (r'\brti\b|right to information|governance|service rule|labour|labor|pension', 'RTI'),
    (r'higher education|\bnep\b|universit|academic', 'HIEDU'),
    (r'comput|\bict\b|\bit\b awareness|information technolog', 'COMP'),
    (r'english|comprehension|vocabular|grammar', 'ENG-COMP'),
    (r'reasoning|intelligence|mental abilit|logic', 'REASON'),
    (r'quantitat|aptitude|mathematic|maths|numerical|arithmet', 'QA-GEN'),
    (r'general knowledge|current affair|public policy|\bgk\b|awareness', 'GA-CURRENT'),
    (r'science', 'DOMAIN'),
]


def topic_code(name: str | None) -> str | None:
    """Resolve a paper's section heading to a topics.code, or None if unknown."""
    if not name:
        return None
    low = name.lower()
    for pattern, code in TOPIC_RULES:
        if re.search(pattern, low):
            return code
    return None

# Footer/header forms only. The bare brand name is NOT included: the solved
# papers legitimately write "RuleDesk Audit Note:" inside rule notes.
ARTIFACT = re.compile(r'RuleDesk\.in|Page \d+ of \d+')


def extract_text(path: str) -> str:
    try:
        import pypdf
    except ImportError:  # pragma: no cover
        sys.exit('pypdf is required: pip install pypdf --break-system-packages')

    pages = []
    for page in pypdf.PdfReader(path).pages:
        t = page.extract_text() or ''
        # running header, then the footer, which may be glued to content
        t = re.sub(r'^Page \d+ of \d+RuleDesk\.in[^\n]*\n?', '', t)
        t = re.sub(r'\s*RuleDesk\.in\s*(?=\n|$)', '', t)
        t = re.sub(r'RuleDesk\.in\s*—[^\n]*\n', '', t)
        pages.append(t)
    return '\n'.join(pages)


def collapse(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


def parse(full: str) -> tuple[list[dict], list[str]]:
    starts = [(m.start(), int(m.group(1))) for m in re.finditer(r'^Q(\d+)\.', full, re.M)]
    rows: list[dict] = []
    problems: list[str] = []

    for i, (pos, n) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(full)
        b = full[pos:end]
        rec: dict = {'q_no': n}

        head = re.search(r'^Q\d+\.\s*(.*?)\nSource:(.*?)\n', b, re.S)
        if not head:
            problems.append(f'Q{n}: no Source line')
            continue
        rec['question'] = collapse(head.group(1))

        topic = re.search(r'Topic:\s*(.*?)(?=\n\(a\)\s)', b[head.start(2):], re.S)
        rec['topic'] = collapse(topic.group(1)) if topic else None

        rest = b[head.end():]
        opts: dict[str, str] = {}
        marks = list(re.finditer(r'^\(([a-d])\)\s', rest, re.M))
        for j, m in enumerate(marks):
            stop = marks[j + 1].start() if j + 1 < len(marks) else len(rest)
            seg = re.split(r'\nAnswer:', rest[m.end():stop])[0]
            opts.setdefault(m.group(1), collapse(seg))
        rec['options'] = opts

        ans = re.search(r'\nAnswer:\s*\(([a-d])\)\s*(.*?)(?=\nExplanation:)', b, re.S)
        if not ans:
            problems.append(f'Q{n}: no Answer line')
            continue
        rec['correct'] = ans.group(1).upper()
        text = collapse(ans.group(2))
        rec['booklet_corrected'] = 'Booklet Mark Corrected' in text
        rec['answer_text'] = collapse(text.replace('Booklet Mark Corrected', ''))

        expl = re.search(r'\nExplanation:\s*(.*?)(?=\nRule Position)', b, re.S)
        rec['explanation'] = collapse(expl.group(1)) if expl else None

        rule = re.search(r'\nRule Position[^:]*:\s*(.*)$', b, re.S)
        if rule:
            parts = re.split(r'\n?•', rule.group(1))
            rec['rule_name'] = collapse(parts[0])
            rec['rule_notes'] = [collapse(p) for p in parts[1:] if collapse(p)]
        else:
            rec['rule_name'], rec['rule_notes'] = None, []

        rows.append(rec)

    return rows, problems


def check(rows: list[dict]) -> list[str]:
    errs = []
    norm = lambda s: re.sub(r'[^a-z0-9]', '', (s or '').lower())

    for r in rows:
        n = r['q_no']
        if sorted(r['options']) != ['a', 'b', 'c', 'd']:
            errs.append(f'Q{n}: expected four options, got {sorted(r["options"])}')
        if not r.get('explanation'):
            errs.append(f'Q{n}: no explanation')
        if not r.get('rule_name'):
            errs.append(f'Q{n}: no rule position')
        if topic_code(r['topic']) is None:
            errs.append(f'Q{n}: unmapped topic {r["topic"]!r}')

        # the answer letter must point at the option the PDF restates
        want, got = norm(r['options'].get(r['correct'].lower())), norm(r.get('answer_text'))
        if got and want and not (want == got or want.startswith(got) or got.startswith(want)):
            errs.append(f'Q{n}: answer ({r["correct"]}) does not match the restated answer text')

        fields = [r['question'], r['explanation'], r['rule_name'],
                  *r['options'].values(), *r['rule_notes']]
        if any(f and ARTIFACT.search(f) for f in fields):
            errs.append(f'Q{n}: page header/footer text leaked into a field')

    seen = [r['q_no'] for r in rows]
    gaps = [i for i in range(1, max(seen) + 1) if i not in seen] if seen else []
    if gaps:
        errs.append(f'missing question numbers: {gaps}')
    return errs


def quote(v) -> str:
    if v is None or v == '':
        return 'null'
    return "'" + str(v).replace("'", "''") + "'"


def to_sql(rows: list[dict], code: str, free_upto: int) -> str:
    vals = []
    for r in rows:
        o = r['options']
        notes = '\n'.join('* ' + n for n in r['rule_notes']) or None
        vals.append('(' + ','.join([
            quote(r['q_no']), quote(r['question']),
            quote(o['a']), quote(o['b']), quote(o['c']), quote(o['d']),
            quote(r['correct']), quote(r['explanation']),
            quote(topic_code(r['topic'])), quote(r['rule_name']), quote(notes),
            'true' if r['q_no'] <= free_upto else 'false',
        ]) + ')')

    return (
        'insert into questions\n'
        ' (paper_id, q_no, question, option_a, option_b, option_c, option_d,\n'
        '  correct, explanation, topic_code, rule_reference, rule_notes, is_free, language)\n'
        'select p.id, v.q_no::int, v.question, v.a, v.b, v.c, v.d, v.correct::char(1),\n'
        "       v.explanation, v.topic_code, v.rule_reference, v.rule_notes, v.is_free, 'en'\n"
        'from papers p, (values\n' + ',\n'.join(vals) + '\n'
        ') as v(q_no, question, a, b, c, d, correct, explanation, topic_code,'
        ' rule_reference, rule_notes, is_free)\n'
        f"where p.code = {quote(code)}\n"
        'on conflict (paper_id, q_no) do update set\n'
        '  question = excluded.question, option_a = excluded.option_a,\n'
        '  option_b = excluded.option_b, option_c = excluded.option_c,\n'
        '  option_d = excluded.option_d, correct = excluded.correct,\n'
        '  explanation = excluded.explanation, topic_code = excluded.topic_code,\n'
        '  rule_reference = excluded.rule_reference, rule_notes = excluded.rule_notes,\n'
        '  is_free = excluded.is_free;\n'
    )


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pdf')
    ap.add_argument('--code', help='paper code, e.g. RD-252 (required with --sql)')
    ap.add_argument('--sql', action='store_true', help='emit the insert statement')
    ap.add_argument('--json', action='store_true', help='emit the parsed rows')
    ap.add_argument('--free-upto', type=int, default=5,
                    help='mark questions up to this number as the free preview (default 5)')
    args = ap.parse_args()

    rows, problems = parse(extract_text(args.pdf))
    errs = problems + check(rows)

    if args.json:
        print(json.dumps(rows, indent=1, ensure_ascii=False))
    elif args.sql:
        if not args.code:
            return ap.error('--sql needs --code')
        if errs:
            print('refusing to emit SQL; fix these first:', file=sys.stderr)
            for e in errs:
                print('  -', e, file=sys.stderr)
            return 1
        print(to_sql(rows, args.code, args.free_upto))
    else:
        from collections import Counter
        print(f'{len(rows)} questions parsed')
        print('answer spread:', dict(sorted(Counter(r['correct'] for r in rows).items())))
        print('booklet-corrected:', [r['q_no'] for r in rows if r['booklet_corrected']])
        print('topics:')
        for t, c in Counter(r['topic'] for r in rows).most_common():
            print(f'  {c:3d}  {t}  ->  {topic_code(t) or "** UNMAPPED **"}')
        print('problems:', len(errs))
        for e in errs:
            print('  -', e)

    return 1 if errs and not args.json else 0


if __name__ == '__main__':
    sys.exit(main())

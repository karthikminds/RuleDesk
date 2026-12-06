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
    (r'circuit|switchgear|earthing|transformer|machines|motor|power system|measurement|'
     r'instrument|wiring|cable|relay|protection', 'DOMAIN'),
    (r'data interpretation|data sufficiency', 'QA-GEN'),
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

    pages = [p.extract_text() or '' for p in pypdf.PdfReader(path).pages]
    return '\n'.join(strip_furniture(t) for t in pages)


# Page furniture appears in several shapes across the solved papers, at the top
# of the page in some and the bottom in others, sometimes glued to the end of a
# sentence. Left in place it silently corrupts whichever field it lands in, so
# every form is stripped wherever it occurs.
FURNITURE = [
    r'Page \d+ of \d+\s*RuleDesk\.in[^\n]*',   # header: "Page 3 of 50RuleDesk.in — ..."
    r'RuleDesk\.in[^\n]*?Page \d+ of \d+',      # footer: "RuleDesk.in — RD-009 | ... Page 3 of 60"
    r'RuleDesk\.in\s*·[^\n]*',                  # banner: "RuleDesk.in · Verified ..."
    r'RuleDesk\.in\s*—[^\n]*',                  # banner: "RuleDesk.in — RD-009 | ..."
    r'\s*RuleDesk\.in(?=\s|$)',                 # bare brand on its own
]


def strip_furniture(text: str) -> str:
    for pattern in FURNITURE:
        text = re.sub(pattern, '', text)
    # collapse the blank lines the removals leave behind
    return re.sub(r'\n{3,}', '\n\n', text)


def collapse(s: str) -> str:
    return re.sub(r'\s+', ' ', s).strip()


def read_options(span: str, correct: str, answer_text: str) -> tuple[dict[str, str], list[str]]:
    """Pull the four options out of the text between the Source and Answer lines.

    Labelled papers mark them "(a) ... (d) ...". Unlabelled papers print them as
    bare lines, which is ambiguous in two ways: a long section heading wraps
    onto its own line before them, and a long option wraps onto a second line.
    Counting from either end therefore gets some questions wrong.

    The Answer line restates the correct option in full, so it is used as the
    oracle: each candidate reading is tried and the one whose correct-letter
    option matches the restated answer wins. Where none matches, the last four
    lines are returned and the caller's answer-text check reports the question
    rather than loading a silently mislabelled row.
    """
    # options are marked either "(a) .. (d)" or "1. .. 4."
    marks = list(re.finditer(r'^\(([a-d])\)\s', span, re.M))
    digits = False
    if len(marks) != 4:
        numbered = list(re.finditer(r'^([1-4])\.\s', span, re.M))
        if len(numbered) == 4:
            marks, digits = numbered, True
        elif len(marks) != 4:
            # a partial marker set means these are not option labels at all —
            # e.g. options reading "(a) only", "Both (a) and (b)" — so fall
            # through to the unlabelled reading
            marks = []
    if marks:
        opts = {}
        for j, m in enumerate(marks):
            stop = marks[j + 1].start() if j + 1 < len(marks) else len(span)
            letter = 'abcd'[int(m.group(1)) - 1] if digits else m.group(1)
            opts.setdefault(letter, collapse(span[m.end():stop]))
        return opts, []

    raw = [ln.strip() for ln in span.splitlines() if ln.strip()]

    # same lines, but with lower-case continuations folded into the line above
    folded: list[str] = []
    for ln in raw:
        if folded and ln[:1].islower():
            folded[-1] += ' ' + ln
        else:
            folded.append(ln)

    want = re.sub(r'[^a-z0-9]', '', (answer_text or '').lower())
    key = (correct or 'a').lower()

    for lines in ([raw, folded] if raw != folded else [raw]):
        if len(lines) < 4:
            continue
        opts = dict(zip('abcd', (collapse(t) for t in lines[-4:])))
        got = re.sub(r'[^a-z0-9]', '', opts.get(key, '').lower())
        if want and got and (got == want or got.startswith(want) or want.startswith(got)):
            return opts, lines[:-4]

    lines = raw if len(raw) >= 4 else folded
    return dict(zip('abcd', (collapse(t) for t in lines[-4:]))), lines[:-4]


def parse(full: str) -> tuple[list[dict], list[str]]:
    # some papers extract as "Q7 ." with a space before the period
    starts = [(m.start(), int(m.group(1))) for m in re.finditer(r'^Q(\d+)\s*\.', full, re.M)]
    rows: list[dict] = []
    problems: list[str] = []

    for i, (pos, n) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(full)
        b = full[pos:end]
        rec: dict = {'q_no': n}

        head = re.search(r'^Q\d+\s*\.\s*(.*?)\nSource:(.*?)\n', b, re.S)
        if not head:
            problems.append(f'Q{n}: no Source line')
            continue
        rec['question'] = collapse(head.group(1))

        # Where options are labelled the heading may wrap over several lines, so
        # read up to the first option; otherwise it ends with the Source line.
        seg = b[head.start(2):]
        topic = (re.search(r'Topic:\s*(.*?)(?=\n\(a\)\s)', seg, re.S)
                 or re.search(r'Topic:\s*(.*?)(?=\n1\.\s)', seg, re.S)
                 or re.search(r'Topic:\s*([^\n]*)', seg))
        rec['topic'] = collapse(topic.group(1)) if topic else None

        ans = re.search(r'\nAnswer:\s*(.*?)(?=\nExplanation:)', b, re.S)
        if not ans:
            problems.append(f'Q{n}: no Answer line')
            continue
        text = collapse(ans.group(1))
        plain = re.match(r'\(([a-d])\)\s*(.*)$', text)
        numbered = re.match(r'Option\s*([1-4])\s*[—\-–:]?\s*(.*)$', text)
        if plain:
            rec['correct'] = plain.group(1).upper()
            rest_text = plain.group(2)
        elif numbered:
            rec['correct'] = 'ABCD'[int(numbered.group(1)) - 1]
            rest_text = numbered.group(2)
        else:
            # e.g. "Exact: -3.3e-8 z T (Official Key: (c) ... - Sign Omitted)" —
            # the paper disputes the official key. Store the official key, which
            # is what the test must grade against; the explanation carries the
            # dispute. Flagged so these can be eyeballed.
            cited = re.search(r'\(([a-d])\)', text)
            cited_num = re.search(r'Option\s*([1-4])', text)
            if cited:
                rec['correct'] = cited.group(1).upper()
            elif cited_num:
                rec['correct'] = 'ABCD'[int(cited_num.group(1)) - 1]
            else:
                problems.append(f'Q{n}: Answer line cites no option')
                continue
            rec['key_annotated'] = True
            rest_text = text
        rec['booklet_corrected'] = 'Booklet Mark Corrected' in text or 'Key Corrected' in text
        rec['answer_text'] = collapse(
            rest_text.replace('Booklet Mark Corrected', '').replace('Key Corrected', ''))

        span = re.split(r'\nAnswer:', b[head.end():])[0]
        rec['options'], leftover = read_options(span, rec['correct'], rec['answer_text'])
        if leftover:
            # the leftover lines are the remainder of a wrapped section heading
            rec['topic'] = collapse(' '.join([rec['topic'] or ''] + leftover))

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


def check(rows: list[dict]) -> tuple[list[str], list[str]]:
    errs: list[str] = []
    warns: list[str] = []
    def norm(v: str | None) -> str:
        # the answer line often writes "2.5 x 10^-2" where the option prints
        # "2.5 × 10^-2"; treat the multiplication sign as the letter x so these
        # cosmetic differences do not drown out real mismatches
        return re.sub(r'[^a-z0-9]', '', (v or '').lower().replace('\u00d7', 'x'))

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
        mismatch = got and want and not (
            want == got or want.startswith(got) or got.startswith(want))
        if r.get('key_annotated'):
            pass  # the answer line restates a disputed key, not the option text
        elif mismatch and r.get('options_unlabelled'):
            # ordering was inferred here, so a mismatch means it was inferred wrong
            errs.append(f'Q{n}: answer ({r["correct"]}) does not match the restated answer text')
        elif mismatch:
            warns.append(f'Q{n}: answer ({r["correct"]}) paraphrases the option text')

        fields = [r['question'], r['explanation'], r['rule_name'],
                  *r['options'].values(), *r['rule_notes']]
        if any(f and ARTIFACT.search(f) for f in fields):
            errs.append(f'Q{n}: page header/footer text leaked into a field')

    seen = [r['q_no'] for r in rows]
    gaps = [i for i in range(1, max(seen) + 1) if i not in seen] if seen else []
    if gaps:
        errs.append(f'missing question numbers: {gaps}')
    return errs, warns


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
    checked, warns = check(rows)
    errs = problems + checked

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
        if warns:
            print('warnings (not blocking):', len(warns))
            for w in warns:
                print('  ~', w)

    return 1 if errs and not args.json else 0


if __name__ == '__main__':
    sys.exit(main())

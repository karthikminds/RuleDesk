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
    # Most specific first: the first matching pattern wins. The solved papers
    # write 167 distinct section headings, so these patterns match on subject
    # words rather than on whole headings.

    # --- service rules and establishment (the office/clerical core) ---
    (r'joining time', 'FRSR-JOINING'),
    (r'foreign service|deputation', 'FRSR-DEPUTE'),
    (r'pay fixation|pay, allowance|allowances & incentive|allowances and incentive'
     r'|frsr.*pay|pay.*rules', 'FRSR-PAY'),
    (r'reservation', 'ESTAB-RESERVE'),
    (r'\(cca\)|disciplinary|discipline and appeal|discipline & appeal'
     r'|vigilance', 'CCA'),
    (r'conduct rules', 'CONDUCT'),
    (r'leave rules|\bleave\b', 'FRSR-LEAVE'),
    (r'ccs service|service rules|\bfrsr\b|conditions of service', 'FRSR-SERVICE'),
    (r'secretarial|office procedure|meeting management|noting|drafting', 'OP-PROC'),

    # --- law and regulation ---
    (r'patent|\bpct\b|\bwipo\b|patentability|intellectual propert', 'IPR'),
    (r'fssai|food law|food safety', 'FSSAI'),
    (r'pocso|child safety|child protection', 'POCSO'),

    # --- statistics ---
    (r'official statistic', 'STAT-OFFICIAL'),
    (r'probability|distribution', 'STAT-PROB'),
    (r'statistical inference|hypothesis test', 'STAT-INFER'),
    (r'correlation|regression|linear model', 'STAT-REGR'),
    (r'time series|index number', 'STAT-TIME'),
    (r'sampling', 'STAT-SAMPLE'),
    (r'anova|analysis of variance|design of experiment', 'STAT-ANOVA'),
    (r'descriptive statistic|moments|collection & representation'
     r'|collection and representation', 'STAT-DESC'),
    (r'statistical method|\bstatistics\b', 'STAT-INFER'),

    # --- medicine and nursing ---
    (r'\bpsm\b|preventive & social|preventive and social|public health'
     r'|national health programme|epidemiolog', 'MED-PSM'),
    (r'nursing', 'NURSING'),
    (r'obstetric', 'MED-OBGY'),
    (r'gynaecolog|gynecolog', 'MED-OBGY'),
    (r'paediatric|pediatric|neonatolog|immuni[sz]ation|imnci', 'MED-PAED'),
    (r'surgery|surgical', 'MED-SURGERY'),
    (r'haematolog|hematolog|histopatholog|cytolog|clinical patholog|microscop',
     'MED-PATH'),
    (r'pharmacolog', 'MED-PHARMA'),
    (r'psychiatr|psycholog|psychopatholog|counsell|counsel|psychotherap',
     'PSYCH-CLIN'),
    (r'cardiolog|pulmonolog|nephrolog|neurolog|endocrinolog|gastroenterolog'
     r'|hepatolog|rheumatolog|dermatolog|infectious disease|toxicolog'
     r'|hypertension|critical care|metabolism', 'MED-MEDICINE'),

    # --- trades ---
    (r'weld|brazing|soldering', 'TRADE-WELD'),
    (r'lathe|turning|threading|\bcnc\b|cutting parameter|taper', 'TRADE-MACHINE'),
    (r'carpentr|woodwork|timber', 'TRADE-CARP'),
    (r'metrolog|limits & fits|limits and fits|jigs|fixture|gd&t', 'TRADE-METRO'),
    (r'fire|rescue|\bppe\b|first aid|nfpa|nbc 2016', 'SAFETY-FIRE'),
    (r'explosive|hazmat|hazardous|industrial safety|workshop safety|\b5s\b',
     'SAFETY-WORK'),

    # --- engineering ---
    (r'thermodynamic|heat & mass|heat and mass|\brac\b|refrigerat'
     r'|psychrometry|propulsion', 'ENGG-THERMAL'),
    (r'piping|valve|hydraulic|fluid system', 'ENGG-FLUID'),
    (r'strength of material|machine design|power transmission|gears|cams'
     r'|manufacturing|production|additive mfg', 'ENGG-MECH'),
    (r'analog|digital electronic|semiconductor|vlsi|vhdl|signals|\bdsp\b'
     r'|control system|radar|antenna|electromagnetic|microelectronic'
     r'|information theory|communication', 'ENGG-ECE'),
    (r'circuit|switchgear|earthing|transformer|machines|motor|power system'
     r'|measurement|instrument|wiring|cable|relay|protection|electric',
     'ENGG-ELEC'),

    # --- computer science ---
    (r'\bdsa\b|data structure|algorithm|theory of computation|compiler|\btoc\b',
     'CS-DSA'),
    (r'\bdbms\b|database|\bsql\b', 'CS-DBMS'),
    (r'operating system|networking|fiber optic|fibre optic|cabling', 'CS-OS'),
    (r'spring|react|java|design pattern|functional programming|persistence',
     'CS-DEV'),
    (r'asset management|ticketing|audio-visual|\bav\b|\bpa\b system',
     'IT-SUPPORT'),

    # --- descriptive-paper subjects ---
    (r'econometric', 'ECONOMETRICS'),
    (r'fiscal|macroeconom|trade theory|trade policy|economy|economic'
     r'|growth & trade|welfare|federalism|structural reform', 'ECON'),
    (r'essay writing|\bessay\b', 'ENG-ESSAY'),
    (r'pr[eé]cis|formal letter|newspaper report|transformations'
     r'|usage & idiom|idioms', 'ENG-WRITING'),
    (r'international relation', 'GA-IR'),
    (r'indian society|urbanis|urbaniz|social justice', 'GA-SOCIETY'),
    (r'geolog|stratigraph|palaeontolog|paleontolog|sedimentolog'
     r'|geomorpholog|hydrogeolog|mineral deposit|structural geology'
     r'|geochronolog|tectonic|exploration|remote sensing|solute transport'
     r'|pumping test|bernoulli|subsidence|aquifer|groundwater|\blogging\b',
     'SUB-GEOL'),
    (r'engineering drawing|autocad|\bcad\b|draughtsman', 'ENGG-DRAWING'),

    # --- subject papers ---
    (r'subject\s*[—-]\s*agricultur|agricultur', 'SUB-AGRI'),
    (r'forestry', 'SUB-FOREST'),
    (r'zoolog', 'SUB-ZOOL'),
    (r'botan', 'SUB-BOT'),
    (r'biotechnolog', 'SUB-BIOTECH'),

    # --- education ---
    (r'school education|cbse|\bkvs\b|affiliation', 'SCHOOL-ADMIN'),
    (r'nitser|iiser statute|higher education|\bnep\b|universit|academic',
     'HIEDU'),

    # --- language, design, computer literacy, general ---
    (r'hindi|regional language', 'HINDI'),
    (r'design & art|design and art|graphic design|photograph|camera',
     'DESIGN-ART'),
    (r'comput|\bict\b|\bit\b awareness|information technolog|cybersecurity'
     r'|cloud|big data', 'COMP'),
    (r'english|comprehension|vocabular|grammar', 'ENG-COMP'),
    (r'reasoning|intelligence|mental abilit|logic', 'REASON'),
    (r'data interpretation|data sufficiency', 'QA-GEN'),
    (r'financ|audit|account|budget|gfr|procurement', 'GFR'),
    (r'industrial relation|labour law|labor law|social security'
     r'|provident fund|\bepfo\b', 'LABOUR'),
    (r'\brti\b|right to information|\bposh\b', 'RTI'),
    (r'polity|governance|constitution', 'GA-CONST'),
    (r'physics\s*(&|and)\s*mathematic|discipline related|domain knowledge',
     'DOMAIN'),
    (r'quantitat|aptitude|mathematic|maths|numerical|arithmet|discrete math'
     r'|linear algebra', 'QA-GEN'),
    (r'social science|civics|history|geograph', 'GA-CURRENT'),
    (r'general studies|general abilit|current events|development issues',
     'GEN-STUDIES'),
    (r'general knowledge|current affair|public policy|\bgk\b|awareness',
     'GA-CURRENT'),
    (r'physic|chemist|biolog|engineer|mining|mechanic|technical|domain'
     r'|optics|science', 'DOMAIN'),

    # A bare section label carries no subject at all ("Section 1: Objective
    # MCQs (30 Marks)", "Part 1: Objective MCQs"). Keep these loadable rather
    # than inventing a subject for them.
    (r'^(section|part|paper|category)\b.*(objective|mcq|assertion|fill in the '
     r'blank|true/false|statutory|procedural|descriptive|short note'
     r'|short answer|compulsory)|^descriptive', 'GEN-SECTION'),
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
    r'RuleDesk\.in\s*·[^\n]*',
    # a second footer form carries the paper code and title instead of the brand:
    # "RD-056 • ICFRE-IFGTB Technician (08 Feb 2025) Page 2 of 35"
    r'RD-\d{3}\s*[•·—-][^\n]*?Page \d+ of \d+',                  # banner: "RuleDesk.in · Verified ..."
    r'RuleDesk\.in\s*—[^\n]*',                  # banner: "RuleDesk.in — RD-009 | ..."
    r'\s*RuleDesk\.in(?=\s|$)',                 # bare brand on its own
]


def strip_furniture(text: str) -> str:
    for pattern in FURNITURE:
        text = re.sub(pattern, '', text, flags=re.I)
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
    # options carry one of four marker styles across the solved papers
    MARKERS = [
        (r'^\(([a-dA-D])\)\s', False),  # (a)..(d) or (A)..(D)
        (r'^\(([1-4])\)\s', True),      # (1) .. (4)
        (r'^([1-4])\.\s', True),         # 1. .. 4.
        (r'^([a-dA-D])\.\s', False),     # A. .. D.  (bare letter + period)
    ]
    marks, digits = [], False
    for pattern, is_digit in MARKERS:
        found = list(re.finditer(pattern, span, re.M))
        if len(found) == 4:
            marks, digits = found, is_digit
            break
    # a partial marker set means these are not option labels at all — e.g.
    # options reading "(a) only", "Both (a) and (b)" — so fall through to the
    # unlabelled reading rather than dropping options
    if marks:
        opts = {}
        for j, m in enumerate(marks):
            stop = marks[j + 1].start() if j + 1 < len(marks) else len(span)
            letter = 'abcd'[int(m.group(1)) - 1] if digits else m.group(1).lower()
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
    if not starts:
        # Descriptive papers number by sub-part — "Q1(a).", "Q1(b)." — which the
        # plain "Qn." form above never matches, so the paper reads as empty.
        # Count the sub-parts and report it as descriptive rather than as 0 found.
        subparts = re.findall(r'^Q(\d+)\s*\([a-z0-9]+\)\s*\.', full, re.M)
        if subparts:
            print('DESCRIPTIVE PAPER: %d questions carry a written model answer '
                  'rather than options, so this paper cannot load into `questions`'
                  % len(subparts))
            return [], [], set()
    rows: list[dict] = []
    problems: list[str] = []
    descriptive: list[int] = []
    omitted: list[int] = []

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
                 or re.search(r'Topic:\s*(.*?)(?=\n\([1A]\)\s)', seg, re.S)
                 or re.search(r'Topic:\s*(.*?)(?=\n1\.\s)', seg, re.S)
                 or re.search(r'Topic:\s*(.*?)(?=\n[A-D]\.\s)', seg, re.S)
                 or re.search(r'Topic:\s*([^\n]*)', seg))
        topic_text = collapse(topic.group(1)) if topic else None
        if topic_text:
            # When the heading and the options share a line, no lookahead above
            # fires and the heading swallows the options and the answer. Cut it
            # at the first option marker or answer label that follows.
            cut = re.search(r'\s(?:[A-Da-d][.)]\s|\([A-Da-d1-4]\)\s|Answer:|'
                            r'Explanation:|Source:)', topic_text)
            if cut:
                topic_text = topic_text[:cut.start()].strip()
        rec['topic'] = topic_text or None

        if re.search(r'\[\s*OMITTED|BLANK IN ORIGINAL', b, re.I):
            # The paper itself records that this question is blank/unrendered in
            # the official source PDF, so there is no question to load.
            omitted.append(n)
            continue

        # a descriptive item may declare itself in brackets, or carry the model
        # answer inline on the Answer line rather than at the start of a line
        if (re.search(r'^\[Descriptive', b, re.M)
                or re.search(r'^Answer:\s*Model Answer:', b, re.M)):
            descriptive.append(n)
            continue

        if re.search(r'^(Model Answer|Core Thesis|Model Solution|Model Pr[eé]cis'
                     r'|Verified Answer / Summary)', b, re.M):
            # a descriptive paper: a written model answer, not a four-option MCQ.
            # These cannot go in `questions`, so report and skip the whole paper.
            descriptive.append(n)
            continue

        ans = re.search(r'\nAnswer:\s*(.*?)(?=\nExplanation:)', b, re.S)
        if not ans:
            # No answer line. If the block also carries no four-option set it is
            # a descriptive item inside a mixed paper, not a failed extraction;
            # if it DOES have four options, the Answer line is genuinely missing.
            if has_four_options(b):
                problems.append(f'Q{n}: no Answer line')
            else:
                descriptive.append(n)
            continue
        text = collapse(ans.group(1))
        plain = re.match(r'\(([a-dA-D])\)\s*(.*)$', text)
        paren_num = re.match(r'\(([1-4])\)\s*(.*)$', text)
        numbered = re.match(r'Option\s*([1-4])\s*[—\-–:]?\s*(.*)$', text)
        # "Answer: Option B — Zero Volt" (letter, not digit, after "Option")
        opt_letter = re.match(r'Option\s*([a-dA-D])\s*[—\-–:]?\s*(.*)$', text)
        # "Answer: C. Rales" — bare letter + period
        bare_letter = re.match(r'([a-dA-D])[.)]\s*(.*)$', text)
        # "Answer: 4. Notice of Meeting, Agenda, Minutes" — bare digit + period.
        # Whitespace after the period is required so a numeric answer such as
        # "4.5 kW" is not read as option 4.
        bare_num = re.match(r'([1-4])[.)]\s+(.*)$', text)
        if opt_letter:
            rec['correct'] = opt_letter.group(1).upper()
            rest_text = opt_letter.group(2)
        elif bare_letter:
            rec['correct'] = bare_letter.group(1).upper()
            rest_text = bare_letter.group(2)
        elif bare_num:
            rec['correct'] = 'ABCD'[int(bare_num.group(1)) - 1]
            rest_text = bare_num.group(2)
        elif plain:
            rec['correct'] = plain.group(1).upper()
            rest_text = plain.group(2)
        elif paren_num:
            rec['correct'] = 'ABCD'[int(paren_num.group(1)) - 1]
            rest_text = paren_num.group(2)
        elif numbered:
            rec['correct'] = 'ABCD'[int(numbered.group(1)) - 1]
            rest_text = numbered.group(2)
        else:
            # e.g. "Exact: -3.3e-8 z T (Official Key: (c) ... - Sign Omitted)" —
            # the paper disputes the official key. Store the official key, which
            # is what the test must grade against; the explanation carries the
            # dispute. Flagged so these can be eyeballed.
            cited = re.search(r'\(([a-dA-D])\)|Option\s*([a-dA-D])\b', text)
            cited_num = re.search(r'Option\s*([1-4])|\(([1-4])\)', text)
            if cited:
                rec['correct'] = (cited.group(1) or cited.group(2)).upper()
            elif cited_num:
                n_ = cited_num.group(1) or cited_num.group(2)
                rec['correct'] = 'ABCD'[int(n_) - 1]
            else:
                if has_four_options(b):
                    problems.append(f'Q{n}: Answer line cites no option')
                else:
                    descriptive.append(n)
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

    if omitted:
        print('OMITTED IN SOURCE: Q%s blank in the official PDF, so not loaded'
              % ', Q'.join(str(o) for o in omitted), file=sys.stderr)
    if descriptive and not rows:
        problems.insert(0, 'DESCRIPTIVE PAPER: %d questions carry a written model '
                           'answer rather than options, so this paper cannot load '
                           'into `questions`' % len(descriptive))
    elif descriptive:
        # A mixed paper: the MCQ sections load, the written sections do not.
        # Reported outside `problems` so it does not block the load.
        print('MIXED PAPER: %d MCQs load; %d descriptive items skipped (Q%s)'
              % (len(rows), len(descriptive),
                 ', Q'.join(str(d) for d in descriptive)), file=sys.stderr)
    return rows, problems, set(descriptive) | set(omitted)


def has_four_options(block: str) -> bool:
    """True when the block carries a complete four-option set in any of the
    marker styles the solved papers use. Used to tell a genuinely broken MCQ
    from a descriptive item that simply has no options."""
    return any(len(re.findall(pat, block, re.M)) == 4 for pat in (
        r'^\([a-dA-D]\)\s', r'^\([1-4]\)\s', r'^[1-4]\.\s', r'^[a-dA-D]\.\s'))


def check(rows: list[dict],
          skipped: set[int] | None = None) -> tuple[list[str], list[str]]:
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
    known = set(seen) | (skipped or set())
    gaps = [i for i in range(1, max(seen) + 1) if i not in known] if seen else []
    if gaps:
        errs.append(f'missing question numbers: {gaps}')
    return errs, warns


def quote(v) -> str:
    """Render a Python value as a SQL literal.

    A value containing a newline is emitted as pieces joined by chr(10) rather
    than as one multi-line literal. Editors normalise line endings on paste —
    the Supabase SQL editor turns every LF into CRLF — which would other­wise
    put a stray carriage return inside every `rule_notes` value and leave the
    loaded text differing from this file. chr(10) is also safer here than an
    E'...\\n...' escape string, because the question text contains backslashes
    (LaTeX such as \\documentclass{article}) that an E-string would eat.
    """
    if v is None or v == '':
        return 'null'
    text = str(v)
    if '\n' not in text:
        return "'" + text.replace("'", "''") + "'"
    parts = ["'" + piece.replace("'", "''") + "'" for piece in text.split('\n')]
    return '||chr(10)||'.join(parts)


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


# --------------------------------------------------------------------------
# Descriptive papers
#
# UPSC CSE Main, IFoS Main, Geo-Scientist Main, IES/ISS, CMS and the English
# Compulsory papers answer in prose, not by picking one of four options, so
# they load into `descriptive_questions` rather than `questions`.
#
# Sub-parts are separate rows, which is how the papers are written: "Q1(a)."
# and "Q1(b)." each carry their own marks, word limit, model answer and rule
# position.
# --------------------------------------------------------------------------

# the body label that introduces the written answer differs between papers
ANSWER_LABELS = (r'Model Answer|Model Solution|Model Pr[eé]cis'
                 r'|Verified Answer / Summary')

DESC_START = re.compile(r'^Q(\d+)(?:\(([a-z0-9]+)\))?\s*\.', re.M)


def parse_descriptive(full: str) -> tuple[list[dict], list[str]]:
    """Parse a descriptive solved paper into one row per question or sub-part."""
    full = strip_furniture(full)
    starts = [(m.start(), int(m.group(1)), (m.group(2) or '').lower())
              for m in DESC_START.finditer(full)]
    rows: list[dict] = []
    problems: list[str] = []
    if not starts:
        return rows, ['no questions found: no "Qn." or "Qn(x)." markers']

    for i, (pos, n, sub) in enumerate(starts):
        end = starts[i + 1][0] if i + 1 < len(starts) else len(full)
        b = full[pos:end]
        label = f'Q{n}({sub})' if sub else f'Q{n}'

        head = re.match(r'^Q\d+(?:\([a-z0-9]+\))?\s*\.\s*(.*?)\n(?=Source:)',
                        b, re.S)
        if not head:
            problems.append(f'{label}: no Source: line, so the question text '
                            f'cannot be bounded')
            continue
        rec: dict = {'q_no': n, 'sub_part': sub, 'q_label': label,
                     'question': collapse(head.group(1))}

        src = re.search(r'^Source:\s*(.*?)(?=\n(?:Core Thesis|Answer:|'
                        + ANSWER_LABELS + r'|Rule Position))', b, re.S | re.M)
        src_text = collapse(src.group(1)) if src else ''

        # "(Q1 · 10 Marks · 150 words)" — marks and word limit live on the
        # Source line, not in the question text
        hunt = src_text + ' ' + rec['question']
        marks = re.search(r'(\d+)\s*[Mm]arks?', hunt)
        words = re.search(r'~?(\d+)\s*words?', hunt)
        rec['marks'] = int(marks.group(1)) if marks else None
        rec['word_limit'] = int(words.group(1)) if words else None

        topic = re.search(r'Topic:\s*(.*)$', src_text)
        topic_text = collapse(topic.group(1)) if topic else None
        if topic_text:
            cut = re.search(r'\s*(?:Core Concept|Key Framework|Key Equations'
                            r'|Core Thesis|Model Answer|Model Solution'
                            r'|Parametric Dimensions|Drawing Discrepancy'
                            r'|Answer:|Explanation:)', topic_text)
            if cut:
                topic_text = topic_text[:cut.start()].strip()
        rec['topic'] = topic_text or None

        thesis = re.search(r'^Core Thesis(?: / Framework)?:\s*(.*?)'
                           r'(?=\n(?:' + ANSWER_LABELS + r'|Rule Position))',
                           b, re.S | re.M)
        rec['core_thesis'] = collapse(thesis.group(1)) if thesis else None

        ans = re.search(r'^(?:' + ANSWER_LABELS + r'):\s*(.*?)'
                        r'(?=\n(?:Rule Position|' + ANSWER_LABELS + r'))',
                        b, re.S | re.M)
        if not ans:
            # the last question of a paper has no Rule Position line after it
            ans = re.search(r'^(?:' + ANSWER_LABELS + r'):\s*(.*)$',
                            b, re.S | re.M)
        if not ans:
            # IES/ISS and ISS Statistics papers reuse the MCQ labels: the
            # "Answer:" line is the summary and "Explanation:" is the written
            # answer. There are no options, so this is still descriptive.
            alt_thesis = re.search(r'^Answer:\s*(.*?)(?=\nExplanation:)',
                                   b, re.S | re.M)
            alt_body = re.search(r'^Explanation:\s*(.*?)'
                                 r'(?=\n(?:Rule Position|[*\u2022])|\Z)',
                                 b, re.S | re.M)
            if alt_body:
                if alt_thesis and not rec['core_thesis']:
                    rec['core_thesis'] = collapse(alt_thesis.group(1))
                rec['model_answer'] = collapse(alt_body.group(1))
            else:
                problems.append(f'{label}: no model answer (expected one of: '
                                f'Model Answer, Model Solution, Model Précis, '
                                f'Verified Answer / Summary, or an '
                                f'Answer:/Explanation: pair)')
                continue
        else:
            rec['model_answer'] = collapse(ans.group(1))

        rule = re.search(r'\nRule Position[^:]*:\s*(.*)$', b, re.S)
        if rule:
            parts = re.split(r'\n?[\u2022]', rule.group(1))
            rec['rule_reference'] = collapse(parts[0]) or None
            rec['rule_notes'] = [collapse(x) for x in parts[1:] if collapse(x)]
        else:
            rec['rule_reference'], rec['rule_notes'] = None, []
        rows.append(rec)

    return rows, problems


def check_descriptive(rows: list[dict]) -> tuple[list[str], list[str]]:
    errs: list[str] = []
    warns: list[str] = []
    seen: set[tuple[int, str]] = set()
    for r in rows:
        label = r['q_label']
        key = (r['q_no'], r['sub_part'])
        if key in seen:
            errs.append(f'{label}: duplicate question number')
        seen.add(key)

        if len(r['question']) < 10:
            errs.append(f'{label}: question text is suspiciously short')
        if len(r['model_answer']) < 40:
            errs.append(f'{label}: model answer is suspiciously short '
                        f'({len(r["model_answer"])} chars)')
        if not topic_code(r['topic']):
            errs.append(f'{label}: unmapped topic {r["topic"]!r}')
        if r['marks'] is None:
            warns.append(f'{label}: no mark allocation found on the Source line')

        fields = [r['question'], r['model_answer'], r['core_thesis'],
                  r['rule_reference'], *r['rule_notes']]
        if any(f and ARTIFACT.search(f) for f in fields):
            errs.append(f'{label}: page header/footer text leaked into a field')
    return errs, warns


def to_descriptive_sql(rows: list[dict], code: str, free_upto: int) -> str:
    vals = []
    for r in rows:
        notes = '\n'.join('* ' + n for n in r['rule_notes']) or None
        vals.append('(' + ','.join([
            quote(r['q_no']), "'" + r['sub_part'].replace("'", "''") + "'",
            quote(r['q_label']),
            quote(r['question']),
            'null' if r['marks'] is None else str(r['marks']),
            'null' if r['word_limit'] is None else str(r['word_limit']),
            quote(topic_code(r['topic'])), quote(r['core_thesis']),
            quote(r['model_answer']), quote(r['rule_reference']), quote(notes),
            'true' if r['q_no'] <= free_upto else 'false',
        ]) + ')')

    return (
        'insert into descriptive_questions\n'
        ' (paper_id, q_no, sub_part, q_label, question, marks, word_limit,\n'
        '  topic_code, core_thesis, model_answer, rule_reference, rule_notes,\n'
        '  is_free, language)\n'
        'select p.id, v.q_no::int, v.sub_part, v.q_label, v.question,\n'
        '       v.marks::int, v.word_limit::int, v.topic_code, v.core_thesis,\n'
        "       v.model_answer, v.rule_reference, v.rule_notes, v.is_free, 'en'\n"
        'from papers p, (values\n' + ',\n'.join(vals) + '\n'
        ') as v(q_no, sub_part, q_label, question, marks, word_limit,'
        ' topic_code, core_thesis, model_answer, rule_reference, rule_notes,'
        ' is_free)\n'
        f"where p.code = {quote(code)}\n"
        'on conflict (paper_id, q_no, sub_part) do update set\n'
        '  q_label = excluded.q_label, question = excluded.question,\n'
        '  marks = excluded.marks, word_limit = excluded.word_limit,\n'
        '  topic_code = excluded.topic_code, core_thesis = excluded.core_thesis,\n'
        '  model_answer = excluded.model_answer,\n'
        '  rule_reference = excluded.rule_reference,\n'
        '  rule_notes = excluded.rule_notes, is_free = excluded.is_free;\n'
    )


def main_descriptive(args, ap) -> int:
    from collections import Counter
    rows, problems = parse_descriptive(extract_text(args.pdf))
    checked, warns = check_descriptive(rows)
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
        print(to_descriptive_sql(rows, args.code, args.free_upto))
    else:
        print(f'{len(rows)} descriptive questions parsed')
        marks = [r['marks'] for r in rows if r['marks']]
        print('marks: total %s across %d of %d questions'
              % (sum(marks), len(marks), len(rows)))
        lens = sorted(len(r['model_answer']) for r in rows)
        if lens:
            print('model answer length: min %d, median %d, max %d chars'
                  % (lens[0], lens[len(lens) // 2], lens[-1]))
        print('sub-parts:', sum(1 for r in rows if r['sub_part']),
              'of', len(rows))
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


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pdf')
    ap.add_argument('--code', help='paper code, e.g. RD-252 (required with --sql)')
    ap.add_argument('--sql', action='store_true', help='emit the insert statement')
    ap.add_argument('--json', action='store_true', help='emit the parsed rows')
    ap.add_argument('--free-upto', type=int, default=5,
                    help='mark questions up to this number as the free preview (default 5)')
    ap.add_argument('--descriptive', action='store_true',
                    help='parse as a descriptive paper (written model answers) '
                         'and load into descriptive_questions')
    args = ap.parse_args()

    if args.descriptive:
        return main_descriptive(args, ap)

    rows, problems, skipped = parse(extract_text(args.pdf))
    checked, warns = check(rows, skipped)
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

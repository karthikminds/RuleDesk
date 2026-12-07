# RuleDesk — load the solved papers

Eighteen SQL files, one per solved paper. Each file is a single `INSERT`
statement that loads that paper's questions, with explanations and rule
positions, into the `questions` table.

## How to run

Supabase dashboard → **SQL Editor** → paste one file's contents → Run.
Repeat for each file. Each takes a second or two.

Order does not matter.

## Safe to re-run

Every file ends with `on conflict (paper_id, q_no) do update set ...`, so
running the same file twice updates the existing rows instead of duplicating
them. If a run is interrupted, just run the file again.

`RD-017.sql` matters here: questions 1–50 of that paper are already loaded,
so running the file fills in 51–100 and leaves the first 50 as they are.

## What each file does

- Looks the paper up by its `code` (e.g. `RD-009`), so it attaches to the
  right paper without you pasting any IDs.
- Loads question text, four options, the correct answer, the explanation,
  the topic code, and the rule position with its supporting notes.
- Marks questions 1–5 of each paper as the free preview (`is_free`).
- Leaves the paper's `status` alone. Everything stays **draft** until you
  publish it in `/admin`, so nothing appears on the site until you say so.
- `question_count` updates itself by trigger.

## The papers

| File | Paper | Questions |
|---|---|---|
| RD-001.sql | ICAR-IARI Technician (T-1) 2023, 7 Jul Shift 1 | 100 |
| RD-002.sql | ICAR-IARI Technician (T-1) 2023, 7 Jul Shift 3 | 100 |
| RD-003.sql | ICAR-IARI Technician (T-1) 2023, 8 Jul Shift 1 | 100 |
| RD-004.sql | ICAR-IARI Technician (T-1) 2023, 10 Jul Shift 1 | 100 |
| RD-005.sql | AAI Junior Executive (ATC) 2025, 14 Jul Shift 1 | 120 |
| RD-006.sql | AAI Junior Executive (ATC) 2025, 14 Jul Shift 2 | 120 |
| RD-007.sql | AAI Junior Executive (ATC) 2023, 27 Dec Shift 1 | 120 |
| RD-008.sql | AAI Junior Executive (ATC) 2023, 27 Dec Shift 2 | 120 |
| RD-009.sql | AAI Junior Executive (ATC) 2023, 27 Dec Shift 3 | 120 |
| RD-010.sql | AAI Junior Executive (ATC) 2023, 21 Feb Shift 1 | 120 |
| RD-011.sql | AAI Junior Executive (ATC) 2023, 21 Feb Shift 2 | 120 |
| RD-012.sql | AAI Junior Executive (ATC) 2022, 27 Jul Shift 1 | 120 |
| RD-013.sql | AAI Junior Executive (ATC) 2022, 27 Jul Shift 2 | 120 |
| RD-014.sql | AAI Junior Executive (ATC) 2022, 27 Jul Shift 3 | 120 |
| RD-015.sql | AAI Junior Executive (Airport Operations) 2021 | 120 |
| RD-016.sql | WCL Mining Sirdar (T&S Grade C) 2026 | 100 |
| RD-017.sql | WCL Assistant Foreman Trainee (Electrical) 2026 | 100 (51–100 outstanding) |
| RD-019.sql | SECL Assistant Foreman (Electrical) 2026 | 100 |

2,020 questions in total. With RD-252 (already loaded) that is 2,120.

## Two questions worth a look

The parser flagged these as the answer line not quite matching the option
text. Both were checked and are fine, but they are the two places where the
paper itself is doing something unusual:

- **RD-010 Q107** — the answer restates option (c) as "~216 MeV" where the
  option prints "~200–216 MeV". Same option, looser wording.
- **RD-019 Q57** — a question SECL officially ignored, because the stem left
  out the direction of the frequency change. The official key is stored so
  the test grades consistently; the explanation carries the dispute.

## Regenerating any of this

    python3 tools/parse_solved_paper.py <solved.pdf>                       # inspect
    python3 tools/parse_solved_paper.py <solved.pdf> --code RD-009 --sql    # emit

The parser refuses to emit SQL unless every question has four options, an
answer, an explanation and a rule position, the answer agrees with the option
it names, the section heading maps to a topic, and no page header or footer
leaked into a field.

## Update — all 134 solved papers (Dec 2026)

The parser now handles every solved answer PDF in the Drive folder. What
changed when the other 115 papers arrived:

### Option label styles
Five conventions appear across the papers, all auto-detected:
`(a)`–`(d)`, `(A)`–`(D)`, `(1)`–`(4)`, `1.`–`4.`, and bare `A.`–`D.`
A partial set (fewer than four markers) is treated as unlabelled, because
option text like "(a) only" or "Both (a) and (b)" otherwise shreds the options.

### Answer line styles
`Answer: (b) text` · `Answer: Option B — text` · `Answer: Option 3 — text` ·
`Answer: C. text` · `Answer: 4. text`
A bare digit form requires whitespace after the period so a numeric answer
("4.5 kW") is never read as option 4.

### Page furniture
Two footer forms, either of which can sit at the top or the bottom:
`RuleDesk.in · Verified ... (RD-0NN) Page N of M` and
`RD-0NN • <paper title> Page N of M`. The brand banner is also uppercase in
the newer papers. Missing the second form leaked footer text into 487
`rule_notes` fields before it was caught.

### Document types the parser now distinguishes
- **MCQ paper** — loads normally.
- **Descriptive paper** — written model answers, no options. Reported and
  skipped; cannot go into `questions`. Detected from `Model Answer`,
  `Core Thesis`, `Model Solution`, `Model Précis`,
  `Verified Answer / Summary`, or sub-part numbering (`Q1(a).`), which the
  plain `Qn.` pattern never matches.
- **Mixed paper** — MCQ sections plus written sections. The MCQs load; the
  descriptive items are listed and skipped. A descriptive item is one whose
  answer line names no option *and* which carries no four-option set.
- **Omitted in source** — the paper itself records the question as blank in
  the official PDF (`[OMITTED ...]`). No row to load; reported separately.

The missing-question-number check excludes descriptive and omitted items.
Counting them as gaps previously held back 198 good questions in RD-041 and
RD-044 for no reason.

### Topics
`TOPIC_RULES` now maps all 167 section headings the papers use, onto 64 topic
codes. Two mapping bugs worth remembering:
- a bare `discipline` pattern matched "Physics (Discipline Related)" — an
  *academic* discipline — and tagged 177 physics and maths questions as CCS
  discipline-and-appeal. The pattern now requires `(cca)`, `disciplinary`,
  `discipline and appeal` or `vigilance`.
- `labour` sat inside the RTI pattern, filing labour legislation under Right
  to Information. Labour law now has its own `LABOUR` topic.

Check the mapping after any change by running the parser without `--sql` and
reading the `topics:` block — an unmapped heading is reported per question, and
a *wrongly* mapped one is only visible there.

## Descriptive papers (Dec 2026)

Sixteen solved papers answer in prose rather than by picking an option, so they
load into `descriptive_questions`, not `questions`. Run the parser with
`--descriptive`:

    python3 tools/parse_solved_paper.py <pdf> --descriptive
    python3 tools/parse_solved_paper.py <pdf> --descriptive --code RD-097 --sql

Sub-parts are separate rows. "Q1(a)." and "Q1(b)." each carry their own marks,
word limit, model answer and rule position, which is how the PDFs are written.
`sub_part` is `''`, never NULL, so the (paper_id, q_no, sub_part) unique
constraint actually bites — with NULL, Postgres treats two such rows as
distinct and the idempotent load would duplicate instead of updating.

### Conventions

The written answer sits under one of six labels: `Model Answer`,
`Model Solution`, `Model Précis`, `Verified Answer / Summary`,
`Core Thesis / Framework` (the thesis), or — in the IES/ISS and ISS Statistics
papers — the MCQ labels reused, where `Answer:` is the summary and
`Explanation:` is the written answer.

Marks and the word limit come from either the Source line
(`(Q1 · 10 Marks · 150 words)`) or the question text (`[5 Marks | ~200 words]`).

### Two bugs worth remembering

- Bullet notes were first captured with a line-anchored regex, so any bullet
  that wrapped onto a second line was **silently truncated mid-sentence**. Split
  on the bullet character across the whole block, as the MCQ path does.
- `--free-upto` counts question numbers, not rows. On a descriptive paper with
  sub-parts, `--free-upto 2` frees Q1 and all of Q2's sub-parts — six rows on
  RD-097. That is the intent, but check the row count rather than assuming.

### What a model answer must never pass through

The generated SQL is **not** safe to retype. Loading it means the bytes reach
Postgres exactly; a mistyped character inside a `model_answer` or `explanation`
does not raise an error, and because every statement ends in
`on conflict ... do update`, it silently overwrites a correct row. Run the
files with `psql -f`, or paste them into the Supabase SQL editor — both move
bytes verbatim. Do not have a language model reproduce them.

If a load's fidelity is ever in doubt, it is checkable: compute
`md5(concat_ws('|', ...))` per row locally from the .sql file and compare
against the same expression in the database. Any row that drifted can then be
re-run.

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

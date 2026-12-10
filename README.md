# RuleDesk.in

Previous-year question papers for central government recruitments and
competitive exams, with topic-wise MCQs, explanations and the rule position
behind each answer.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- Supabase (Postgres, Auth, row level security)
- Cloudflare for hosting, Cloudflare R2 for paper PDFs (not wired up yet)
- Razorpay for paid plans (checkout on /plans, webhook at /api/razorpay/webhook;
  admin-only until app_settings.payments_live = 'true')

## Running it

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev
```

`NEXT_PUBLIC_*` values are safe in the browser. `SUPABASE_SERVICE_ROLE_KEY`
bypasses every security policy and must never be given a `NEXT_PUBLIC_` prefix.

## Making yourself an admin

Sign up through the site, then run once in the Supabase SQL editor:

```sql
update public.profiles set is_admin = true where email = 'you@example.com';
```

`/admin` then gives you the content importer and per-paper publish controls.

## How access is enforced

Nothing is gated in the browser alone.

**Trial run switch.** `app_settings.open_access` (`'true'` or `'false'`) opens
every published paper to every visitor, signed in or not: answers, rule
positions, similar examples and model answers, with no quota and no Pass. It
works by making `private.is_premium()` true for everyone, so every check below
follows it. Practice tests and model answers need sign-in in both
modes (`descriptive_paper()` returns no answers to a signed-out reader), so
every attempt is stored through `grade_attempt()` and admins can read all attempts
on `/admin`. Set it to `'false'` to bring the quota
and the Pass back; no code change is needed. The column grants are the same in
both modes. Trial feedback lands in `public.feedback` and shows on `/admin`.
SQL for the switch is in `db/20261208_trial_open_access.sql`.

**Uploaded papers ("Support us").** `/contribute` lets a signed-in visitor
upload a recruitment question paper (PDF or picture, 15 MB) into the private
`paper-uploads` bucket, under their own folder, and files a row in
`paper_submissions`. Admins approve or reject each upload on `/admin`.
Approval runs `review_paper_submission()`, which adds a free 7-day
`contributor_week` row to `subscriptions` (stacked after any access already
running), so the reward goes through `private.is_premium()` like a paid Pass.
Nothing is added to the papers or questions tables. SQL is in
`db/20261208_paper_submissions.sql`; it also stops users from editing
`profiles.is_admin` (only `full_name` stays editable).

- A free account may open a fixed number of papers (`app_settings.free_paper_quota`).
  Opening one inserts into `paper_views`, and a database trigger refuses the
  insert once the quota is used. The page only reports what the database decided.
- Papers marked `premium` need an active subscription. Papers marked
  `free_sample` are always open and do not count against the quota.
- `questions.correct` is not granted to `anon` or `authenticated`, so the answer
  key cannot be read from the browser during a test. Grading happens in
  `grade_attempt()`, which also returns the rule position only to Pass holders.
- `rule_code`, `similar_example` and `similar_answer` are withheld the same way,
  because they are the paid part of the product.

## Content

Questions are written in the import template and loaded through `/admin`.
Every row is validated: unknown paper, topic or rule codes are rejected rather
than silently creating orphan rows. Use **Check without saving** first.

A rule is hidden from students until `rules.verified_on` is set, so an
unverified citation cannot reach anyone.

## Deploying to Cloudflare

The app runs as a Cloudflare Worker via the OpenNext adapter.

```bash
npm run preview   # build and run the worker locally on :8787
npm run deploy    # build and deploy
```

**The two `NEXT_PUBLIC_` variables must be set in Cloudflare's *build*
settings, not only as runtime secrets.** Next.js inlines them into the bundle
at build time, and `.env.local` is gitignored, so a build without them produces
a site that cannot reach Supabase.

Cache Components (`cacheComponents: true`) is deliberately off: the Cloudflare
adapter does not fully support it yet, and almost every page here is per-user.

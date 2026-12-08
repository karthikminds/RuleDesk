-- Student retention: dashboard, mistake notebook, revision, progress,
-- saved questions with notes, question of the day and an exam goal.
--
-- Additive only: new tables and functions. Nothing existing is changed.
-- Every new table has row-level security so a student sees only their own
-- rows; writes that need checks go through security-definer functions.
-- Days are counted in India time (Asia/Kolkata).

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

-- A revision test: questions picked from the student's own mistakes, weak
-- topics or saved questions, plus the one-question "question of the day".
create table if not exists public.revision_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  mode          text not null check (mode in ('mistakes','weak','mixed','saved','daily')),
  topic_code    text,
  started_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  score         int,
  total         int,
  attempted     int,
  seconds_taken int
);
create index if not exists revision_sessions_user_idx on public.revision_sessions (user_id, started_at desc);

create table if not exists public.revision_questions (
  session_id  uuid not null references public.revision_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  pos         int  not null,
  primary key (session_id, question_id)
);

create table if not exists public.revision_answers (
  session_id  uuid not null references public.revision_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  chosen      char(1) check (chosen in ('A','B','C','D')),
  is_correct  boolean,
  primary key (session_id, question_id)
);

-- A mistake the student has marked as learned. It comes back if they get the
-- question wrong again after that.
create table if not exists public.mistake_marks (
  user_id     uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  learned_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- Saved (bookmarked) questions with an optional personal note.
create table if not exists public.saved_questions (
  user_id     uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  note        text check (note is null or char_length(note) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- The exam the student is preparing for, and a daily question target.
create table if not exists public.student_goals (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  target_exam text check (target_exam is null or char_length(target_exam) <= 120),
  exam_date   date,
  daily_goal  int not null default 20 check (daily_goal between 5 and 500),
  updated_at  timestamptz not null default now()
);

alter table public.revision_sessions  enable row level security;
alter table public.revision_questions enable row level security;
alter table public.revision_answers   enable row level security;
alter table public.mistake_marks      enable row level security;
alter table public.saved_questions    enable row level security;
alter table public.student_goals      enable row level security;

drop policy if exists p_rev_sessions_read on public.revision_sessions;
create policy p_rev_sessions_read on public.revision_sessions
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists p_rev_questions_read on public.revision_questions;
create policy p_rev_questions_read on public.revision_questions
  for select to authenticated using (exists (
    select 1 from public.revision_sessions s
     where s.id = revision_questions.session_id and s.user_id = (select auth.uid())));

drop policy if exists p_rev_answers_read on public.revision_answers;
create policy p_rev_answers_read on public.revision_answers
  for select to authenticated using (exists (
    select 1 from public.revision_sessions s
     where s.id = revision_answers.session_id and s.user_id = (select auth.uid())));

drop policy if exists p_mistake_marks_own on public.mistake_marks;
create policy p_mistake_marks_own on public.mistake_marks
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists p_saved_read on public.saved_questions;
create policy p_saved_read on public.saved_questions
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists p_saved_delete on public.saved_questions;
create policy p_saved_delete on public.saved_questions
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists p_goals_own on public.student_goals;
create policy p_goals_own on public.student_goals
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.revision_sessions, public.revision_questions, public.revision_answers,
              public.mistake_marks, public.saved_questions, public.student_goals from anon, authenticated;
grant select on public.revision_sessions, public.revision_questions, public.revision_answers,
                public.mistake_marks, public.saved_questions to authenticated;
grant delete on public.saved_questions to authenticated;
grant select, insert, update, delete on public.student_goals to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Helpers (private schema, not reachable from the API)
-- ---------------------------------------------------------------------------

create or replace function private.ist_day(p_at timestamptz)
returns date language sql immutable set search_path = '' as $$
  select (p_at at time zone 'Asia/Kolkata')::date;
$$;

-- Every answer a student has submitted: paper tests, topic tests and revision.
-- A skipped question has chosen = null.
create or replace function private.answer_log(p_user uuid)
returns table (question_id uuid, chosen char(1), is_correct boolean,
               answered_at timestamptz, source text)
language sql stable security definer set search_path = '' as $$
  select aa.question_id, aa.chosen, coalesce(aa.is_correct, false), a.submitted_at,
         case when a.topic_set is not null then 'topic' else 'paper' end
    from public.attempt_answers aa
    join public.attempts a on a.id = aa.attempt_id
   where a.user_id = p_user and a.submitted_at is not null
  union all
  select ra.question_id, ra.chosen, coalesce(ra.is_correct, false), s.submitted_at, 'revision'
    from public.revision_answers ra
    join public.revision_sessions s on s.id = ra.session_id
   where s.user_id = p_user and s.submitted_at is not null;
$$;

-- The latest answer to each question, with how often it was got wrong.
create or replace function private.question_status(p_user uuid)
returns table (question_id uuid, chosen char(1), is_correct boolean, answered_at timestamptz,
               times_wrong int, times_seen int, learned_at timestamptz, is_open boolean)
language sql stable security definer set search_path = '' as $$
  with log as (select * from private.answer_log(p_user)),
  latest as (
    select distinct on (l.question_id) l.question_id, l.chosen, l.is_correct, l.answered_at
      from log l order by l.question_id, l.answered_at desc, l.is_correct asc
  ),
  counts as (
    select l.question_id,
           count(*) filter (where l.chosen is not null and not l.is_correct)::int as times_wrong,
           count(*)::int as times_seen
      from log l group by l.question_id
  )
  select la.question_id, la.chosen, la.is_correct, la.answered_at,
         c.times_wrong, c.times_seen, m.learned_at,
         (not la.is_correct and (m.learned_at is null or la.answered_at > m.learned_at)) as is_open
    from latest la
    join counts c using (question_id)
    left join public.mistake_marks m on m.user_id = p_user and m.question_id = la.question_id;
$$;

-- Per-topic accuracy over every answered (not skipped) question.
create or replace function private.topic_stats(p_user uuid)
returns table (topic_code text, answered int, correct int, skipped int,
               recent_answered int, recent_correct int,
               earlier_answered int, earlier_correct int, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select q.topic_code,
         count(*) filter (where l.chosen is not null)::int,
         count(*) filter (where l.is_correct)::int,
         count(*) filter (where l.chosen is null)::int,
         count(*) filter (where l.chosen is not null and l.answered_at >= now() - interval '14 days')::int,
         count(*) filter (where l.is_correct and l.answered_at >= now() - interval '14 days')::int,
         count(*) filter (where l.chosen is not null and l.answered_at < now() - interval '14 days')::int,
         count(*) filter (where l.is_correct and l.answered_at < now() - interval '14 days')::int,
         max(l.answered_at)
    from private.answer_log(p_user) l
    join public.questions q on q.id = l.question_id
   where q.topic_code is not null
   group by q.topic_code;
$$;

-- Up to three weak topics: lowest accuracy below 70%, at least 3 answered.
create or replace function private.weak_topics(p_user uuid)
returns table (topic_code text, answered int, correct int)
language sql stable security definer set search_path = '' as $$
  select t.topic_code, t.answered, t.correct
    from private.topic_stats(p_user) t
   where t.answered >= 3 and t.correct::numeric / t.answered < 0.7
   order by t.correct::numeric / t.answered asc, t.answered desc
   limit 3;
$$;

-- Days practised in a row (ending today or yesterday) and the best run.
create or replace function private.streaks(p_user uuid)
returns table (current_streak int, best_streak int, practised_today boolean)
language sql stable security definer set search_path = '' as $$
  with days as (
    select distinct private.ist_day(a.submitted_at) as d
      from public.attempts a where a.user_id = p_user and a.submitted_at is not null
    union
    select distinct private.ist_day(s.submitted_at)
      from public.revision_sessions s where s.user_id = p_user and s.submitted_at is not null
  ),
  runs as (
    select d, d - (row_number() over (order by d))::int as grp from days
  ),
  islands as (
    select min(d) as first_day, max(d) as last_day, count(*)::int as len from runs group by grp
  ),
  today as (select private.ist_day(now()) as t)
  select coalesce((select i.len from islands i, today
                    where i.last_day >= today.t - 1 order by i.last_day desc limit 1), 0),
         coalesce((select max(len) from islands), 0),
         exists (select 1 from days, today where days.d = today.t);
$$;

revoke all on function private.ist_day(timestamptz), private.answer_log(uuid),
  private.question_status(uuid), private.topic_stats(uuid), private.weak_topics(uuid),
  private.streaks(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Dashboard
-- ---------------------------------------------------------------------------

create or replace function public.my_dashboard()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v jsonb;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  with log as (select * from private.answer_log(v_user)),
  st as (select * from private.question_status(v_user)),
  sk as (select * from private.streaks(v_user)),
  tests as (
    select a.id, a.submitted_at, a.score, a.total, a.attempted,
           case when a.topic_set is not null then 'topic' else 'paper' end as kind,
           coalesce(p.title, ts.title) as title,
           case when p.slug is not null then '/paper/' || p.slug
                when ts.slug is not null then '/topic-tests/' || ts.slug end as href
      from public.attempts a
      left join public.papers p on p.id = a.paper_id
      left join public.topic_sets ts on ts.code = a.topic_set
     where a.user_id = v_user and a.submitted_at is not null
    union all
    select s.id, s.submitted_at, s.score, s.total, s.attempted, 'revision',
           case s.mode when 'mistakes' then 'Revision: my mistakes'
                       when 'weak' then 'Revision: weak topics'
                       when 'mixed' then 'Revision: mixed'
                       when 'saved' then 'Revision: saved questions' end,
           '/revision'
      from public.revision_sessions s
     where s.user_id = v_user and s.submitted_at is not null and s.mode <> 'daily'
  )
  select jsonb_build_object(
    'tests_done', (select count(*) from tests),
    'answered',   (select count(*) from log where chosen is not null),
    'correct',    (select count(*) from log where is_correct),
    'answered_today', (select count(*) from log
                        where chosen is not null and private.ist_day(answered_at) = private.ist_day(now())),
    'streak',      (select current_streak from sk),
    'best_streak', (select best_streak from sk),
    'practised_today', (select practised_today from sk),
    'open_wrong',   (select count(*) from st where is_open and chosen is not null),
    'open_skipped', (select count(*) from st where is_open and chosen is null),
    'cleared',      (select count(*) from st where times_wrong > 0 and not is_open),
    'saved',        (select count(*) from public.saved_questions where user_id = v_user),
    'weak_topics', coalesce((
        select jsonb_agg(jsonb_build_object('code', w.topic_code, 'name', coalesce(t.name, w.topic_code),
                                            'answered', w.answered, 'correct', w.correct))
          from private.weak_topics(v_user) w left join public.topics t on t.code = w.topic_code), '[]'),
    'recent', coalesce((
        select jsonb_agg(r order by r.submitted_at desc) from (
          select kind, title, href, submitted_at, score, total, attempted
            from tests order by submitted_at desc limit 5) r), '[]'),
    'trend', coalesce((
        select jsonb_agg(jsonb_build_object('at', x.submitted_at, 'title', x.title,
                 'pct', case when x.total > 0 then round(100.0 * x.score / x.total) else 0 end)
                 order by x.submitted_at)
          from (select * from tests where total > 0 order by submitted_at desc limit 10) x), '[]'),
    'goal', (select jsonb_build_object('target_exam', g.target_exam, 'exam_date', g.exam_date,
                                       'daily_goal', g.daily_goal)
               from public.student_goals g where g.user_id = v_user)
  ) into v;

  return v;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Progress by topic
-- ---------------------------------------------------------------------------

create or replace function public.my_progress()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_today date := private.ist_day(now());
  v jsonb;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  with log as (select * from private.answer_log(v_user))
  select jsonb_build_object(
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', s.topic_code, 'name', coalesce(t.name, s.topic_code),
               'group', t.topic_group,
               'answered', s.answered, 'correct', s.correct, 'skipped', s.skipped,
               'recent_answered', s.recent_answered, 'recent_correct', s.recent_correct,
               'earlier_answered', s.earlier_answered, 'earlier_correct', s.earlier_correct,
               'last_at', s.last_at,
               'set_slug', (select ts.slug from public.topic_sets ts
                             where s.topic_code = any(ts.topic_codes) order by ts.sort_order limit 1))
             order by s.answered desc)
        from private.topic_stats(v_user) s
        left join public.topics t on t.code = s.topic_code), '[]'),
    'weeks', (
      select jsonb_agg(jsonb_build_object('week', w.wk,
               'answered', coalesce(x.answered, 0), 'correct', coalesce(x.correct, 0)) order by w.wk)
        from (select (date_trunc('week', v_today::timestamp) - (n || ' weeks')::interval)::date as wk
                from generate_series(0, 11) n) w
        left join (
          select date_trunc('week', private.ist_day(answered_at)::timestamp)::date as wk,
                 count(*) filter (where chosen is not null) as answered,
                 count(*) filter (where is_correct) as correct
            from log group by 1) x on x.wk = w.wk),
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'answered', coalesce(x.answered, 0)) order by d.day)
        from (select (v_today - n) as day from generate_series(0, 83) n) d
        left join (
          select private.ist_day(answered_at) as day, count(*) filter (where chosen is not null) as answered
            from log group by 1) x on x.day = d.day),
    'totals', jsonb_build_object(
      'answered', (select count(*) from log where chosen is not null),
      'correct',  (select count(*) from log where is_correct),
      'skipped',  (select count(*) from log where chosen is null),
      'questions_seen', (select count(distinct question_id) from log))
  ) into v;
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Mistake notebook and saved questions
-- ---------------------------------------------------------------------------

-- p_view: 'open' (still to learn), 'learned' (marked learned or since got right),
--         'saved' (bookmarked questions).
-- p_kind: 'wrong', 'skipped' or 'all' (ignored for 'saved').
create or replace function public.my_questions(
  p_view text default 'open', p_kind text default 'wrong',
  p_topic text default null, p_paper uuid default null,
  p_limit int default 20, p_offset int default 0)
returns table (
  question_id uuid, paper_slug text, paper_title text, paper_code text, q_no int,
  topic_code text, topic_name text, question text,
  option_a text, option_b text, option_c text, option_d text,
  chosen char(1), correct char(1), explanation text,
  rule_citation text, rule_notes text, locked boolean,
  times_wrong int, times_seen int, last_answered timestamptz,
  learned boolean, saved boolean, note text, total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_premium boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_premium := private.is_premium(v_user);

  return query
  with st as (select * from private.question_status(v_user)),
  pick as (
    select st.*, sq.note as s_note, (sq.question_id is not null) as is_saved, sq.created_at as saved_at
      from st
      left join public.saved_questions sq on sq.user_id = v_user and sq.question_id = st.question_id
     where case p_view
             when 'open' then st.is_open
             when 'learned' then st.times_wrong > 0 and not st.is_open
             when 'saved' then sq.question_id is not null
             else false end
       and (p_view = 'saved' or p_kind = 'all'
            or (p_kind = 'wrong' and (st.chosen is not null or not st.is_open))
            or (p_kind = 'skipped' and st.chosen is null and st.is_open))
  )
  select q.id, p.slug, p.title, p.code, q.q_no, q.topic_code, t.name, q.question,
         q.option_a, q.option_b, q.option_c, q.option_d,
         pk.chosen, q.correct, q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) end,
         case when v_premium then q.rule_notes end,
         not v_premium,
         pk.times_wrong, pk.times_seen, pk.answered_at,
         (pk.learned_at is not null and not pk.is_open), pk.is_saved, pk.s_note,
         count(*) over ()
    from pick pk
    join public.questions q on q.id = pk.question_id
    join public.papers p on p.id = q.paper_id
    left join public.topics t on t.code = q.topic_code
    left join public.rules r on r.code = q.rule_code
   where (p_topic is null or q.topic_code = p_topic)
     and (p_paper is null or q.paper_id = p_paper)
   order by case when p_view = 'saved' then pk.saved_at else pk.answered_at end desc, q.q_no
   limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end $$;

-- Counts for the notebook's tabs and filters.
create or replace function public.my_question_filters(p_view text default 'open', p_kind text default 'wrong')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v jsonb;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  with st as (select * from private.question_status(v_user)),
  sv as (select question_id from public.saved_questions where user_id = v_user),
  pick as (
    select st.question_id from st
     where case p_view
             when 'open' then st.is_open
             when 'learned' then st.times_wrong > 0 and not st.is_open
             else false end
       and (p_kind = 'all'
            or (p_kind = 'wrong' and (st.chosen is not null or not st.is_open))
            or (p_kind = 'skipped' and st.chosen is null and st.is_open))
    union all
    select question_id from sv where p_view = 'saved'
  )
  select jsonb_build_object(
    'counts', jsonb_build_object(
      'wrong',   (select count(*) from st where is_open and chosen is not null),
      'skipped', (select count(*) from st where is_open and chosen is null),
      'learned', (select count(*) from st where times_wrong > 0 and not is_open),
      'saved',   (select count(*) from sv)),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('code', x.topic_code, 'name', coalesce(t.name, x.topic_code), 'n', x.n)
                       order by x.n desc)
        from (select q.topic_code, count(*) n from pick join public.questions q on q.id = pick.question_id
               where q.topic_code is not null group by 1) x
        left join public.topics t on t.code = x.topic_code), '[]'),
    'papers', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'code', p.code, 'n', x.n)
                       order by x.n desc)
        from (select q.paper_id, count(*) n from pick join public.questions q on q.id = pick.question_id
               group by 1) x
        join public.papers p on p.id = x.paper_id), '[]')
  ) into v;
  return v;
end $$;

create or replace function public.mark_mistake_learned(p_question uuid, p_learned boolean default true)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_learned then
    if not exists (select 1 from private.answer_log(v_user) l where l.question_id = p_question) then
      raise exception 'NOT_ANSWERED';
    end if;
    insert into public.mistake_marks (user_id, question_id, learned_at)
    values (v_user, p_question, now())
    on conflict (user_id, question_id) do update set learned_at = now();
  else
    delete from public.mistake_marks where user_id = v_user and question_id = p_question;
  end if;
  return p_learned;
end $$;

-- Save or unsave a question the student has already answered in a test.
-- p_note: null keeps the existing note, '' clears it.
create or replace function public.save_question(p_question uuid, p_saved boolean default true, p_note text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not p_saved then
    delete from public.saved_questions where user_id = v_user and question_id = p_question;
    return false;
  end if;
  if not exists (select 1 from private.answer_log(v_user) l where l.question_id = p_question) then
    raise exception 'NOT_ANSWERED';
  end if;
  insert into public.saved_questions as s (user_id, question_id, note)
  values (v_user, p_question, nullif(btrim(left(coalesce(p_note, ''), 2000)), ''))
  on conflict (user_id, question_id) do update
     set note = case when p_note is null then s.note else nullif(btrim(left(p_note, 2000)), '') end,
         updated_at = now();
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Revision tests
-- ---------------------------------------------------------------------------

create or replace function public.revision_options()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  return jsonb_build_object(
    'open_wrong',   (select count(*) from private.question_status(v_user) s where s.is_open and s.chosen is not null),
    'open_skipped', (select count(*) from private.question_status(v_user) s where s.is_open and s.chosen is null),
    'saved',        (select count(*) from public.saved_questions where user_id = v_user),
    'weak_topics',  coalesce((
        select jsonb_agg(jsonb_build_object('code', w.topic_code, 'name', coalesce(t.name, w.topic_code),
                                            'answered', w.answered, 'correct', w.correct))
          from private.weak_topics(v_user) w left join public.topics t on t.code = w.topic_code), '[]'),
    'premium', private.is_premium(v_user));
end $$;

-- p_mode: 'mistakes' (wrong first, then skipped), 'weak' (weak topics, or
-- p_topic), 'mixed' (half each), 'saved' (bookmarked questions).
-- Only questions from papers the student can open are used, so the free
-- quota and RuleDesk Pass rules still hold.
create or replace function public.start_revision_test(p_mode text, p_count int default 20, p_topic text default null)
returns table (session_id uuid, question_id uuid, pos int, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_premium boolean;
  v_n int := least(greatest(coalesce(p_count, 20), 5), 50);
  v_session uuid;
  v_topics text[];
  v_got int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_mode not in ('mistakes','weak','mixed','saved') then raise exception 'BAD_MODE'; end if;
  v_premium := private.is_premium(v_user);

  insert into public.revision_sessions (user_id, mode, topic_code)
  values (v_user, p_mode, p_topic) returning id into v_session;

  -- Own mistakes and saved questions.
  if p_mode in ('mistakes','mixed') then
    insert into public.revision_questions (session_id, question_id, pos)
    select v_session, s.question_id, 0
      from private.question_status(v_user) s
      join public.questions q on q.id = s.question_id
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where s.is_open
       and q.correct is not null and q.option_a is not null
       and (p_topic is null or q.topic_code = p_topic)
       and (v_premium or private.can_open_paper(v_user, q.paper_id))
     order by (s.chosen is null), random()
     limit case when p_mode = 'mixed' then ceil(v_n / 2.0)::int else v_n end
    on conflict do nothing;
  end if;

  if p_mode = 'saved' then
    insert into public.revision_questions (session_id, question_id, pos)
    select v_session, q.id, 0
      from public.saved_questions sq
      join public.questions q on q.id = sq.question_id
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where sq.user_id = v_user
       and q.correct is not null and q.option_a is not null
       and (p_topic is null or q.topic_code = p_topic)
       and (v_premium or private.can_open_paper(v_user, q.paper_id))
     order by random() limit v_n
    on conflict do nothing;
  end if;

  -- Questions from weak topics, unseen or got wrong first.
  if p_mode in ('weak','mixed') then
    if p_topic is not null then
      v_topics := array[p_topic];
    else
      select array_agg(w.topic_code) into v_topics from private.weak_topics(v_user) w;
    end if;

    if v_topics is not null then
      select count(*) into v_got from public.revision_questions rq where rq.session_id = v_session;
      insert into public.revision_questions (session_id, question_id, pos)
      select v_session, q.id, 0
        from public.questions q
        join public.papers p on p.id = q.paper_id and p.status = 'published'
        left join private.question_status(v_user) s on s.question_id = q.id
       where q.topic_code = any(v_topics)
         and q.correct is not null and q.option_a is not null
         and (v_premium or private.can_open_paper(v_user, q.paper_id))
         and not exists (select 1 from public.revision_questions rq
                          where rq.session_id = v_session and rq.question_id = q.id)
       order by (coalesce(s.is_correct, false)), random()
       limit greatest(v_n - v_got, 0)
      on conflict do nothing;
    end if;
  end if;

  -- Number them in random order.
  update public.revision_questions rq set pos = x.rn
    from (select r.question_id as qid, row_number() over (order by random())::int as rn
            from public.revision_questions r where r.session_id = v_session) x
   where rq.session_id = v_session and rq.question_id = x.qid;

  if not exists (select 1 from public.revision_questions rq where rq.session_id = v_session) then
    delete from public.revision_sessions where id = v_session;
    raise exception 'NOTHING_TO_REVISE';
  end if;

  return query
  select v_session, q.id, rq.pos, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         q.topic_code, q.difficulty
    from public.revision_questions rq join public.questions q on q.id = rq.question_id
   where rq.session_id = v_session
   order by rq.pos;
end $$;

-- Grades a revision test. Same result shape as grade_attempt.
create or replace function public.grade_revision(p_session uuid, p_answers jsonb)
returns table (question_id uuid, q_no int, chosen char(1), correct char(1), is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_started timestamptz;
  v_submitted timestamptz;
  v_premium boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  select s.started_at, s.submitted_at into v_started, v_submitted
    from public.revision_sessions s where s.id = p_session and s.user_id = v_user;
  if v_started is null then raise exception 'ATTEMPT_NOT_FOUND'; end if;
  v_premium := private.is_premium(v_user);

  if v_submitted is null then
    insert into public.revision_answers (session_id, question_id, chosen, is_correct)
    select p_session, q.id,
           nullif(upper(p_answers ->> q.id::text), '')::char(1),
           nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
      from public.revision_questions rq join public.questions q on q.id = rq.question_id
     where rq.session_id = p_session
    on conflict (session_id, question_id) do update
       set chosen = excluded.chosen, is_correct = excluded.is_correct;

    update public.revision_sessions s
       set submitted_at = now(),
           total = x.total, score = x.score, attempted = x.attempted,
           seconds_taken = greatest(0, extract(epoch from (now() - v_started))::int)
      from (select count(*)::int total,
                   count(*) filter (where ra.is_correct)::int score,
                   count(*) filter (where ra.chosen is not null)::int attempted
              from public.revision_answers ra where ra.session_id = p_session) x
     where s.id = p_session;
  end if;

  return query
  select q.id, rq.pos, ra.chosen, q.correct, coalesce(ra.is_correct, false),
         q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) end,
         case when v_premium then q.rule_notes end,
         case when v_premium then q.similar_example end,
         not v_premium
    from public.revision_questions rq
    join public.questions q on q.id = rq.question_id
    left join public.revision_answers ra on ra.session_id = rq.session_id and ra.question_id = q.id
    left join public.rules r on r.code = q.rule_code
   where rq.session_id = p_session
   order by rq.pos;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Question of the day (same question for everyone each India day)
-- ---------------------------------------------------------------------------

create or replace function public.daily_question()
returns table (question_id uuid, question text, option_a text, option_b text, option_c text, option_d text,
               topic_name text, paper_title text, paper_slug text,
               chosen char(1), correct char(1), is_correct boolean, explanation text, rule_citation text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_day date := private.ist_day(now());
  v_open boolean := private.open_access();
  v_qid uuid;
  v_chosen char(1);
  v_done boolean := false;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  select q.id into v_qid
    from public.questions q
    join public.papers p on p.id = q.paper_id and p.status = 'published'
   where q.correct is not null and q.option_a is not null and q.option_b is not null
     and q.explanation is not null
     and (v_open or q.is_free or p.access = 'free_sample')
   order by (p.focus <> 'office'), md5(q.id::text || v_day::text)
   limit 1;
  if v_qid is null then return; end if;

  select ra.chosen, true into v_chosen, v_done
    from public.revision_sessions s
    join public.revision_answers ra on ra.session_id = s.id
   where s.user_id = v_user and s.mode = 'daily' and private.ist_day(s.started_at) = v_day
   limit 1;

  return query
  select q.id, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         t.name, p.title, p.slug,
         v_chosen,
         case when v_done then q.correct end,
         case when v_done then v_chosen = q.correct end,
         case when v_done then q.explanation end,
         case when v_done and private.is_premium(v_user) then coalesce(r.citation, q.rule_reference) end
    from public.questions q
    join public.papers p on p.id = q.paper_id
    left join public.topics t on t.code = q.topic_code
    left join public.rules r on r.code = q.rule_code
   where q.id = v_qid;
end $$;

create or replace function public.answer_daily_question(p_question uuid, p_choice text)
returns table (question_id uuid, question text, option_a text, option_b text, option_c text, option_d text,
               topic_name text, paper_title text, paper_slug text,
               chosen char(1), correct char(1), is_correct boolean, explanation text, rule_citation text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_day date := private.ist_day(now());
  v_qid uuid;
  v_choice char(1) := upper(nullif(btrim(p_choice), ''))::char(1);
  v_session uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_choice is null or v_choice not in ('A','B','C','D') then raise exception 'BAD_CHOICE'; end if;

  select d.question_id into v_qid from public.daily_question() d;
  if v_qid is null or v_qid <> p_question then raise exception 'NOT_TODAYS_QUESTION'; end if;

  if not exists (select 1 from public.revision_sessions s
                  where s.user_id = v_user and s.mode = 'daily' and private.ist_day(s.started_at) = v_day) then
    insert into public.revision_sessions (user_id, mode, submitted_at, total, attempted, seconds_taken, score)
    values (v_user, 'daily', now(), 1, 1, 0, 0) returning id into v_session;
    insert into public.revision_questions (session_id, question_id, pos) values (v_session, v_qid, 1);
    insert into public.revision_answers (session_id, question_id, chosen, is_correct)
    select v_session, v_qid, v_choice, v_choice = q.correct from public.questions q where q.id = v_qid;
    update public.revision_sessions s
       set score = (select count(*) from public.revision_answers ra where ra.session_id = v_session and ra.is_correct)
     where s.id = v_session;
  end if;

  return query select * from public.daily_question();
end $$;

-- ---------------------------------------------------------------------------
-- 8. Grants: signed-in students only
-- ---------------------------------------------------------------------------

revoke all on function public.my_dashboard(), public.my_progress(),
  public.my_questions(text, text, text, uuid, int, int), public.my_question_filters(text, text),
  public.mark_mistake_learned(uuid, boolean), public.save_question(uuid, boolean, text),
  public.revision_options(), public.start_revision_test(text, int, text),
  public.grade_revision(uuid, jsonb), public.daily_question(), public.answer_daily_question(uuid, text)
  from public, anon;
grant execute on function public.my_dashboard(), public.my_progress(),
  public.my_questions(text, text, text, uuid, int, int), public.my_question_filters(text, text),
  public.mark_mistake_learned(uuid, boolean), public.save_question(uuid, boolean, text),
  public.revision_options(), public.start_revision_test(text, int, text),
  public.grade_revision(uuid, jsonb), public.daily_question(), public.answer_daily_question(uuid, text)
  to authenticated;

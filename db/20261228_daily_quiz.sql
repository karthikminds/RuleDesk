-- Daily quiz: 30 mixed office rules questions a day, never repeated.
-- Hidden behind app_settings.daily_quiz_live ('false' = only admins see it).
-- Going live: set daily_quiz_start to the first day (YYYY-MM-DD, India date) and daily_quiz_live to 'true'.
-- Undo: see db/20261228_daily_quiz_undo.sql

insert into public.app_settings (key, value, note) values
  ('daily_quiz_live', 'false', 'true = everyone sees the Daily quiz; false = admins only'),
  ('daily_quiz_minutes', '20', 'Minutes for one Daily quiz (30 questions)'),
  ('daily_quiz_start', '2026-12-28', 'India date on which quiz no. 1 runs. Set to the launch day when going live.')
on conflict (key) do nothing;

-- The checked questions. level: easy or medium. times_asked: how many different papers asked the same fact.
create table if not exists public.daily_quiz_pool (
  question_id uuid primary key references public.questions(id) on delete cascade,
  level text not null check (level in ('easy', 'medium')),
  book text not null,
  rule_key text not null,
  times_asked int not null default 0,
  rank numeric not null default 0,
  added_at timestamptz not null default now()
);

-- Which question goes in which quiz. question_id is unique, so nothing can ever repeat.
create table if not exists public.daily_quiz_items (
  set_no int not null check (set_no >= 1),
  pos int not null check (pos between 1 and 30),
  question_id uuid not null unique references public.questions(id) on delete cascade,
  primary key (set_no, pos)
);

-- One row for each try at a daily quiz. The score kept here is the first hand-in, worked out on the server.
create table if not exists public.daily_quiz_runs (
  -- Not tied to public.attempts: a student may delete an attempt, and the first try must still be known.
  attempt_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  set_no int not null,
  quiz_date date not null,
  mode text not null check (mode in ('exam', 'practice')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score int,
  total int,
  seconds int,
  on_day boolean not null default false,
  counts boolean not null default false
);
create index if not exists daily_quiz_runs_user_idx on public.daily_quiz_runs (user_id, quiz_date);
create index if not exists daily_quiz_runs_board_idx on public.daily_quiz_runs (quiz_date, score desc, seconds) where counts;
-- A student has one place on a day's board.
create unique index if not exists daily_quiz_runs_one_place on public.daily_quiz_runs (user_id, quiz_date) where counts;

create table if not exists public.daily_quiz_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  board_name text check (board_name is null or char_length(board_name) between 2 and 20),
  hide_name boolean not null default false,
  updated_at timestamptz not null default now()
);

-- No direct reads or writes: everything goes through the functions below.
alter table public.daily_quiz_pool enable row level security;
alter table public.daily_quiz_items enable row level security;
alter table public.daily_quiz_runs enable row level security;
alter table public.daily_quiz_prefs enable row level security;
revoke all on public.daily_quiz_pool, public.daily_quiz_items, public.daily_quiz_runs, public.daily_quiz_prefs from anon, authenticated;

create or replace function public.daily_quiz_visible()
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'daily_quiz_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function private.daily_quiz_start()
returns date language sql stable security definer set search_path to '' as $$
  select coalesce((select nullif(btrim(value), '')::date from public.app_settings where key = 'daily_quiz_start'),
                  private.ist_day(now()));
$$;

create or replace function private.daily_quiz_minutes()
returns int language sql stable security definer set search_path to '' as $$
  select coalesce((select case when btrim(value) ~ '^\d{1,3}$' then nullif(btrim(value)::int, 0) end
                     from public.app_settings where key = 'daily_quiz_minutes'), 20);
$$;

-- Whether this try is the one that can go on the top 10: the student's first try at that quiz, in Exam
-- mode, started on the quiz's own day, with no Practice try beside it (Practice shows the answers).
create or replace function private.daily_quiz_ranked(p_attempt uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((
    select r.mode = 'exam' and private.ist_day(r.started_at) = r.quiz_date
           and not exists (select 1 from public.daily_quiz_runs o
                            where o.user_id = r.user_id and o.quiz_date = r.quiz_date and o.set_no = r.set_no
                              and o.attempt_id <> r.attempt_id and (o.mode = 'practice' or o.started_at <= r.started_at))
      from public.daily_quiz_runs r where r.attempt_id = p_attempt), false);
$$;

-- Seconds left of a try that can go on the top 10. Its clock runs from the start and never stops,
-- also while the page or the app is closed, so nobody can pause to look up answers.
create or replace function private.daily_quiz_left(p_attempt uuid)
returns int language sql stable security definer set search_path to '' as $$
  select greatest(0, private.daily_quiz_minutes() * 60 - extract(epoch from (now() - r.started_at))::int)
    from public.daily_quiz_runs r where r.attempt_id = p_attempt;
$$;

-- Makes a quiz that is not made yet from questions no quiz has used: 10 easy first, then 20 mixed
-- (3 easy, 17 medium), at most one question on a rule and five from a rule book.
create or replace function private.daily_quiz_fill(p_set int)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_picked uuid[] := '{}';
  v_rules text[] := '{}';
  v_books jsonb := '{}'::jsonb;
  v_need int;
  v_level text;
  v_step int;
  r record;
begin
  if p_set is null or p_set < 1 or exists (select 1 from public.daily_quiz_items i where i.set_no = p_set) then return; end if;
  perform pg_advisory_xact_lock(hashtext('daily_quiz_fill'));
  if exists (select 1 from public.daily_quiz_items i where i.set_no = p_set) then return; end if;

  if (select count(*) from public.daily_quiz_pool dp
        join public.questions q on q.id = dp.question_id
        join public.papers p on p.id = q.paper_id and p.status = 'published'
       where q.correct is not null
         and not exists (select 1 from public.daily_quiz_items i where i.question_id = dp.question_id)) < 30 then
    return;
  end if;

  -- Steps 1 to 3 keep the mix; step 4 fills any gap from what is left.
  for v_step in 1..4 loop
    v_level := case v_step when 3 then 'medium' when 4 then null else 'easy' end;
    v_need := case v_step when 1 then 10 when 2 then 3 when 3 then 17 else 30 - coalesce(array_length(v_picked, 1), 0) end;
    for r in
      select dp.question_id, dp.rule_key, dp.book
        from public.daily_quiz_pool dp
        join public.questions q on q.id = dp.question_id
        join public.papers p on p.id = q.paper_id and p.status = 'published'
       where (v_level is null or dp.level = v_level) and q.correct is not null
         and not exists (select 1 from public.daily_quiz_items i where i.question_id = dp.question_id)
       order by dp.rank desc, dp.question_id
    loop
      exit when v_need <= 0;
      continue when r.question_id = any(v_picked);
      continue when v_step < 4 and r.rule_key = any(v_rules);
      continue when v_step < 4 and coalesce((v_books ->> r.book)::int, 0) >= 5;
      v_picked := v_picked || r.question_id;
      v_rules := v_rules || r.rule_key;
      v_books := v_books || jsonb_build_object(r.book, coalesce((v_books ->> r.book)::int, 0) + 1);
      v_need := v_need - 1;
    end loop;
  end loop;

  insert into public.daily_quiz_items (set_no, pos, question_id)
  select p_set,
         row_number() over (order by case when dp.level = 'easy' and x.n <= 10 then 0 else 1 end, md5(x.qid::text)),
         x.qid
    from unnest(v_picked) with ordinality x(qid, n)
    join public.daily_quiz_pool dp on dp.question_id = x.qid;
end $$;

create or replace function public.start_daily_quiz(p_set int default null, p_mode text default 'exam')
returns table (attempt_id uuid, question_id uuid, pos integer, question text, option_a text, option_b text,
               option_c text, option_d text, topic_code text, difficulty text, set_no integer, quiz_date date,
               minutes integer, ranked boolean, seconds_left integer)
language plpgsql security definer set search_path to '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_mode text := case when lower(coalesce(p_mode, '')) = 'practice' then 'practice' else 'exam' end;
  v_today int;
  v_set int;
  v_date date;
  v_attempt uuid;
  v_ranked boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.daily_quiz_visible() then raise exception 'DAILY_QUIZ_OFF'; end if;
  if not private.is_premium(v_user) then raise exception 'PASS_REQUIRED'; end if;

  v_today := private.ist_day(now()) - private.daily_quiz_start() + 1;
  v_set := coalesce(p_set, v_today);
  if v_set < 1 or v_set > v_today then raise exception 'NOT_OPEN_YET'; end if;
  v_date := private.daily_quiz_start() + (v_set - 1);
  perform private.daily_quiz_fill(v_set);

  -- Starting again while the try for the top 10 still has time goes back to that try and its running clock.
  select r.attempt_id into v_attempt
    from public.daily_quiz_runs r join public.attempts a on a.id = r.attempt_id
   where r.user_id = v_user and r.set_no = v_set and r.quiz_date = v_date and r.mode = v_mode
     and a.submitted_at is null and v_mode = 'exam'
     and private.daily_quiz_ranked(r.attempt_id) and private.daily_quiz_left(r.attempt_id) > 0
   limit 1;

  if v_attempt is null then
    if not exists (select 1 from public.daily_quiz_items i where i.set_no = v_set) then raise exception 'NO_QUESTIONS'; end if;
    insert into public.attempts (user_id, custom_title, mode)
    values (v_user, 'Daily quiz, ' || to_char(v_date, 'FMDD Mon YYYY'), v_mode) returning id into v_attempt;
    insert into public.topic_attempt_questions (attempt_id, question_id, pos)
    select v_attempt, q.id, row_number() over (order by i.pos)
      from public.daily_quiz_items i
      join public.questions q on q.id = i.question_id and q.correct is not null
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where i.set_no = v_set;
    insert into public.daily_quiz_runs (attempt_id, user_id, set_no, quiz_date, mode)
    values (v_attempt, v_user, v_set, v_date, v_mode);
  end if;

  v_ranked := private.daily_quiz_ranked(v_attempt);
  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         q.topic_code, dp.level, v_set, v_date,
         private.daily_quiz_minutes(), v_ranked,
         case when v_ranked then private.daily_quiz_left(v_attempt) else private.daily_quiz_minutes() * 60 end
    from public.topic_attempt_questions t
    join public.questions q on q.id = t.question_id
    left join public.daily_quiz_pool dp on dp.question_id = q.id
   where t.attempt_id = v_attempt
   order by t.pos;
end $$;

-- Keeps the first hand-in of a daily quiz. A later re-grade of the same try changes nothing here.
-- It counts for the top 10 when it is the ranked try (see daily_quiz_ranked) and was handed in within the
-- quiz's minutes. The score is counted here from the saved answers, because a student may write to their
-- own row in public.attempts; 90 seconds more are allowed for a slow connection at the end.
create or replace function private.daily_quiz_handed_in()
returns trigger language plpgsql security definer set search_path to '' as $$
declare
  v_run public.daily_quiz_runs;
  v_ranked boolean;
  v_took int;
  v_score int;
  v_total int;
  v_limit int := private.daily_quiz_minutes() * 60;
begin
  select * into v_run from public.daily_quiz_runs r where r.attempt_id = new.id and r.submitted_at is null for update;
  if not found then return null; end if;
  v_took := greatest(1, extract(epoch from (now() - v_run.started_at))::int);
  v_ranked := private.daily_quiz_ranked(new.id) and v_took <= v_limit + 90;
  select count(*), count(*) filter (where aa.chosen = q.correct) into v_total, v_score
    from public.daily_quiz_items i
    join public.questions q on q.id = i.question_id
    left join public.attempt_answers aa on aa.attempt_id = new.id and aa.question_id = i.question_id
   where i.set_no = v_run.set_no;
  update public.daily_quiz_runs r
     set submitted_at = now(), score = v_score, total = v_total,
         seconds = case when v_ranked then least(v_took, v_limit) else coalesce(new.seconds_taken, v_took) end,
         on_day = v_ranked or private.ist_day(now()) = v_run.quiz_date,
         counts = v_ranked
   where r.attempt_id = new.id;
  return null;
end $$;

drop trigger if exists daily_quiz_handed_in on public.attempts;
create trigger daily_quiz_handed_in after update of submitted_at on public.attempts
  for each row when (old.submitted_at is null and new.submitted_at is not null)
  execute function private.daily_quiz_handed_in();

-- Everything the Daily quiz page needs in one read. Never holds a question or another student's details.
create or replace function public.daily_quiz_home()
returns json language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := auth.uid();
  v_day date := private.ist_day(now());
  v_start date := private.daily_quiz_start();
  v_today int := v_day - v_start + 1;
  v_admin boolean := coalesce((select p.is_admin from public.profiles p where p.id = v_user), false);
  v_ready boolean;
  v_streak int := 0;
  v_best int := 0;
  v_quizzes json;
begin
  if not public.daily_quiz_visible() then return null; end if;
  if v_today >= 1 then perform private.daily_quiz_fill(v_today); end if;
  v_ready := exists (select 1 from public.daily_quiz_items i where i.set_no = v_today);

  if v_user is not null then
    with d as (select distinct r.quiz_date as q from public.daily_quiz_runs r
                where r.user_id = v_user and r.on_day and r.quiz_date >= v_start),
         g as (select q, q - (row_number() over (order by q))::int as grp from d),
         s as (select count(*)::int as n, max(q) as last from g group by grp)
    select coalesce(max(n) filter (where last >= v_day - 1), 0), coalesce(max(n), 0) into v_streak, v_best from s;
  end if;

  select coalesce(json_agg(x order by x.set_no desc), '[]'::json) into v_quizzes from (
    select n.set_no, (v_start + (n.set_no - 1)) as quiz_date,
           (select count(*)::int from public.daily_quiz_items i where i.set_no = n.set_no) as questions,
           f.score, f.total, f.seconds, f.attempt_id as done_attempt,
           o.attempt_id as open_attempt, coalesce(o.ranked, false) as open_ranked,
           case when o.ranked then private.daily_quiz_left(o.attempt_id) end as open_left
      from (select distinct i.set_no from public.daily_quiz_items i where i.set_no <= v_today) n
      left join lateral (
        select r.attempt_id, r.score, r.total, r.seconds from public.daily_quiz_runs r
         where r.user_id = v_user and r.set_no = n.set_no and r.quiz_date = v_start + (n.set_no - 1)
           and r.submitted_at is not null
         order by r.submitted_at limit 1) f on true
      left join lateral (
        select r.attempt_id, private.daily_quiz_ranked(r.attempt_id) as ranked from public.daily_quiz_runs r
          join public.test_progress tp on tp.kind = 'attempt' and tp.ref_id = r.attempt_id
         where r.user_id = v_user and r.set_no = n.set_no and r.quiz_date = v_start + (n.set_no - 1)
           and r.submitted_at is null order by 2 desc, tp.updated_at desc limit 1) o on true
  ) x;

  return json_build_object(
    'live', coalesce((select lower(value) = 'true' from public.app_settings where key = 'daily_quiz_live'), false),
    'is_admin', v_admin,
    'minutes', private.daily_quiz_minutes(),
    -- Whether an Exam try started now can still go on today's top 10.
    'can_rank', not exists (select 1 from public.daily_quiz_runs r
                             where r.user_id = v_user and r.quiz_date = v_day and r.set_no = v_today
                               and not (r.submitted_at is null and private.daily_quiz_ranked(r.attempt_id)
                                        and private.daily_quiz_left(r.attempt_id) > 0)),
    'today', v_today, 'today_date', v_day, 'ready', v_ready,
    'streak', v_streak, 'best_streak', v_best,
    'done_today', exists (select 1 from public.daily_quiz_runs r where r.user_id = v_user and r.quiz_date = v_day and r.on_day),
    'board_name', (select dp.board_name from public.daily_quiz_prefs dp where dp.user_id = v_user),
    'hide_name', coalesce((select dp.hide_name from public.daily_quiz_prefs dp where dp.user_id = v_user), false),
    -- For the admin: how many more days the questions last after today.
    'days_left', case when v_admin then
       (select count(distinct i.set_no) from public.daily_quiz_items i where i.set_no > v_today)
       + (select count(*) / 30 from public.daily_quiz_pool dp
           where not exists (select 1 from public.daily_quiz_items i where i.question_id = dp.question_id)) end,
    'quizzes', v_quizzes);
end $$;

-- Top 10 of one day, plus the reader's own place. Gives names only, never an id or an email.
create or replace function public.daily_quiz_board(p_set int default null)
returns json language plpgsql stable security definer set search_path to '' as $$
declare
  v_user uuid := auth.uid();
  v_today int := private.ist_day(now()) - private.daily_quiz_start() + 1;
  v_set int := coalesce(p_set, v_today);
  v_date date;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.daily_quiz_visible() then raise exception 'DAILY_QUIZ_OFF'; end if;
  if v_set < 1 or v_set > v_today then raise exception 'NOT_OPEN_YET'; end if;
  v_date := private.daily_quiz_start() + (v_set - 1);
  return (
    with b as (
      select r.user_id, r.score, r.total, r.seconds,
             rank() over (order by r.score desc, r.seconds) as place,
             row_number() over (order by r.score desc, r.seconds, r.submitted_at) as n,
             case when coalesce(dp.hide_name, false) then 'Name hidden'
                  else coalesce(dp.board_name,
                                nullif(left(split_part(btrim(coalesce(p.full_name, '')), ' ', 1), 20), ''),
                                'Student') end as name
        from public.daily_quiz_runs r
        left join public.daily_quiz_prefs dp on dp.user_id = r.user_id
        left join public.profiles p on p.id = r.user_id
       where r.counts and r.quiz_date = v_date and r.set_no = v_set)
    select json_build_object(
      'set_no', v_set, 'quiz_date', v_date,
      'students', (select count(*) from b),
      'rows', coalesce((select json_agg(json_build_object('place', place, 'name', case when name like '%@%' then 'Student' else name end,
                 'score', score, 'total', total, 'seconds', seconds, 'me', user_id = v_user) order by n) from b where n <= 10), '[]'::json),
      'me', (select json_build_object('place', place, 'score', score, 'total', total, 'seconds', seconds, 'in_top', n <= 10)
               from b where user_id = v_user)));
end $$;

create or replace function public.set_daily_quiz_name(p_name text, p_hide boolean default false)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_user uuid := auth.uid();
  v_name text := nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.daily_quiz_visible() then raise exception 'DAILY_QUIZ_OFF'; end if;
  if v_name is not null and (char_length(v_name) not between 2 and 20 or v_name !~ '^[[:alnum:]][[:alnum:] .''-]*$'
      or v_name ~* '(www\.|\.(com|in|net|org)|admin|ruledesk)' or v_name ~ '\d{5,}') then
    raise exception 'BAD_NAME';
  end if;
  insert into public.daily_quiz_prefs as d (user_id, board_name, hide_name)
  values (v_user, v_name, coalesce(p_hide, false))
  on conflict (user_id) do update set board_name = excluded.board_name, hide_name = excluded.hide_name, updated_at = now();
end $$;

revoke all on function public.daily_quiz_visible(), public.daily_quiz_home(), public.daily_quiz_board(int),
  public.start_daily_quiz(int, text), public.set_daily_quiz_name(text, boolean) from public, anon, authenticated;
grant execute on function public.daily_quiz_visible(), public.daily_quiz_home() to anon, authenticated;
grant execute on function public.daily_quiz_board(int), public.start_daily_quiz(int, text),
  public.set_daily_quiz_name(text, boolean) to authenticated;
revoke all on function private.daily_quiz_start(), private.daily_quiz_minutes(), private.daily_quiz_ranked(uuid),
  private.daily_quiz_left(uuid), private.daily_quiz_fill(int), private.daily_quiz_handed_in() from public, anon, authenticated;

create or replace function public.site_flags()
returns json language sql stable security definer set search_path to '' as $$
  select json_build_object(
    'topic_tests', public.topic_tests_visible(),
    'custom_tests', public.custom_tests_visible(),
    'open_access', public.open_access(),
    'discussions', public.discussions_visible(),
    'plans', public.plans_visible(),
    'plans_live', coalesce((select lower(value) = 'true' from public.app_settings where key = 'plans_live'), false),
    'is_admin', public.is_admin(),
    'daily_quiz', public.daily_quiz_visible()
  );
$$;

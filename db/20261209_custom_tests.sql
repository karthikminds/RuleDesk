-- Custom tests: a student picks an exam model (a topic mix), adjusts the
-- questions per topic and minutes, and gets a test drawn at random from the
-- topic sets behind Topic-wise exams. Attempts are stored in public.attempts
-- like every other test and graded by grade_attempt.
-- Hidden from the public menu until app_settings.custom_tests_live = 'true'.

-- 1. Exam models live in code (src/lib/customTests.ts) as RuleDesk practice
--    patterns, worked out from the topic mix of the papers on the site.

insert into public.app_settings (key, value, note) values
  ('custom_tests_live', 'false', 'Show the Custom test tab to everyone (true) or only to admins (false)')
on conflict (key) do nothing;

-- 2. Attempts can belong to a paper, a topic set or a custom test
alter table public.attempts add column if not exists custom_title text;
alter table public.attempts drop constraint if exists attempts_paper_or_topic;
alter table public.attempts add constraint attempts_paper_or_topic
  check (num_nonnulls(paper_id, topic_set, custom_title) = 1);

-- 3. Is the tab live (or is this an admin preview)?
create or replace function public.custom_tests_visible()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'custom_tests_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;
grant execute on function public.custom_tests_visible() to anon, authenticated;

create or replace function public.custom_tests_live()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'custom_tests_live'), false);
$$;
grant execute on function public.custom_tests_live() to anon, authenticated;

-- 4. Start a custom test. p_counts is {"TW-08": 25, ...}. Each topic is capped
--    at 100 and at what is in the bank; the whole test at 200 questions.
--    Questions come in topic order (as in a sectioned paper), random within.
create or replace function public.start_custom_test(p_title text, p_counts jsonb)
returns table (attempt_id uuid, question_id uuid, pos int, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text, set_code text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_title text;
  v_total int := 0;
  v_attempt uuid;
  r record;
  v_n int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.custom_tests_visible() then raise exception 'CUSTOM_TESTS_OFF'; end if;
  if not private.is_premium(v_user) then
    raise exception 'PASS_REQUIRED' using hint = 'Custom tests are part of RuleDesk Pass.';
  end if;
  if p_counts is null or jsonb_typeof(p_counts) <> 'object' then raise exception 'NO_TOPICS'; end if;

  v_title := coalesce(nullif(left(btrim(coalesce(p_title, '')), 80), ''), 'My custom test');

  for r in select s.code, (p_counts ->> s.code) as raw from public.topic_sets s loop
    if r.raw is not null and r.raw ~ '^\d{1,4}$' then
      v_total := v_total + least(r.raw::int, 100);
    end if;
  end loop;
  if v_total < 5 then raise exception 'TOO_FEW'; end if;
  if v_total > 200 then raise exception 'TOO_MANY'; end if;

  insert into public.attempts (user_id, custom_title)
  values (v_user, v_title) returning id into v_attempt;

  for r in select s.code, s.topic_codes, s.sort_order, (p_counts ->> s.code) as raw
             from public.topic_sets s order by s.sort_order loop
    continue when r.raw is null or r.raw !~ '^\d{1,4}$';
    v_n := least(r.raw::int, 100);
    continue when v_n <= 0;
    insert into public.topic_attempt_questions (attempt_id, question_id, pos)
    select v_attempt, x.id,
           coalesce((select max(t.pos) from public.topic_attempt_questions t where t.attempt_id = v_attempt), 0)
             + row_number() over (order by x.rnd)
      from (select q.id, random() as rnd from public.questions q
              join public.papers p on p.id = q.paper_id and p.status = 'published'
             where q.topic_code = any(r.topic_codes) and q.option_a is not null and q.correct is not null
             order by random() limit v_n) x
    on conflict do nothing;
  end loop;

  if not exists (select 1 from public.topic_attempt_questions t where t.attempt_id = v_attempt) then
    raise exception 'NO_QUESTIONS';
  end if;

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         q.topic_code, q.difficulty,
         (select s.code from public.topic_sets s where q.topic_code = any(s.topic_codes) order by s.sort_order limit 1)
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt
   order by t.pos;
end $$;
revoke all on function public.start_custom_test(text, jsonb) from public, anon;
grant execute on function public.start_custom_test(text, jsonb) to authenticated;

-- 5. grade_attempt: custom attempts are graded like topic attempts
--    (their questions are in topic_attempt_questions). Only the declare
--    block, the select into and the branch condition change.
create or replace function public.grade_attempt(p_attempt_id uuid, p_answers jsonb)
 returns table(question_id uuid, q_no integer, chosen character, correct character, is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
 language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_paper uuid;
  v_set text;
  v_custom text;
  v_found boolean := false;
  v_premium boolean;
  v_total int;
  v_score int;
  v_attempted int;
  v_seconds int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  select a.paper_id, a.topic_set, a.custom_title, true, greatest(0, extract(epoch from (now() - a.started_at))::int)
    into v_paper, v_set, v_custom, v_found, v_seconds
    from public.attempts a
   where a.id = p_attempt_id and a.user_id = v_user;

  if not coalesce(v_found, false) then raise exception 'ATTEMPT_NOT_FOUND'; end if;

  v_premium := private.is_premium(v_user);

  if v_set is not null or v_custom is not null then
    if not v_premium then raise exception 'PASS_REQUIRED'; end if;

    insert into public.attempt_answers as aa (attempt_id, question_id, chosen, is_correct)
    select p_attempt_id, q.id,
           nullif(upper(p_answers ->> q.id::text), '')::char(1),
           nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
      from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
     where t.attempt_id = p_attempt_id
    on conflict (attempt_id, question_id) do update
       set chosen = excluded.chosen, is_correct = excluded.is_correct;

    select count(*), count(*) filter (where a2.is_correct), count(*) filter (where a2.chosen is not null)
      into v_total, v_score, v_attempted
      from public.attempt_answers a2
      join public.topic_attempt_questions t on t.attempt_id = a2.attempt_id and t.question_id = a2.question_id
     where a2.attempt_id = p_attempt_id;

    update public.attempts
       set submitted_at = now(), score = v_score, total = v_total,
           attempted = v_attempted, seconds_taken = v_seconds
     where id = p_attempt_id;

    return query
    select q.id, t.pos::int, a3.chosen, q.correct, coalesce(a3.is_correct, false),
           q.explanation,
           case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
           case when v_premium then q.rule_notes else null end,
           case when v_premium then q.similar_example else null end,
           not v_premium
      from public.topic_attempt_questions t
      join public.questions q on q.id = t.question_id
      left join public.attempt_answers a3 on a3.question_id = q.id and a3.attempt_id = p_attempt_id
      left join public.rules r on r.code = q.rule_code
     where t.attempt_id = p_attempt_id
     order by t.pos;
    return;
  end if;

  if not private.can_open_paper(v_user, v_paper) then
    raise exception 'PAPER_NOT_OPEN';
  end if;

  insert into public.attempt_answers as aa (attempt_id, question_id, chosen, is_correct)
  select p_attempt_id, q.id,
         nullif(upper(p_answers ->> q.id::text), '')::char(1),
         nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
    from public.questions q
   where q.paper_id = v_paper
  on conflict (attempt_id, question_id) do update
     set chosen = excluded.chosen, is_correct = excluded.is_correct;

  select count(*), count(*) filter (where a2.is_correct),
         count(*) filter (where a2.chosen is not null)
    into v_total, v_score, v_attempted
    from public.attempt_answers a2
   where a2.attempt_id = p_attempt_id;

  update public.attempts
     set submitted_at = now(), score = v_score, total = v_total,
         attempted = v_attempted, seconds_taken = v_seconds
   where id = p_attempt_id;

  return query
  select q.id, q.q_no, a3.chosen, q.correct, coalesce(a3.is_correct, false),
         q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
         case when v_premium then q.rule_notes else null end,
         case when v_premium then q.similar_example else null end,
         not v_premium
    from public.questions q
    join public.attempt_answers a3
      on a3.question_id = q.id and a3.attempt_id = p_attempt_id
    left join public.rules r on r.code = q.rule_code
   where q.paper_id = v_paper
   order by q.q_no;
end $function$;

-- 6. Dashboard and answer log know about custom tests
create or replace function private.answer_log(p_user uuid)
 returns table(question_id uuid, chosen character, is_correct boolean, answered_at timestamp with time zone, source text)
 language sql stable security definer set search_path to '' as $function$
  select aa.question_id, aa.chosen, coalesce(aa.is_correct, false), a.submitted_at,
         case when a.topic_set is not null then 'topic'
              when a.custom_title is not null then 'custom' else 'paper' end
    from public.attempt_answers aa
    join public.attempts a on a.id = aa.attempt_id
   where a.user_id = p_user and a.submitted_at is not null
  union all
  select ra.question_id, ra.chosen, coalesce(ra.is_correct, false), s.submitted_at, 'revision'
    from public.revision_answers ra
    join public.revision_sessions s on s.id = ra.session_id
   where s.user_id = p_user and s.submitted_at is not null;
$function$;

create or replace function public.my_dashboard()
 returns jsonb language plpgsql stable security definer set search_path to '' as $function$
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
           case when a.topic_set is not null then 'topic'
                when a.custom_title is not null then 'custom' else 'paper' end as kind,
           coalesce(p.title, ts.title, a.custom_title) as title,
           case when p.slug is not null then '/paper/' || p.slug
                when ts.slug is not null then '/topic-tests/' || ts.slug
                when a.custom_title is not null then '/custom-test' end as href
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
end $function$;

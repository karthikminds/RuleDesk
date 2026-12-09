-- Practice mode for topic-wise exams and custom tests.
-- Before a test starts the student picks Practice or Exam mode.
--   Exam mode: as before. No answers reach the browser until the test is submitted.
--   Practice mode: no clock. Each time the student picks an option the browser
--   calls check_practice_answer, which saves that first pick (it can't be changed
--   afterwards) and only then returns the right answer and the explanation.
-- Practice attempts are graded by grade_attempt like any other attempt, so they
-- count on the dashboard, progress and mistake notebook once finished.

-- 1. Mode on each attempt
alter table public.attempts add column if not exists mode text not null default 'exam';
alter table public.attempts drop constraint if exists attempts_mode_check;
alter table public.attempts add constraint attempts_mode_check check (mode in ('exam', 'practice'));

-- 2. Start a topic-wise exam in a mode
drop function if exists public.start_topic_test(text, int);
create or replace function public.start_topic_test(p_set text, p_count int default null, p_mode text default 'exam')
returns table (attempt_id uuid, question_id uuid, pos int, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_codes text[];
  v_n int;
  v_attempt uuid;
  v_mode text := case when lower(coalesce(p_mode, '')) = 'practice' then 'practice' else 'exam' end;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.topic_tests_visible() then raise exception 'TOPIC_TESTS_OFF'; end if;
  if not private.is_premium(v_user) then
    raise exception 'PASS_REQUIRED' using hint = 'Topic-wise exams are part of RuleDesk Pass.';
  end if;
  select s.topic_codes into v_codes from public.topic_sets s where s.code = p_set;
  if v_codes is null then raise exception 'TOPIC_SET_NOT_FOUND'; end if;
  v_n := least(greatest(coalesce(p_count, private.setting_int('topic_test_questions', 25)), 5), 100);

  insert into public.attempts (user_id, topic_set, mode) values (v_user, p_set, v_mode) returning id into v_attempt;

  insert into public.topic_attempt_questions (attempt_id, question_id, pos)
  select v_attempt, x.id, row_number() over ()
    from (select q.id from public.questions q
            join public.papers p on p.id = q.paper_id and p.status = 'published'
           where q.topic_code = any(v_codes) and q.option_a is not null and q.correct is not null
           order by random() limit v_n) x;

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         q.topic_code, q.difficulty
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt
   order by t.pos;
end $$;
revoke all on function public.start_topic_test(text, int, text) from public, anon;
grant execute on function public.start_topic_test(text, int, text) to authenticated;

-- 3. Start a custom test in a mode
drop function if exists public.start_custom_test(text, jsonb);
create or replace function public.start_custom_test(p_title text, p_counts jsonb, p_mode text default 'exam')
returns table (attempt_id uuid, question_id uuid, pos int, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text, set_code text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_title text;
  v_total int := 0;
  v_attempt uuid;
  r record;
  v_n int;
  v_mode text := case when lower(coalesce(p_mode, '')) = 'practice' then 'practice' else 'exam' end;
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

  insert into public.attempts (user_id, custom_title, mode)
  values (v_user, v_title, v_mode) returning id into v_attempt;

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
revoke all on function public.start_custom_test(text, jsonb, text) from public, anon;
grant execute on function public.start_custom_test(text, jsonb, text) to authenticated;

-- 4. Practice mode: check one answer. Saves the first pick for that question
--    (later picks are ignored) and returns the right answer with its explanation.
create or replace function public.check_practice_answer(p_attempt uuid, p_question uuid, p_choice text)
returns table (question_id uuid, chosen character, correct character, is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_choice char(1) := nullif(upper(btrim(coalesce(p_choice, ''))), '')::char(1);
  v_premium boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_choice is null or v_choice not in ('A', 'B', 'C', 'D') then raise exception 'BAD_CHOICE'; end if;

  if not exists (select 1 from public.attempts a
                  where a.id = p_attempt and a.user_id = v_user
                    and a.mode = 'practice' and a.submitted_at is null) then
    raise exception 'NOT_A_PRACTICE_TEST';
  end if;
  if not exists (select 1 from public.topic_attempt_questions t
                  where t.attempt_id = p_attempt and t.question_id = p_question) then
    raise exception 'QUESTION_NOT_IN_TEST';
  end if;

  v_premium := private.is_premium(v_user);
  if not v_premium then raise exception 'PASS_REQUIRED'; end if;

  insert into public.attempt_answers as aa (attempt_id, question_id, chosen, is_correct)
  select p_attempt, q.id, v_choice, v_choice = q.correct
    from public.questions q where q.id = p_question
  on conflict (attempt_id, question_id) do update
     set chosen = excluded.chosen, is_correct = excluded.is_correct
   where aa.chosen is null;

  return query
  select q.id, aa.chosen, q.correct, coalesce(aa.is_correct, false),
         q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
         case when v_premium then q.rule_notes else null end,
         case when v_premium then q.similar_example else null end,
         not v_premium
    from public.questions q
    join public.attempt_answers aa on aa.question_id = q.id and aa.attempt_id = p_attempt
    left join public.rules r on r.code = q.rule_code
   where q.id = p_question;
end $$;
revoke all on function public.check_practice_answer(uuid, uuid, text) from public, anon;
grant execute on function public.check_practice_answer(uuid, uuid, text) to authenticated;

-- 5. Grading: in a practice test the first pick saved by check_practice_answer stands.
create or replace function public.grade_attempt(p_attempt_id uuid, p_answers jsonb)
returns table (question_id uuid, q_no integer, chosen character, correct character, is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql security definer set search_path = '' as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_paper uuid;
  v_set text;
  v_custom text;
  v_mode text;
  v_found boolean := false;
  v_premium boolean;
  v_total int;
  v_score int;
  v_attempted int;
  v_seconds int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  select a.paper_id, a.topic_set, a.custom_title, a.mode, true, greatest(0, extract(epoch from (now() - a.started_at))::int)
    into v_paper, v_set, v_custom, v_mode, v_found, v_seconds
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
       set chosen = excluded.chosen, is_correct = excluded.is_correct
     where v_mode <> 'practice' or aa.chosen is null;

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

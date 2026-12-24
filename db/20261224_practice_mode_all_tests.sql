-- Practice mode for every test: question papers (chapters and the SSC CGL series
-- included) and revision tests now offer Practice or Exam, as topic-wise, mock
-- and chapter tests in the app already did (db/20261209_practice_mode.sql).
-- Tests started without a mode stay Exam tests, so older app versions, old
-- attempts and tests paused before this keep working as they were.
--   Papers: the browser or app inserts the attempt with mode = 'practice'.
--   Revision: start_revision_practice starts one; revision_sessions.test_mode keeps it.

-- 1. Mode on each revision test (revision_sessions.mode already means mistakes, weak, mixed...)
alter table public.revision_sessions add column if not exists test_mode text not null default 'exam'
  constraint revision_sessions_test_mode_check check (test_mode in ('exam', 'practice'));

-- 2. Start a revision test in Practice mode: the same questions start_revision_test would draw
create or replace function public.start_revision_practice(p_mode text, p_count integer default 20, p_topic text default null)
returns table (session_id uuid, question_id uuid, pos integer, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_session uuid;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  for session_id, question_id, pos, question, option_a, option_b, option_c, option_d, topic_code, difficulty in
    select t.session_id, t.question_id, t.pos, t.question, t.option_a, t.option_b, t.option_c, t.option_d, t.topic_code, t.difficulty
      from public.start_revision_test(p_mode, p_count, p_topic) t
  loop
    if v_session is null then
      v_session := start_revision_practice.session_id;
      update public.revision_sessions s set test_mode = 'practice' where s.id = v_session and s.user_id = auth.uid();
    end if;
    return next;
  end loop;
end $$;
revoke all on function public.start_revision_practice(text, integer, text) from public, anon;
grant execute on function public.start_revision_practice(text, integer, text) to authenticated;

-- 3. Check one answer in any practice test. The first pick is saved and stands.
--    p_attempt is the attempt, or the session of a revision test.
create or replace function public.check_practice_answer(p_attempt uuid, p_question uuid, p_choice text)
returns table (question_id uuid, chosen character, correct character, is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_choice char(1) := nullif(upper(btrim(coalesce(p_choice, ''))), '')::char(1);
  v_premium boolean;
  v_kind text;   -- 'attempt' (paper, topic, mock, chapter) or 'revision'
  v_paper uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if v_choice is null or v_choice not in ('A', 'B', 'C', 'D') then raise exception 'BAD_CHOICE'; end if;

  select 'attempt', a.paper_id into v_kind, v_paper from public.attempts a
   where a.id = p_attempt and a.user_id = v_user
     and a.mode = 'practice' and a.submitted_at is null;
  if v_kind is null then
    select 'revision' into v_kind from public.revision_sessions s
     where s.id = p_attempt and s.user_id = v_user
       and s.test_mode = 'practice' and s.submitted_at is null;
  end if;
  if v_kind is null then raise exception 'NOT_A_PRACTICE_TEST'; end if;

  if v_kind = 'revision' then
    perform 1 from public.revision_questions rq where rq.session_id = p_attempt and rq.question_id = p_question;
  elsif v_paper is not null then
    perform 1 from public.questions q where q.id = p_question and q.paper_id = v_paper;
  else
    perform 1 from public.topic_attempt_questions t where t.attempt_id = p_attempt and t.question_id = p_question;
  end if;
  if not found then raise exception 'QUESTION_NOT_IN_TEST'; end if;

  -- The same gates as grade_attempt and grade_revision.
  v_premium := private.is_premium(v_user);
  if v_kind = 'attempt' and v_paper is not null then
    if not private.can_open_paper(v_user, v_paper) then raise exception 'PAPER_NOT_OPEN'; end if;
  elsif v_kind = 'attempt' and not v_premium then
    raise exception 'PASS_REQUIRED';
  end if;

  if v_kind = 'revision' then
    insert into public.revision_answers as ra (session_id, question_id, chosen, is_correct)
    select p_attempt, q.id, v_choice, v_choice = q.correct
      from public.questions q where q.id = p_question
    on conflict (session_id, question_id) do update
       set chosen = excluded.chosen, is_correct = excluded.is_correct
     where ra.chosen is null;

    return query
    select q.id, ra.chosen, q.correct, coalesce(ra.is_correct, false),
           q.explanation,
           case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
           case when v_premium then q.rule_notes else null end,
           case when v_premium then q.similar_example else null end,
           not v_premium
      from public.questions q
      join public.revision_answers ra on ra.question_id = q.id and ra.session_id = p_attempt
      left join public.rules r on r.code = q.rule_code
     where q.id = p_question;
    return;
  end if;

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

-- 4. Grading keeps the first picks of a practice paper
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
     set chosen = excluded.chosen, is_correct = excluded.is_correct
   where v_mode <> 'practice' or aa.chosen is null;

  select count(*), count(*) filter (where a2.is_correct),
         count(*) filter (where a2.chosen is not null)
    into v_total, v_score, v_attempted
    from public.attempt_answers a2
   where a2.attempt_id = p_attempt_id
     -- A question taken off the paper after its pick was checked is not counted.
     and (v_mode <> 'practice'
          or exists (select 1 from public.questions q2 where q2.id = a2.question_id and q2.paper_id = v_paper));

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

-- 5. ... and of a practice revision test
create or replace function public.grade_revision(p_session uuid, p_answers jsonb)
returns table (question_id uuid, q_no int, chosen char(1), correct char(1), is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_started timestamptz;
  v_submitted timestamptz;
  v_mode text;
  v_premium boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  select s.started_at, s.submitted_at, s.test_mode into v_started, v_submitted, v_mode
    from public.revision_sessions s where s.id = p_session and s.user_id = v_user;
  if v_started is null then raise exception 'ATTEMPT_NOT_FOUND'; end if;
  v_premium := private.is_premium(v_user);

  if v_submitted is null then
    insert into public.revision_answers as ra (session_id, question_id, chosen, is_correct)
    select p_session, q.id,
           nullif(upper(p_answers ->> q.id::text), '')::char(1),
           nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
      from public.revision_questions rq join public.questions q on q.id = rq.question_id
     where rq.session_id = p_session
    on conflict (session_id, question_id) do update
       set chosen = excluded.chosen, is_correct = excluded.is_correct
     where v_mode <> 'practice' or ra.chosen is null;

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

-- 6. Pause and resume know the mode of a revision test, and Resume brings back the
--    answers already checked.
create or replace function private.open_test(p_user uuid, p_kind text, p_id uuid)
returns text
language plpgsql
stable
set search_path to ''
as $$
declare v_mode text;
begin
  if p_kind = 'attempt' then
    select coalesce(a.mode, 'exam') into v_mode from public.attempts a
     where a.id = p_id and a.user_id = p_user and a.submitted_at is null;
  elsif p_kind = 'revision' then
    select coalesce(s.test_mode, 'exam') into v_mode from public.revision_sessions s
     where s.id = p_id and s.user_id = p_user and s.submitted_at is null and s.mode <> 'daily';
  end if;
  return v_mode;
end $$;

create or replace function public.resume_test(p_kind text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user uuid := auth.uid();
  v_mode text;
  v_paper uuid;
  v_set text;
  v_custom text;
  v_rev_mode text;
  v_tp public.test_progress;
  v_premium boolean;
  v_questions jsonb;
  v_checked jsonb := '[]'::jsonb;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_mode := private.open_test(v_user, p_kind, p_id);
  if v_mode is null then raise exception 'TEST_NOT_OPEN'; end if;

  select * into v_tp from public.test_progress tp where tp.kind = p_kind and tp.ref_id = p_id and tp.user_id = v_user;
  if v_tp.ref_id is null then raise exception 'NOT_PAUSED'; end if;

  v_premium := private.is_premium(v_user);

  if p_kind = 'attempt' then
    select a.paper_id, a.topic_set, a.custom_title into v_paper, v_set, v_custom
      from public.attempts a where a.id = p_id;

    if v_paper is not null then
      if not private.can_open_paper(v_user, v_paper) then raise exception 'PAPER_NOT_OPEN'; end if;
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'q_no', q.q_no, 'question', q.question,
               'option_a', q.option_a, 'option_b', q.option_b, 'option_c', q.option_c, 'option_d', q.option_d,
               'topic_code', q.topic_code, 'difficulty', q.difficulty) order by q.q_no), '[]'::jsonb)
        into v_questions
        from public.questions q where q.paper_id = v_paper;

      if v_mode = 'practice' then
        select coalesce(jsonb_agg(jsonb_build_object(
                 'question_id', q.id, 'q_no', q.q_no, 'chosen', aa.chosen, 'correct', q.correct,
                 'is_correct', coalesce(aa.is_correct, false), 'explanation', q.explanation,
                 'rule_citation', case when v_premium then coalesce(r.citation, q.rule_reference) end,
                 'rule_notes', case when v_premium then q.rule_notes end,
                 'similar_example', case when v_premium then q.similar_example end,
                 'locked', not v_premium)), '[]'::jsonb)
          into v_checked
          from public.attempt_answers aa
          join public.questions q on q.id = aa.question_id and q.paper_id = v_paper
          left join public.rules r on r.code = q.rule_code
         where aa.attempt_id = p_id and aa.chosen is not null;
      end if;
    else
      if not v_premium then raise exception 'PASS_REQUIRED'; end if;
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', q.id, 'q_no', t.pos, 'question', q.question,
               'option_a', q.option_a, 'option_b', q.option_b, 'option_c', q.option_c, 'option_d', q.option_d,
               'topic_code', q.topic_code, 'difficulty', q.difficulty) order by t.pos), '[]'::jsonb)
        into v_questions
        from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
       where t.attempt_id = p_id;

      if v_mode = 'practice' then
        select coalesce(jsonb_agg(jsonb_build_object(
                 'question_id', q.id, 'q_no', t.pos, 'chosen', aa.chosen, 'correct', q.correct,
                 'is_correct', coalesce(aa.is_correct, false), 'explanation', q.explanation,
                 'rule_citation', case when v_premium then coalesce(r.citation, q.rule_reference) end,
                 'rule_notes', case when v_premium then q.rule_notes end,
                 'similar_example', case when v_premium then q.similar_example end,
                 'locked', not v_premium)), '[]'::jsonb)
          into v_checked
          from public.attempt_answers aa
          join public.topic_attempt_questions t on t.attempt_id = aa.attempt_id and t.question_id = aa.question_id
          join public.questions q on q.id = aa.question_id
          left join public.rules r on r.code = q.rule_code
         where aa.attempt_id = p_id and aa.chosen is not null;
      end if;
    end if;
  else
    select s.mode into v_rev_mode from public.revision_sessions s where s.id = p_id;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', q.id, 'q_no', rq.pos, 'question', q.question,
             'option_a', q.option_a, 'option_b', q.option_b, 'option_c', q.option_c, 'option_d', q.option_d,
             'topic_code', q.topic_code, 'difficulty', q.difficulty) order by rq.pos), '[]'::jsonb)
      into v_questions
      from public.revision_questions rq join public.questions q on q.id = rq.question_id
     where rq.session_id = p_id;

    if v_mode = 'practice' then
      select coalesce(jsonb_agg(jsonb_build_object(
               'question_id', q.id, 'q_no', rq.pos, 'chosen', aa.chosen, 'correct', q.correct,
               'is_correct', coalesce(aa.is_correct, false), 'explanation', q.explanation,
               'rule_citation', case when v_premium then coalesce(r.citation, q.rule_reference) end,
               'rule_notes', case when v_premium then q.rule_notes end,
               'similar_example', case when v_premium then q.similar_example end,
               'locked', not v_premium)), '[]'::jsonb)
        into v_checked
        from public.revision_answers aa
        join public.revision_questions rq on rq.session_id = aa.session_id and rq.question_id = aa.question_id
        join public.questions q on q.id = aa.question_id
        left join public.rules r on r.code = q.rule_code
       where aa.session_id = p_id and aa.chosen is not null;
    end if;
  end if;

  return jsonb_build_object(
    'kind', p_kind, 'id', p_id, 'mode', v_mode,
    'title', coalesce((select p.title from public.papers p where p.id = v_paper),
                      (select ts.title from public.topic_sets ts where ts.code = v_set),
                      v_custom, v_tp.title, 'Revision test'),
    'paper_id', v_paper,
    'paper_slug', (select p.slug from public.papers p where p.id = v_paper),
    'topic_set', v_set, 'custom', v_custom is not null, 'revision_mode', v_rev_mode,
    'seconds_left', v_tp.seconds_left, 'limit_seconds', v_tp.limit_seconds,
    'elapsed_seconds', v_tp.elapsed_seconds, 'current_index', v_tp.current_index,
    'answers', v_tp.answers, 'marked', v_tp.marked, 'visited', v_tp.visited,
    'questions', v_questions, 'checked', v_checked);
end $$;

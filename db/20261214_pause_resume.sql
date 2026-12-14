-- Pause and resume for every test (paper, topic-wise, mock, revision), on the
-- website and in the app. Added Dec 14 2026.
--
-- A test in progress keeps its place in public.test_progress: answers,
-- marked and seen questions, the question on screen, the time left and the
-- time actually spent. The row is written when the student pauses, every few
-- seconds while the test runs, and when the page or app is left, so a closed
-- page or app comes back as a paused test. The clock only counts while the test
-- is on screen and not paused.
--
-- Backward compatible: nothing existing changes shape. Older app builds never
-- write a row, so for them grading works exactly as before. When a test with a
-- row is submitted, a trigger sets seconds_taken from the time actually spent
-- (paused time left out) and removes the row.

create table if not exists public.test_progress (
  kind            text        not null check (kind in ('attempt', 'revision')),
  ref_id          uuid        not null,
  user_id         uuid        not null references auth.users (id) on delete cascade,
  title           text,
  mode            text        not null default 'exam' check (mode in ('exam', 'practice')),
  seconds_left    integer,                       -- null in Practice mode (no clock)
  limit_seconds   integer,
  elapsed_seconds integer     not null default 0, -- time spent with the test on screen
  current_index   integer     not null default 0,
  answers         jsonb       not null default '{}'::jsonb,
  marked          jsonb       not null default '{}'::jsonb,
  visited         jsonb       not null default '{}'::jsonb,
  paused          boolean     not null default true,
  updated_at      timestamptz not null default now(),
  primary key (kind, ref_id)
);

create index if not exists test_progress_user_idx on public.test_progress (user_id, updated_at desc);

alter table public.test_progress enable row level security;
-- No policies: the table is reached only through the functions below.
revoke all on public.test_progress from anon, authenticated;

-- Keep only {"<uuid>": <value>} pairs, at most 300 of them.
create or replace function private.clean_map(p jsonb, p_letters boolean)
returns jsonb
language sql
immutable
set search_path to ''
as $$
  select coalesce(jsonb_object_agg(e.key, case when p_letters then to_jsonb(upper(e.value #>> '{}')) else 'true'::jsonb end), '{}'::jsonb)
    from (select key, value from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) limit 300) e
   where e.key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and (case when p_letters then upper(coalesce(e.value #>> '{}', '')) in ('A', 'B', 'C', 'D')
               else coalesce(e.value #>> '{}', '') = 'true' end)
$$;

-- The owner and state of a test; null when it is not the caller's or is already submitted.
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
    select 'exam' into v_mode from public.revision_sessions s
     where s.id = p_id and s.user_id = p_user and s.submitted_at is null and s.mode <> 'daily';
  end if;
  return v_mode;
end $$;

create or replace function public.save_test_progress(p_kind text, p_id uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user uuid := auth.uid();
  v_mode text;
  v_left int;
  v_limit int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  v_mode := private.open_test(v_user, p_kind, p_id);
  -- Already submitted (or not this student's): nothing to keep.
  if v_mode is null then return; end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' then raise exception 'BAD_STATE'; end if;

  v_limit := least(greatest(coalesce((p_state ->> 'limit_seconds')::numeric, 0), 0), 86400)::int;
  v_left := case when v_mode = 'practice' then null
                 else least(greatest(coalesce((p_state ->> 'seconds_left')::numeric, 0), 0), 86400)::int end;

  insert into public.test_progress as tp
    (kind, ref_id, user_id, title, mode, seconds_left, limit_seconds, elapsed_seconds,
     current_index, answers, marked, visited, paused, updated_at)
  values (
    p_kind, p_id, v_user,
    nullif(left(btrim(coalesce(p_state ->> 'title', '')), 120), ''),
    v_mode, v_left, nullif(v_limit, 0),
    least(greatest(coalesce((p_state ->> 'elapsed_seconds')::numeric, 0), 0), 864000)::int,
    least(greatest(coalesce((p_state ->> 'current_index')::numeric, 0), 0), 1000)::int,
    private.clean_map(p_state -> 'answers', true),
    private.clean_map(p_state -> 'marked', false),
    private.clean_map(p_state -> 'visited', false),
    coalesce((p_state ->> 'paused')::boolean, true),
    now())
  on conflict (kind, ref_id) do update
    set title = coalesce(excluded.title, tp.title), mode = excluded.mode,
        seconds_left = excluded.seconds_left, limit_seconds = coalesce(excluded.limit_seconds, tp.limit_seconds),
        elapsed_seconds = excluded.elapsed_seconds, current_index = excluded.current_index,
        answers = excluded.answers, marked = excluded.marked, visited = excluded.visited,
        paused = excluded.paused, updated_at = now()
    where tp.user_id = v_user;
end $$;

create or replace function public.my_paused_tests()
returns table (kind text, id uuid, title text, mode text, seconds_left integer, limit_seconds integer,
               answered integer, total integer, paper_slug text, topic_set text, custom boolean,
               revision_mode text, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $$
#variable_conflict use_column
declare v_user uuid := auth.uid();
begin
  if v_user is null then return; end if;
  return query
  select tp.kind, tp.ref_id,
         coalesce(p.title, ts.title, a.custom_title, tp.title, 'Revision test'),
         tp.mode, tp.seconds_left, tp.limit_seconds,
         (select count(*)::int from jsonb_object_keys(tp.answers)),
         case
           when a.paper_id is not null then (select count(*)::int from public.questions q where q.paper_id = a.paper_id)
           when a.id is not null then (select count(*)::int from public.topic_attempt_questions t where t.attempt_id = a.id)
           else (select count(*)::int from public.revision_questions rq where rq.session_id = s.id)
         end,
         p.slug, a.topic_set, (a.custom_title is not null), s.mode, tp.updated_at
    from public.test_progress tp
    left join public.attempts a on tp.kind = 'attempt' and a.id = tp.ref_id
    left join public.papers p on p.id = a.paper_id
    left join public.topic_sets ts on ts.code = a.topic_set
    left join public.revision_sessions s on tp.kind = 'revision' and s.id = tp.ref_id
   where tp.user_id = v_user
     and ((a.id is not null and a.user_id = v_user and a.submitted_at is null)
       or (s.id is not null and s.user_id = v_user and s.submitted_at is null))
   order by tp.updated_at desc
   limit 20;
end $$;

-- Everything a test screen needs to carry on: the questions in their order,
-- the saved state and, in Practice mode, the answers already checked.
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

-- "Discard": forget the saved place. The test itself stays unsubmitted, as an
-- abandoned test always has.
create or replace function public.discard_paused_test(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  delete from public.test_progress tp where tp.kind = p_kind and tp.ref_id = p_id and tp.user_id = auth.uid();
end $$;

-- On submit: count only the time the test was on screen, then drop the saved place.
create or replace function private.finish_test_progress()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_kind text := case when tg_table_name = 'attempts' then 'attempt' else 'revision' end;
  v_tp public.test_progress;
begin
  if old.submitted_at is null and new.submitted_at is not null then
    delete from public.test_progress tp where tp.kind = v_kind and tp.ref_id = new.id returning * into v_tp;
    if v_tp.ref_id is not null then
      new.seconds_taken := v_tp.elapsed_seconds
        + case when v_tp.paused then 0
               else least(60, greatest(0, extract(epoch from (now() - v_tp.updated_at))::int)) end;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists finish_test_progress on public.attempts;
create trigger finish_test_progress before update of submitted_at on public.attempts
  for each row execute function private.finish_test_progress();

drop trigger if exists finish_test_progress on public.revision_sessions;
create trigger finish_test_progress before update of submitted_at on public.revision_sessions
  for each row execute function private.finish_test_progress();

revoke all on function public.save_test_progress(text, uuid, jsonb) from public, anon;
revoke all on function public.my_paused_tests() from public, anon;
revoke all on function public.resume_test(text, uuid) from public, anon;
revoke all on function public.discard_paused_test(text, uuid) from public, anon;
grant execute on function public.save_test_progress(text, uuid, jsonb) to authenticated;
grant execute on function public.my_paused_tests() to authenticated;
grant execute on function public.resume_test(text, uuid) to authenticated;
grant execute on function public.discard_paused_test(text, uuid) to authenticated;
revoke all on function private.clean_map(jsonb, boolean) from public, anon, authenticated;
revoke all on function private.open_test(uuid, text, uuid) from public, anon, authenticated;
revoke all on function private.finish_test_progress() from public, anon, authenticated;

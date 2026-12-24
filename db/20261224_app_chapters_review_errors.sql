-- For the RuleDesk app 2.2: chapter tests with Practice mode, reopening past tests, crash reports.
-- New functions and one new table only; the website keeps working as before.

-- 1. A test from one chapter, in practice or exam mode. Questions the student has not answered come first.
create or replace function public.start_chapter_test(p_slug text, p_count integer default 25, p_mode text default 'practice')
returns table(attempt_id uuid, question_id uuid, pos integer, question text, option_a text, option_b text,
              option_c text, option_d text, topic_code text, difficulty text)
language plpgsql security definer set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_paper uuid;
  v_title text;
  v_attempt uuid;
  v_n int := least(greatest(coalesce(p_count, 25), 5), 600);
  v_mode text := case when lower(coalesce(p_mode, '')) = 'exam' then 'exam' else 'practice' end;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not private.is_premium(v_user) then raise exception 'PASS_REQUIRED'; end if;
  select p.id, left(regexp_replace(p.title, '^.*?(Chapter \d+)', '\1'), 120) into v_paper, v_title
    from public.papers p
   where p.slug = p_slug and p.code like 'RD-MCQ-CH%' and p.status = 'published';
  if v_paper is null then raise exception 'CHAPTER_NOT_FOUND'; end if;

  insert into public.attempts (user_id, custom_title, mode) values (v_user, v_title, v_mode) returning id into v_attempt;

  insert into public.topic_attempt_questions (attempt_id, question_id, pos)
  select v_attempt, x.id, row_number() over (order by x.seen, x.r)
    from (select q.id, random() as r,
                 exists (select 1 from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id
                          where a.user_id = v_user and aa.question_id = q.id and aa.chosen is not null) as seen
            from public.questions q
           where q.paper_id = v_paper and q.option_a is not null and q.correct is not null
           order by seen, r limit v_n) x;
  if not found then raise exception 'NO_QUESTIONS'; end if;

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.topic_code, q.difficulty
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt
   order by t.pos;
end $function$;
revoke all on function public.start_chapter_test(text, integer, text) from public, anon;
grant execute on function public.start_chapter_test(text, integer, text) to authenticated;

-- 2. A finished test with the student's answers, the right answers and the explanations. Only ever their own.
create or replace function public.test_review(p_kind text, p_id uuid)
returns table(question_id uuid, q_no integer, question text, option_a text, option_b text, option_c text, option_d text,
              chosen text, correct text, is_correct boolean, explanation text, rule_citation text, rule_notes text,
              similar_example text, locked boolean)
language plpgsql stable security definer set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_premium boolean;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_kind = 'revision' then
    perform 1 from public.revision_sessions s where s.id = p_id and s.user_id = v_user and s.submitted_at is not null;
  else
    perform 1 from public.attempts a where a.id = p_id and a.user_id = v_user and a.submitted_at is not null;
  end if;
  if not found then raise exception 'TEST_NOT_FOUND'; end if;
  v_premium := private.is_premium(v_user);

  return query
  with picked as (
    select rq.question_id as qid, rq.pos::int as place, ra.chosen::text as c, ra.is_correct as ok
      from public.revision_questions rq
      left join public.revision_answers ra on ra.session_id = rq.session_id and ra.question_id = rq.question_id
     where p_kind = 'revision' and rq.session_id = p_id
    union all
    select aa.question_id, t.pos::int, aa.chosen::text, aa.is_correct
      from public.attempt_answers aa
      left join public.topic_attempt_questions t on t.attempt_id = aa.attempt_id and t.question_id = aa.question_id
     where p_kind <> 'revision' and aa.attempt_id = p_id
  )
  select q.id, (row_number() over (order by coalesce(k.place, h.q_no, q.q_no), q.id))::int,
         q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         nullif(btrim(k.c), ''), q.correct::text, coalesce(k.ok, false), q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) end,
         case when v_premium then q.rule_notes end,
         case when v_premium then q.similar_example end,
         not v_premium
    from picked k
    join public.questions q on q.id = k.qid
    left join public.question_holds h on h.question_id = q.id
    left join public.rules r on r.code = q.rule_code
   order by 2;
end $function$;
revoke all on function public.test_review(text, uuid) from public, anon;
grant execute on function public.test_review(text, uuid) to authenticated;

-- 3. Crash reports from the app. No account, name, e-mail or device id is kept.
create table if not exists public.app_errors (
  fingerprint text primary key,
  message text not null,
  stack text,
  screen text,
  app_version text,
  update_id text,
  platform text,
  fatal boolean not null default false,
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;
grant select, delete on public.app_errors to authenticated;
drop policy if exists p_admin_app_errors on public.app_errors;
create policy p_admin_app_errors on public.app_errors for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function private.scrub(p text, p_max integer)
returns text language sql immutable set search_path to ''
as $function$
  select nullif(btrim(left(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
      '[[:alnum:]._%+-]+@[[:alnum:].-]+', '[email]', 'g'),
      '(https?://[^\s?#)]+)[?#][^\s)]*', '\1', 'g'),
      '[A-Za-z0-9_-]{40,}', '[long]', 'g'),
      '[0-9]{9,}', '[number]', 'g'), p_max)), '')
$function$;

create or replace function public.log_app_error(p jsonb)
returns void language plpgsql security definer set search_path to ''
as $function$
declare
  v_msg text := private.scrub(p ->> 'message', 500);
  v_stack text := private.scrub(p ->> 'stack', 4000);
  v_screen text := private.scrub(split_part(coalesce(p ->> 'screen', ''), '?', 1), 80);
  v_ver text := private.scrub(p ->> 'version', 20);
  v_fp text;
begin
  if v_msg is null then return; end if;
  v_fp := md5(concat_ws('|', v_ver, v_screen, left(v_msg, 200), left(v_stack, 300)));
  update public.app_errors e
     set times = least(e.times + 1, 1000000), last_at = now(), fatal = e.fatal or coalesce((p ->> 'fatal') = 'true', false)
   where e.fingerprint = v_fp;
  if found then return; end if;
  -- a flood of made-up reports must not fill the database
  if (select count(*) from public.app_errors where first_at > now() - interval '1 hour') >= 100 then return; end if;
  delete from public.app_errors where last_at < now() - interval '180 days';
  insert into public.app_errors (fingerprint, message, stack, screen, app_version, update_id, platform, fatal)
  values (v_fp, v_msg, v_stack, v_screen, v_ver, private.scrub(p ->> 'update', 36), private.scrub(p ->> 'platform', 40),
          coalesce((p ->> 'fatal') = 'true', false))
  on conflict (fingerprint) do nothing;
end $function$;
revoke all on function public.log_app_error(jsonb) from public;
grant execute on function public.log_app_error(jsonb) to anon, authenticated;

-- 4. A paused test keeps up to 600 answers (was 300; the longest chapter has 507 questions).
create or replace function private.clean_map(p jsonb, p_letters boolean)
returns jsonb language sql immutable set search_path to ''
as $function$
  select coalesce(jsonb_object_agg(e.key, case when p_letters then to_jsonb(upper(e.value #>> '{}')) else 'true'::jsonb end), '{}'::jsonb)
    from (select key, value from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) limit 600) e
   where e.key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and (case when p_letters then upper(coalesce(e.value #>> '{}', '')) in ('A', 'B', 'C', 'D')
               else coalesce(e.value #>> '{}', '') = 'true' end)
$function$;

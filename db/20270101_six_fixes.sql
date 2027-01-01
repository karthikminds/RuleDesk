-- Speed (1 Jan 2027), after the site grew to 96,000 questions.
-- Undo: db/20270101_six_fixes_undo.sql
--
-- 1. Question of the day. It put every question of every paper in order to take
--    the first one, ran past the 8 second limit and held the dashboard up. It now
--    takes one office paper for the day, then one question of that paper: same
--    conditions, same question for everyone, a new one each day.
create or replace function private.daily_question_id(p_day date)
returns uuid
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_open boolean := private.open_access();
  v_paper record;
  v_qid uuid;
begin
  -- Papers in the day's own order, office papers first. A paper with no
  -- question that fits (a written paper) is passed over.
  for v_paper in
    select p.id, p.access = 'free_sample' as free_paper
      from public.papers p
     where p.status = 'published' and p.question_count > 0
     order by (p.focus <> 'office'), md5(p.id::text || p_day::text), p.id
  loop
    select q.id into v_qid
      from public.questions q
     where q.paper_id = v_paper.id
       and q.correct is not null and q.option_a is not null and q.option_b is not null
       and q.explanation is not null
       and (v_open or q.is_free or v_paper.free_paper)
     order by md5(q.id::text || p_day::text), q.id
     limit 1;
    if v_qid is not null then return v_qid; end if;
  end loop;
  return null;
end $$;
revoke all on function private.daily_question_id(date) from public, anon, authenticated;

create or replace function public.daily_question()
returns table(question_id uuid, question text, option_a text, option_b text, option_c text, option_d text, topic_name text, paper_title text, paper_slug text, chosen character, correct character, is_correct boolean, explanation text, rule_citation text)
language plpgsql
stable security definer
set search_path to ''
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_day date := private.ist_day(now());
  v_qid uuid;
  v_chosen char(1);
  v_done boolean := false;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  -- Answered already today: the question that was answered. Else the day's question.
  select ra.question_id, ra.chosen, true into v_qid, v_chosen, v_done
    from public.revision_sessions s
    join public.revision_answers ra on ra.session_id = s.id
   where s.user_id = v_user and s.mode = 'daily' and private.ist_day(s.started_at) = v_day
   limit 1;
  v_done := coalesce(v_done, false);
  if v_qid is null then v_qid := private.daily_question_id(v_day); end if;
  if v_qid is null then return; end if;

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

-- 2. Home page. Everything on it is the same for every visitor, yet each first
--    visit built it again (and searched all the questions for the sample one).
--    The finished answer is now kept, and dropped as soon as a paper, question,
--    organisation, topic test or setting changes.
create table if not exists private.home_cache (
  term text primary key,
  data json not null,
  built_at timestamptz not null default now()
);
revoke all on private.home_cache from public, anon, authenticated;

create or replace function private.home_cache_clear()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  -- Never waits for another change that is clearing it already.
  delete from private.home_cache
   where term in (select c.term from private.home_cache c for update skip locked);
  return null;
end $$;
revoke all on function private.home_cache_clear() from public, anon, authenticated;
create or replace trigger home_cache_clear after insert or update or delete on public.papers
  for each statement execute function private.home_cache_clear();
create or replace trigger home_cache_clear after insert or update or delete on public.questions
  for each statement execute function private.home_cache_clear();
create or replace trigger home_cache_clear after insert or update or delete on public.organisations
  for each statement execute function private.home_cache_clear();
create or replace trigger home_cache_clear after insert or update or delete on public.topic_sets
  for each statement execute function private.home_cache_clear();
create or replace trigger home_cache_clear after insert or update or delete on public.app_settings
  for each statement execute function private.home_cache_clear();

-- What home_data worked out on every call until now, unchanged.
create or replace function private.home_build(p_term text)
returns json
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hit json;
  v_qid uuid;
  v_opts json;
begin
  -- The first usable hit in search_concepts' own order, as the page picks it.
  select json_build_object(
           'question_id', s.question_id, 'paper_code', s.paper_code, 'paper_slug', s.paper_slug,
           'question', s.question, 'correct_text', s.correct_text, 'explanation', s.explanation,
           'topic_name', s.topic_name, 'rule_citation', s.rule_citation, 'locked', s.locked)
    into v_hit
    from public.search_concepts(p_term, 5) with ordinality
         as s(question_id, paper_code, paper_slug, question, correct_text, explanation,
              topic_name, rule_citation, similar_example, locked, rank, ord)
   where coalesce(s.rule_citation, '') <> ''
     and not coalesce(s.locked, false)
     and coalesce(s.correct_text, '') <> ''
   order by s.ord
   limit 1;
  if v_hit is not null then
    v_qid := (v_hit->>'question_id')::uuid;
    select to_json(o) into v_opts from public.question_options(v_qid) o limit 1;
  end if;

  return json_build_object(
    'paperRows', coalesce((select json_agg(json_build_object(
        'code', p.code, 'org_id', p.org_id, 'paper_type', p.paper_type, 'question_count', p.question_count))
      from public.papers p where p.status = 'published'), '[]'::json),
    'orgs', coalesce((select json_agg(json_build_object('id', o.id, 'slug', o.slug, 'name', o.name) order by o.name)
      from public.organisations o), '[]'::json),
    'latest', coalesce((select json_agg(t.j order by t.created_at desc, t.code) from (
        select p.created_at, p.code, json_build_object(
          'id', p.id, 'code', p.code, 'slug', p.slug, 'title', p.title, 'post', p.post, 'org_id', p.org_id,
          'paper_type', p.paper_type, 'question_count', p.question_count, 'duration_min', p.duration_min,
          'organisations', case when o.id is null then null else json_build_object('name', o.name, 'slug', o.slug) end) as j
          from public.papers p left join public.organisations o on o.id = p.org_id
         where p.status = 'published' and p.code not like 'RD-MCQ-CH%'
         order by p.created_at desc, p.code
         limit 5000) t), '[]'::json),
    'setRows', coalesce((select json_agg(json_build_object(
        'code', s.code, 'slug', s.slug, 'title', s.title, 'description', s.description, 'sort_order', s.sort_order)
        order by s.sort_order)
      from public.topic_sets s), '[]'::json),
    'setCounts', coalesce((select json_agg(json_build_object('code', c.code, 'questions', c.questions))
      from public.topic_set_counts() c), '[]'::json),
    'config', (select to_json(c) from public.topic_test_config() c limit 1),
    'hit', v_hit,
    'options', v_opts
  );
end;
$$;
revoke all on function private.home_build(text) from public, anon, authenticated;

create or replace function public.home_data(p_term text)
returns json
language plpgsql
volatile
security definer
set search_path to ''
set lock_timeout to '300ms'
as $$
declare
  v json;
  -- Kept only as a signed-out visitor sees it, and only for the page's own
  -- seven terms (SAMPLE_TERMS in src/app/page.tsx).
  v_keep boolean := auth.uid() is null
    and p_term in ('FR 56', 'casual leave', 'noting', 'GFR', 'RTI', 'CCS conduct', 'LTC');
begin
  if v_keep then
    select c.data into v from private.home_cache c
     where c.term = p_term and c.built_at > now() - interval '6 hours';
    if v is not null then return v; end if;
  end if;
  v := private.home_build(p_term);
  if v_keep then
    begin
      insert into private.home_cache (term, data) values (p_term, v)
      on conflict (term) do update set data = excluded.data, built_at = now();
    exception when others then null; -- not kept this time; the answer is still right
    end;
  end if;
  return v;
end $$;

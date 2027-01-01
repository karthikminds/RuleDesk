-- Undo of db/20270101_six_fixes.sql: the functions as they stood before it.
drop trigger if exists home_cache_clear on public.papers;
drop trigger if exists home_cache_clear on public.questions;
drop trigger if exists home_cache_clear on public.organisations;
drop trigger if exists home_cache_clear on public.topic_sets;
drop trigger if exists home_cache_clear on public.app_settings;

CREATE OR REPLACE FUNCTION public.daily_question()
 RETURNS TABLE(question_id uuid, question text, option_a text, option_b text, option_c text, option_d text, topic_name text, paper_title text, paper_slug text, chosen character, correct character, is_correct boolean, explanation text, rule_citation text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.home_data(p_term text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_hit json;
  v_qid uuid;
  v_opts json;
begin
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
$function$;

drop function if exists private.daily_question_id(date);
drop function if exists private.home_build(text);
drop function if exists private.home_cache_clear();
drop table if exists private.home_cache;

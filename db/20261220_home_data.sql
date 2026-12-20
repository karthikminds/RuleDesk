-- Speed (20 Dec 2026): everything on the home page that is the same for every
-- visitor, in one call instead of eight in three rounds. Security invoker, so
-- what it returns is exactly what the calling visitor's own reads would return.
create or replace function public.home_data(p_term text)
returns json
language plpgsql
stable
security invoker
set search_path to ''
as $$
declare
  v_hit json;
  v_qid uuid;
  v_opts json;
begin
  -- The first usable hit in search_concepts' own order, as the page picked it.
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
         limit 1000) t), '[]'::json),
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
revoke all on function public.home_data(text) from public;
grant execute on function public.home_data(text) to anon, authenticated;

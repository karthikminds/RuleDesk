-- Chapter practice papers, listed on the Concepts page under the concept that
-- most of each chapter's questions belong to. Published chapters only.
create or replace function public.concept_chapters()
returns table (
  code text, slug text, title text, question_count int,
  topic_code text, topic_name text, topic_sort int
)
language sql stable security definer set search_path = '' as $$
  with ch as (
    select p.id, p.code, p.slug, p.title, p.question_count
    from public.papers p
    where p.status = 'published' and p.code like 'RD-MCQ-CH%'
  ), main as (
    select distinct on (q.paper_id) q.paper_id, q.topic_code
    from public.questions q
    join ch on ch.id = q.paper_id
    group by q.paper_id, q.topic_code
    order by q.paper_id, count(*) desc, q.topic_code
  )
  select ch.code, ch.slug, ch.title, coalesce(ch.question_count, 0),
         m.topic_code, t.name, coalesce(t.sort_order, 9999)
  from ch
  left join main m on m.paper_id = ch.id
  left join public.topics t on t.code = m.topic_code
  order by coalesce(t.sort_order, 9999), t.name, ch.code;
$$;
grant execute on function public.concept_chapters() to anon, authenticated;

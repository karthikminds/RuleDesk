-- Dec 18 2026: topic_set_counts took 2-3 s on every home and Topics page
-- (it joined every question to every topic set). Same answer, counted once
-- per topic first: about 30 ms. Applied to the live database on Dec 18.
create or replace function public.topic_set_counts()
returns table(code text, questions bigint)
language sql stable security definer set search_path to ''
as $$
  with qc as (
    select q.topic_code, count(*) as n
      from public.questions q
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where q.option_a is not null and q.correct is not null
     group by q.topic_code)
  select s.code, coalesce(sum(qc.n), 0)::bigint
    from public.topic_sets s
    left join lateral (select distinct unnest(s.topic_codes) as tc) c on true
    left join qc on qc.topic_code = c.tc
   group by s.code;
$$;

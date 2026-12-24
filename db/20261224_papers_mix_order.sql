-- Question papers list: papers of many organisations mixed together (24 Dec 2026).
-- Sorting by year and code put all 53 SSC CGL 2026 shifts at the top of the list.
--
-- papers.mix_order is the place of a published question paper in the mixed list:
--   1. first one paper from every organisation (its newest; a code series such
--      as RD-CGL26-S.. counts as a group of its own), newest years first;
--   2. then the remaining papers, each organisation's spread evenly over the
--      rest of the list, so no organisation fills a stretch of it.
-- It is worked out again by itself whenever a paper is added, removed,
-- published or hidden, or its code, year or organisation changes. Drafts and
-- chapter practice sets have no place (null).
alter table public.papers add column if not exists mix_order integer;
grant select (mix_order) on public.papers to anon, authenticated;
comment on column public.papers.mix_order is 'Place in the mixed question papers list; kept by trigger papers_mix_order. Do not set by hand.';

create or replace function public.refresh_papers_mix_order()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('papers_mix_order'));
  with g as (
    select p.id, p.code, p.exam_year, p.org_id,
           p.org_id::text || regexp_replace(p.code, '[0-9]+$', '') as grp
      from public.papers p
     where p.status = 'published' and p.code not like 'RD-MCQ-CH%'
  ), r as (
    select g.*,
           row_number() over (partition by grp order by exam_year desc nulls last, code desc) as k,
           count(*) over (partition by grp) as n
      from g
  ), s as (
    select r.*,
           row_number() over (partition by org_id, (k > 1) order by (k - 1.5) / greatest(n - 1, 1), code desc) as m,
           count(*) over (partition by org_id, (k > 1)) as c
      from r
  ), o as (
    select id, row_number() over (order by
             (k > 1),
             case when k = 1 then exam_year end desc nulls last,
             case when k > 1 then (m - 0.5) / c end,
             md5(grp), code desc) as place
      from s
  )
  update public.papers p
     set mix_order = o.place
    from public.papers q left join o on o.id = q.id
   where p.id = q.id and p.mix_order is distinct from o.place;
  return null;
end;
$$;
revoke all on function public.refresh_papers_mix_order() from public, anon, authenticated;

drop trigger if exists papers_mix_order on public.papers;
create trigger papers_mix_order
  after insert or delete or update of status, code, org_id, exam_year on public.papers
  for each statement execute function public.refresh_papers_mix_order();

-- First fill: name one of the watched columns without changing it.
update public.papers set status = status where false;

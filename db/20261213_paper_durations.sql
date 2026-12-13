-- 2026-12-13: exam time for every objective paper (applied with execute_sql).
-- Before this, no paper had duration_min, so every paper test fell back to
-- the fixed practice_minutes_default (15 minutes) whatever its length.
-- Old values are kept in papers_duration_backup_20261213 (id, code, duration_min).
--
-- Rule:
--   * Known official times: SSC CGL Tier 1 (incl. RD-CGL26-S*), SSC GD, IB ACIO Tier 1 = 60;
--     SSC CGL Tier 2 Paper I (RD-099) = 135; CGL Tier 2 Statistics (RD-100),
--     SSC Steno (RD-022), RRB JE CBT 2 (RD-105), UPSC ISS Statistics I/II (RD-117/118) = 120;
--     RRB JE CBT 1 and Group D (RD-104, RD-106..109) = 90.
--   * Everything else: about 1 minute a question, rounded up to 5, minimum 10.
--   * Descriptive / skill papers and papers with no questions are left empty;
--     the practice page applies the same per-question rule when it is empty.
create table if not exists public.papers_duration_backup_20261213 as
  select id, code, duration_min from public.papers;
alter table public.papers_duration_backup_20261213 enable row level security;

with qc as (select paper_id, count(*) n from public.questions group by paper_id),
target as (
  select p.id,
    case
      when p.code like 'RD-CGL26-S%' or p.code in ('RD-101','RD-102','RD-103','RD-081','RD-082','RD-078','RD-079','RD-080') then 60
      when p.code = 'RD-099' then 135
      when p.code in ('RD-100','RD-022','RD-105','RD-117','RD-118') then 120
      when p.code in ('RD-104','RD-106','RD-107','RD-108','RD-109') then 90
      else greatest(10, ceil(qc.n / 5.0)::int * 5)
    end as mins
  from public.papers p join qc on qc.paper_id = p.id
  where p.paper_type = 'objective' and qc.n > 0
)
update public.papers p set duration_min = t.mins from target t where t.id = p.id;

-- Undo: update public.papers p set duration_min = b.duration_min
--       from public.papers_duration_backup_20261213 b where b.id = p.id;

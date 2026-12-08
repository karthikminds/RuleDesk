-- NOT APPLIED. Waits for Karthik's yes.
-- Gives the Accounting (05), Civil (14) and Chemistry/Physics (15) topic-wise exams their questions:
-- adds three topics and retags the questions that the Drive topic-wise files place under those
-- headings (55, 97 and 146 questions) from their catch-all tag (DOMAIN / none, or GFR for
-- accounting questions in the Accountant papers). The list of question ids and old tags is in
-- private.tw_retag; the copy kept in private.topic_retag_20261208 is the undo record.
-- 1. Three topics that had no tag yet (from the Drive topic-wise headings 05, 14, 15)
insert into public.topics (code, name, topic_group, sort_order) values
  ('ACCOUNTS',   'Accounting, Budget & Tally',            'Finance',      111),
  ('ENGG-CIVIL', 'Civil, Structural & Estate Engineering', 'Engineering', 66),
  ('SCI-LAB',    'Chemistry, Physics & Lab Sciences',      'Science',      67)
on conflict (code) do nothing;

-- Retag questions that the Drive topic-wise files place under those headings and
-- that were only tagged with a catch-all (DOMAIN / none) or, for accounting, GFR.
-- private.topic_retag_20261208 keeps the old tag of every changed question (undo record).
create table if not exists private.topic_retag_20261208 as select * from private.tw_retag;
update public.questions q
   set topic_code = case r.tf when '05' then 'ACCOUNTS' when '14' then 'ENGG-CIVIL' else 'SCI-LAB' end
  from private.topic_retag_20261208 r
 where r.id = q.id and q.topic_code is not distinct from r.old_topic;
drop table if exists private.tw_stage;
drop table if exists private.tw_retag;


-- Undo of 20261231_topic_sort.sql: every question back to its old topic, the old topic tests back,
-- chapters back to their own questions only. (Set codes TW-18 to TW-25 may be named in students'
-- past tests, so those rows are hidden by emptying them only if no attempt uses them.)
update public.questions q set topic_code = s.old_code
  from private.topic_sort_20261231 s
 where s.question_id = q.id and q.topic_code is distinct from s.old_code;
update public.topic_sets s set topic_codes = b.topic_codes, title = b.title, sort_order = b.sort_order
  from private.topic_sets_backup_20261231 b where b.code = s.code;
update public.topics t set name = b.name, description = b.description
  from private.topics_backup_20261231 b where b.code = t.code;
delete from public.topic_sets s where s.code > 'TW-17'
   and not exists (select 1 from public.attempts a where a.topic_set = s.code);
truncate private.chapter_questions;

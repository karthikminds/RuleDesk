-- Undo of 20270101_topic_recheck.sql: topics and chapter links as they stood on 31 Dec 2026.
update public.questions q set topic_code = r.old_code
  from private.topic_sort_20270101 r
 where r.question_id = q.id and r.new_code <> r.old_code and q.topic_code = r.new_code;
delete from private.chapter_questions;
insert into private.chapter_questions (question_id, chapter_code, main)
select b.question_id, b.chapter_code, b.main from private.chapter_questions_backup_20270101 b
  join public.questions q on q.id = b.question_id;

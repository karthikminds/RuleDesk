-- Master search, second step (Jan 1 2027). The search read each match from
-- public.questions, whose rows are long, so common words ("government",
-- "water") took seconds when the table was not in memory. This keeps a small
-- row per question instead (about 7 MB in all); the two word indexes hang on
-- it, and the question's text stays only in public.questions.
-- Undo: db/20270101_master_search_undo.sql

create table if not exists private.question_find (
  id uuid primary key references public.questions(id) on delete cascade,
  paper_id uuid,
  q_no int,
  v int not null default 0
);
alter table private.question_find enable row level security;
revoke all on private.question_find from public, anon, authenticated;

-- A question's words, read from public.questions. Marked immutable so that an
-- index can be made of them: that holds because the trigger below raises v each
-- time a question's text changes, which makes the index read it again.
create or replace function private.words_of(p_id uuid, p_v int)
returns tsvector language sql immutable parallel safe cost 10000 as $$
  select private.search_words(q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.explanation, q.rule_reference, q.rule_notes, q.similar_example)
    from public.questions q where q.id operator(pg_catalog.=) p_id
$$;
create or replace function private.question_words_of(p_id uuid, p_v int)
returns tsvector language sql immutable parallel safe cost 10000 as $$
  select private.search_words(q.question) from public.questions q where q.id operator(pg_catalog.=) p_id
$$;
revoke all on function private.words_of(uuid, int), private.question_words_of(uuid, int) from public;

create or replace function private.question_find_sync()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  insert into private.question_find (id, paper_id, q_no) values (new.id, new.paper_id, new.q_no)
  on conflict (id) do update set paper_id = excluded.paper_id, q_no = excluded.q_no, v = private.question_find.v + 1;
  return null;
end $$;
revoke all on function private.question_find_sync() from public;
create or replace trigger question_find_sync_new after insert on public.questions
  for each row execute function private.question_find_sync();
create or replace trigger question_find_sync_text after update on public.questions
  for each row when (
    (old.paper_id, old.q_no, old.question, old.option_a, old.option_b, old.option_c, old.option_d, old.explanation, old.rule_reference, old.rule_notes, old.similar_example)
    is distinct from
    (new.paper_id, new.q_no, new.question, new.option_a, new.option_b, new.option_c, new.option_d, new.explanation, new.rule_reference, new.rule_notes, new.similar_example))
  execute function private.question_find_sync();

insert into private.question_find (id, paper_id, q_no) select id, paper_id, q_no from public.questions
on conflict (id) do nothing;

create index if not exists question_find_words_idx on private.question_find using gin (private.words_of(id, v)) with (gin_pending_list_limit = 512);
create index if not exists question_find_question_idx on private.question_find using gin (private.question_words_of(id, v)) with (gin_pending_list_limit = 512);
analyze private.question_find;

-- The same search as before, reading the small rows.
create or replace function public.search_questions(
  p_query text, p_kind text default 'mcq', p_limit int default 20, p_offset int default 0)
returns json language plpgsql stable security definer
set search_path to '' set plan_cache_mode to 'force_custom_plan' set work_mem to '16MB'
-- Always by the word index: reading every row instead works each question's words out again, which takes many seconds.
set enable_seqscan to off set jit to off as $$
declare
  v_q tsquery := private.search_query(p_query);
  v_p tsquery := private.search_query(p_query, 'phrase');
  v_limit int := least(greatest(coalesce(p_limit, 20), 0), 50);
  v_offset int := least(greatest(coalesce(p_offset, 0), 0), 200000);
  v_premium boolean := coalesce(private.is_premium(auth.uid()), false);
  v_loose boolean := false;
  v_total int;
  v_rows json;
begin
  if v_q is null then
    return json_build_object('total', 0, 'loose', false, 'rows', '[]'::json);
  end if;

  for v_try in 1..2 loop
    if p_kind = 'written' then
      with pub as materialized (
        select p.id, p.code, p.slug, p.post, p.exam_year, p.org_id from public.papers p where p.status = 'published'
      ), hit as materialized (
        select d.id, pub.exam_year, pub.code, d.q_no, d.sub_part,
               private.search_words(d.question) @@ v_q as own,
               v_p is not null and private.search_words(d.question) @@ v_p as phrase
          from public.descriptive_questions d join pub on pub.id = d.paper_id
         where private.search_words(d.question, d.core_thesis, d.model_answer, d.rule_reference, d.rule_notes, null, null, null, null) @@ v_q
      ), pg as (
        select * from hit order by phrase desc, own desc, exam_year desc, code desc, q_no, sub_part, id limit v_limit offset v_offset
      )
      select (select count(*) from hit), (
        select json_agg(json_build_object(
          'question_id', d.id, 'paper_code', pub.code, 'paper_slug', pub.slug, 'org', o.name, 'post', pub.post,
          'year', pub.exam_year, 'q_label', d.q_label, 'question', d.question, 'marks', d.marks, 'topic_name', t.name, 'in_answer', not pg.own)
          order by pg.phrase desc, pg.own desc, pg.exam_year desc, pg.code desc, pg.q_no, pg.sub_part, pg.id)
          from pg join public.descriptive_questions d on d.id = pg.id join pub on pub.id = d.paper_id
          left join public.organisations o on o.id = pub.org_id left join public.topics t on t.code = d.topic_code)
        into v_total, v_rows;
    else
      with pub as materialized (
        select p.id, p.code, p.slug, p.post, p.title, p.exam_year, p.org_id, p.code like 'RD-MCQ-CH%' as chapter
          from public.papers p where p.status = 'published'
      ), hit as materialized (
        select f.id, f.paper_id, f.q_no from private.question_find f where private.words_of(f.id, f.v) @@ v_q
      ), own as materialized (
        select f.id from private.question_find f where private.question_words_of(f.id, f.v) @@ v_q
      ), phrase as materialized (
        -- Left out when thousands of questions have the words ("number of"): reading each one again would take too long.
        select own.id from own where v_p is not null and (select count(*) from own) <= 3000
           and private.question_words_of(own.id, 0) @@ v_p
      ), found as materialized (
        -- Best first: the words together in the question, then anywhere in it, then in its options or explanation.
        -- Real papers come before chapter practice, newer papers before older ones.
        select h.id, h.q_no, pub.code, pub.exam_year, pub.chapter,
               case when phrase.id is not null then 0 when own.id is not null then 1 else 2 end as place
          from hit h join pub on pub.id = h.paper_id
          left join own on own.id = h.id left join phrase on phrase.id = h.id
      ), pg as materialized (
        select * from found order by place, chapter, exam_year desc, code desc, q_no limit v_limit offset v_offset
      )
      select (select count(*) from found), (
        select json_agg(json_build_object(
          'question_id', q.id, 'q_no', q.q_no, 'paper_code', pub.code, 'paper_slug', pub.slug, 'chapter', pub.chapter,
          'org', o.name, 'post', case when pub.chapter then pub.title else pub.post end, 'year', pub.exam_year,
          'question', q.question, 'correct', q.correct,
          'correct_text', case q.correct when 'A' then q.option_a when 'B' then q.option_b when 'C' then q.option_c else q.option_d end,
          'options', case when v_premium then json_build_array(q.option_a, q.option_b, q.option_c, q.option_d) end,
          'explanation', q.explanation, 'topic_name', t.name,
          'rule', case when v_premium then coalesce(r.citation, q.rule_reference) end,
          'notes', case when v_premium then q.rule_notes end,
          'similar', case when v_premium then q.similar_example end,
          'locked', not v_premium, 'in_question', pg.place < 2)
          order by pg.place, pg.chapter, pg.exam_year desc, pg.code desc, pg.q_no)
          from pg join public.questions q on q.id = pg.id join pub on pub.id = q.paper_id
          left join public.organisations o on o.id = pub.org_id
          left join public.topics t on t.code = q.topic_code left join public.rules r on r.code = q.rule_code)
        into v_total, v_rows;
    end if;
    exit when v_total > 0 or v_try = 2;
    -- Nothing has the whole words: words that begin with them ("stenog").
    v_q := private.search_query(p_query, 'start');
    v_p := null;
    v_loose := true;
  end loop;

  return json_build_object('total', v_total, 'loose', v_loose and v_total > 0, 'rows', coalesce(v_rows, '[]'::json));
end $$;

-- The first step's indexes, which nothing uses any more.
drop index if exists public.questions_find_idx;
drop index if exists public.questions_find_question_idx;

-- Master search (Jan 1 2027): one search over every published question, used by
-- /search on the website and the Search screen in the app. Papers, vacancies,
-- topic tests and chapters are searched on the page itself, from lists it
-- already has (src/lib/searchWords.ts).
--
-- A word matches as a whole word, in any case, with its plural ("disability"
-- also finds "disabilities"), so NIT never finds "unit" or "community".
-- Every match is counted and can be reached page by page.
-- db/20270101_master_search_speed.sql then moved the two question indexes to a small table.
-- Undo: db/20270101_master_search_undo.sql

-- Joining marks count as spaces: "Group A/B" holds the words Group, A and B.
create or replace function private.search_text(p text)
returns text language sql immutable parallel safe as $$
  select translate(p, '/\-_.,:;''"()[]{}<>&+=*@#%|?!~^`–—‘’“”…·•', rpad('', 60))
$$;

-- A question's own words.
create or replace function private.search_words(p text)
returns tsvector language sql immutable parallel safe as $$
  select to_tsvector('pg_catalog.simple'::regconfig, private.search_text(coalesce(p, '')))
$$;

-- Everything a reader sees with a question: its words, options, explanation and rule.
create or replace function private.search_words(
  q text, a text, b text, c text, d text, e text, r text, n text, s text)
returns tsvector language sql immutable parallel safe as $$
  select to_tsvector('pg_catalog.simple'::regconfig, private.search_text(
    coalesce(q, '') || ' ' || coalesce(a, '') || ' ' || coalesce(b, '') || ' ' || coalesce(c, '') || ' ' ||
    coalesce(d, '') || ' ' || coalesce(e, '') || ' ' || coalesce(r, '') || ' ' || coalesce(n, '') || ' ' || coalesce(s, '')))
$$;

create index if not exists questions_find_idx on public.questions using gin
  (private.search_words(question, option_a, option_b, option_c, option_d, explanation, rule_reference, rule_notes, similar_example));
create index if not exists questions_find_question_idx on public.questions using gin (private.search_words(question));
create index if not exists descriptive_questions_find_idx on public.descriptive_questions using gin
  (private.search_words(question, core_thesis, model_answer, rule_reference, rule_notes, null, null, null, null));

-- A word and its plural or singular.
create or replace function private.search_forms(t text)
returns text[] language sql immutable parallel safe as $$
  select case
    when t !~ '^[a-z]{3,}$' then array[t]
    when t ~ '[^aeiou]y$' then array[t, left(t, -1) || 'ies']
    when t ~ '^.{3,}ies$' then array[t, left(t, -3) || 'y']
    when t ~ '(ss|us|is|x|z|ch|sh)$' then array[t, t || 'es']
    when t ~ '(ss|x|z|ch|sh)es$' then array[t, left(t, -2)]
    when t ~ 's$' then
      case when length(t) > 3 and t not in ('news', 'goods', 'means', 'arms', 'customs', 'works')
        then array[t, left(t, -1)] else array[t] end
    else array[t, t || 's'] end
$$;

-- What was typed, as a query. p_as: 'all' = every word, in any order;
-- 'phrase' = the words one after another (null for a single word);
-- 'start' = words that begin with what was typed.
-- "Words in quotes" and joined words (e-office) always stay together.
create or replace function private.search_query(p text, p_as text default 'all')
returns tsquery language plpgsql immutable set search_path to '' as $$
declare
  v_pieces text[]; v_quoted boolean[]; v_keep text[] := '{}'; v_n int; v_all text[];
  v_piece text; v_t text; v_f text; v_one tsquery; v_word tsquery; v_group tsquery; v_out tsquery;
begin
  select array_agg(w order by i), array_agg(quoted order by i) into v_pieces, v_quoted from (
    select i, m[1] is not null as quoted,
           btrim(regexp_replace(private.search_text(lower(coalesce(m[1], m[2]))), '\s+', ' ', 'g')) as w
      from regexp_matches(left(coalesce(p, ''), 100), '"([^"]+)"|([^\s"]+)', 'g') with ordinality x(m, i)) y
   where w <> '';
  v_n := coalesce(array_length(v_pieces, 1), 0);
  if v_n = 0 then return null; end if;

  -- "disability questions" looks for disability, "what is casual leave" for casual and leave.
  while v_n > 1 and not v_quoted[v_n] and v_pieces[v_n] in ('question', 'questions', 'mcq', 'mcqs', 'paper', 'papers') loop
    v_n := v_n - 1;
  end loop;
  v_pieces := v_pieces[1:v_n];
  if p_as = 'phrase' then
    v_all := string_to_array(array_to_string(v_pieces, ' '), ' ');
    if array_length(v_all, 1) < 2 then return null; end if;
    v_keep := array[array_to_string(v_pieces, ' ')];
  else
    for i in 1..v_n loop
      if v_quoted[i] or v_pieces[i] not in
         ('the', 'of', 'is', 'an', 'to', 'and', 'for', 'are', 'by', 'in', 'on', 'with', 'what', 'which') then
        v_keep := v_keep || v_pieces[i];
      end if;
    end loop;
    if v_keep = '{}' then v_keep := v_pieces; end if;
  end if;

  foreach v_piece in array v_keep loop
    v_group := null;
    foreach v_t in array string_to_array(v_piece, ' ') loop
      v_word := null;
      foreach v_f in array private.search_forms(v_t) loop
        v_one := to_tsquery('pg_catalog.simple'::regconfig,
          quote_literal(v_f) || case when p_as = 'start' and length(v_f) > 2 then ':*' else '' end);
        v_word := case when v_word is null then v_one else v_word operator(pg_catalog.||) v_one end;
      end loop;
      v_group := case when v_group is null then v_word else v_group operator(pg_catalog.<->) v_word end;
    end loop;
    v_out := case when v_out is null then v_group else v_out operator(pg_catalog.&&) v_group end;
  end loop;
  return v_out;
end $$;

-- One page of questions, and how many there are in all. p_kind: 'mcq' or
-- 'written'. The same people see the same things as in search_concepts:
-- answers and explanations for everyone, rule position, notes and options
-- while open access is on or with a Pass. Model answers are never returned.
create or replace function public.search_questions(
  p_query text, p_kind text default 'mcq', p_limit int default 20, p_offset int default 0)
returns json language plpgsql stable security definer
set search_path to '' set plan_cache_mode to 'force_custom_plan' set work_mem to '16MB' as $$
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
        select q.id, q.paper_id, q.q_no from public.questions q
         where private.search_words(q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.explanation, q.rule_reference, q.rule_notes, q.similar_example) @@ v_q
      ), own as materialized (
        select q.id from public.questions q where private.search_words(q.question) @@ v_q
      ), phrase as materialized (
        select q.id from public.questions q
         where v_p is not null and private.search_words(q.question) @@ v_q and private.search_words(q.question) @@ v_p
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
revoke all on function public.search_questions(text, text, int, int) from public;
grant execute on function public.search_questions(text, text, int, int) to anon, authenticated;

-- The website notes what was searched on /search too (never who).
create or replace function public.log_search(p_place text, p_query text, p_results integer)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_q text := lower(regexp_replace(btrim(coalesce(p_query, '')), '\s+', ' ', 'g'));
begin
  if v_q = '' or p_place not in ('papers', 'vacancies', 'concepts', 'search') or p_results is null or p_results < 0 then
    return;
  end if;
  if auth.uid() is not null and public.is_admin() then
    return;
  end if;
  insert into public.search_log (place, query, results)
  values (p_place, left(v_q, 100), least(p_results, 100000));
end $$;

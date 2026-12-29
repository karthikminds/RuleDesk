-- Most asked: the office rules exams ask most, with the exam and year for each, questions that came word for
-- word in more than one exam, points asked in different words, and a fixed 50-question GFR test.
-- Hidden behind app_settings.most_asked_live ('false' = only admins see it).
-- The lists were read and matched by hand and are loaded straight into the database; this public
-- repository never holds them. A paper that is taken off the site drops out of every count by itself.
-- A new paper joins once its exam, rules and points are added to the tables below.
-- Undo: see db/20261229_most_asked_undo.sql

insert into public.app_settings (key, value, note) values
  ('most_asked_live', 'false', 'true = everyone sees Most asked under Topics; false = admins only')
on conflict (key) do nothing;

-- One row for one exam. Sets and double-loaded copies of a paper are one exam; a compilation paper is several.
create table if not exists public.most_asked_exams (
  id int primary key,
  paper_id uuid not null references public.papers(id) on delete cascade,
  org text not null,
  label text not null,
  year int not null
);
-- title is null for a rule that is only the heading of a similar-questions group, not one of the listed rules.
create table if not exists public.most_asked_rules (
  key text primary key,
  book text not null,
  label text not null,
  title text
);
create table if not exists public.most_asked_points (
  id int primary key,
  rule_key text not null references public.most_asked_rules(key) on delete cascade,
  point text not null,
  note text not null default ''
);
-- Questions that came word for word in two or more exams.
create table if not exists public.most_asked_same (
  id int primary key,
  book text not null,
  label text not null,
  note text not null default ''
);
-- exam_id is null for a chapter question. in_practice false keeps a question out of rule practice
-- (an old limit, or an explanation that waits for a correction).
create table if not exists public.most_asked_questions (
  question_id uuid primary key references public.questions(id) on delete cascade,
  exam_id int references public.most_asked_exams(id) on delete set null,
  rule_key text references public.most_asked_rules(key) on delete set null,
  point_id int references public.most_asked_points(id) on delete set null,
  same_id int references public.most_asked_same(id) on delete set null,
  in_practice boolean not null default true
);
create index if not exists most_asked_questions_rule_idx on public.most_asked_questions (rule_key);
-- The questions of a fixed test, in order.
create table if not exists public.most_asked_tests (
  test text not null,
  pos int not null check (pos between 1 and 100),
  question_id uuid not null references public.questions(id) on delete cascade,
  primary key (test, pos),
  unique (test, question_id)
);

-- No direct reads or writes: everything goes through the functions below.
alter table public.most_asked_exams enable row level security;
alter table public.most_asked_rules enable row level security;
alter table public.most_asked_points enable row level security;
alter table public.most_asked_same enable row level security;
alter table public.most_asked_questions enable row level security;
alter table public.most_asked_tests enable row level security;
revoke all on public.most_asked_exams, public.most_asked_rules, public.most_asked_points, public.most_asked_same,
  public.most_asked_questions, public.most_asked_tests from anon, authenticated;

create or replace function public.most_asked_visible()
returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'most_asked_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

-- A question or option as one tidy line, without the "[paper, Q5]" and "a)" some papers carry in front.
create or replace function private.ma_line(p text)
returns text language sql immutable set search_path to '' as $$
  select regexp_replace(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '^\s*\[[^\]]*—\s*Q\d+\]\s*', ''), '\s+', ' ', 'g')), '^[a-dA-D]\)\s*', '');
$$;
-- The same words with other spacing, signs or capitals count as the same.
create or replace function private.ma_norm(p text)
returns text language sql immutable set search_path to '' as $$
  select btrim(regexp_replace(replace(replace(replace(lower(private.ma_line(p)), 'rs.', ''), '₹', ''), 'government', 'govt'), '[^a-z0-9]+', ' ', 'g'));
$$;

-- Everything the Most asked page needs in one read; the same for every visitor.
create or replace function public.most_asked()
returns json language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.most_asked_visible() then return null; end if;
  return (
    with q as materialized (
      select mq.question_id, mq.exam_id, mq.rule_key, mq.point_id, mq.same_id, e.year, e.org,
             private.ma_line(q.question) as text, private.ma_norm(q.question) as norm, q.correct,
             private.ma_line(case q.correct when 'A' then q.option_a when 'B' then q.option_b when 'C' then q.option_c else q.option_d end) as answer,
             q.option_a, q.option_b, q.option_c, q.option_d, p.code, q.q_no
        from public.most_asked_questions mq
        join public.questions q on q.id = mq.question_id and q.correct is not null and q.option_a is not null
        join public.papers p on p.id = q.paper_id and p.status = 'published'
        left join public.most_asked_exams e on e.id = mq.exam_id
    ),
    r as (select x.rule_key, array_agg(distinct x.exam_id) as exams, count(*)::int as n
            from q x where x.exam_id is not null and x.rule_key is not null group by 1),
    c as (select x.rule_key, count(*)::int as n from q x where x.exam_id is null and x.rule_key is not null group by 1),
    pt as (select x.point_id, array_agg(distinct x.exam_id) as exams from q x where x.exam_id is not null and x.point_id is not null group by 1),
    ways as (select distinct on (x.point_id, x.norm) x.point_id, x.norm, x.text, x.answer, x.code, x.q_no
               from q x where x.exam_id is not null and x.point_id is not null order by x.point_id, x.norm, x.code, x.q_no),
    sm as (select x.same_id, array_agg(distinct x.exam_id) as exams from q x where x.exam_id is not null and x.same_id is not null group by 1),
    sq as (select distinct on (x.same_id) x.* from q x where x.exam_id is not null and x.same_id is not null order by x.same_id, x.code, x.q_no)
    select json_build_object(
      'live', coalesce((select lower(value) = 'true' from public.app_settings where key = 'most_asked_live'), false),
      'exams', (select json_agg(json_build_array(e.id, e.org, e.label, e.year, p.slug) order by e.id)
                  from public.most_asked_exams e join public.papers p on p.id = e.paper_id and p.status = 'published'),
      'rules', (select json_agg(json_build_object('key', mr.key, 'book', mr.book, 'label', mr.label, 'title', mr.title,
                         'exams', r.exams, 'questions', r.n, 'chapters', coalesce(c.n, 0),
                         'points', coalesce((select json_agg(json_build_array(mp.point, cardinality(pt.exams), mp.note) order by cardinality(pt.exams) desc, mp.id)
                                               from public.most_asked_points mp join pt on pt.point_id = mp.id where mp.rule_key = mr.key), '[]'::json))
                       order by cardinality(r.exams) desc, r.n desc, mr.key)
                  from public.most_asked_rules mr join r on r.rule_key = mr.key left join c on c.rule_key = mr.key where mr.title is not null),
      'same', (select json_agg(json_build_object('id', ms.id, 'book', ms.book, 'label', ms.label, 'note', ms.note, 'question', sq.text, 'answer', sq.answer,
                         'options', case when char_length(sq.answer) < 40 and sq.answer ~* '\m(above|either|both)\M'
                                         then json_build_array(private.ma_line(sq.option_a), private.ma_line(sq.option_b), private.ma_line(sq.option_c), private.ma_line(sq.option_d)) end,
                         'exams', sm.exams) order by cardinality(sm.exams) desc, ms.id)
                 from public.most_asked_same ms join sm on sm.same_id = ms.id join sq on sq.same_id = ms.id where cardinality(sm.exams) > 1),
      'similar', (select json_agg(json_build_object('id', mp.id, 'book', mr.book, 'label', mr.label, 'point', mp.point, 'note', mp.note, 'exams', pt.exams,
                            'ways', (select json_agg(json_build_array(w.text, w.answer) order by w.code, w.q_no) from ways w where w.point_id = mp.id))
                          order by cardinality(pt.exams) desc, mp.id)
                    from public.most_asked_points mp join pt on pt.point_id = mp.id join public.most_asked_rules mr on mr.key = mp.rule_key
                   where cardinality(pt.exams) >= 3),
      'gfr_questions', (select count(*)::int from public.most_asked_tests t join public.questions q on q.id = t.question_id and q.correct is not null
                          join public.papers p on p.id = q.paper_id and p.status = 'published' where t.test = 'gfr')));
end $$;

-- Starts the GFR test (p_key 'gfr', the same questions for everyone) or practice on one listed rule: up to 25 questions,
-- exam questions first, then chapter questions, never the same wording twice. Returns them without answers.
create or replace function public.start_most_asked_test(p_key text, p_mode text default 'exam')
returns table (attempt_id uuid, question_id uuid, pos integer, question text,
               option_a text, option_b text, option_c text, option_d text, topic_code text, difficulty text)
language plpgsql security definer set search_path to '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_mode text := case when lower(coalesce(p_mode, '')) = 'practice' then 'practice' else 'exam' end;
  v_title text;
  v_ids uuid[];
  v_attempt uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.most_asked_visible() then raise exception 'MOST_ASKED_OFF'; end if;
  if not private.is_premium(v_user) then raise exception 'PASS_REQUIRED'; end if;

  if p_key = 'gfr' then
    v_title := 'Most asked: GFR test';
    select array_agg(q.id order by t.pos) into v_ids
      from public.most_asked_tests t
      join public.questions q on q.id = t.question_id and q.correct is not null
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where t.test = 'gfr';
  else
    select 'Most asked: ' || mr.title into v_title from public.most_asked_rules mr where mr.key = p_key and mr.title is not null;
    if v_title is null then raise exception 'RULE_NOT_FOUND'; end if;
    select array_agg(y.id order by y.chapter, y.rnd) into v_ids from (
      select x.id, x.chapter, x.rnd from (
        select distinct on (private.ma_norm(q.question)) q.id, (mq.exam_id is null) as chapter, random() as rnd
          from public.most_asked_questions mq
          join public.questions q on q.id = mq.question_id and q.correct is not null and q.option_a is not null
          join public.papers p on p.id = q.paper_id and p.status = 'published'
         where mq.rule_key = p_key and mq.in_practice
         order by private.ma_norm(q.question), (mq.exam_id is null), random()) x
       order by x.chapter, x.rnd limit 25) y;
  end if;
  if coalesce(cardinality(v_ids), 0) = 0 then raise exception 'NO_QUESTIONS'; end if;

  insert into public.attempts (user_id, custom_title, mode) values (v_user, v_title, v_mode) returning id into v_attempt;
  insert into public.topic_attempt_questions (attempt_id, question_id, pos)
  select v_attempt, u.id, u.n from unnest(v_ids) with ordinality as u(id, n);

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.topic_code, q.difficulty
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt order by t.pos;
end $$;

-- Name and size of a Most asked test, for its start screen.
create or replace function public.most_asked_test_info(p_key text)
returns json language sql stable security definer set search_path to '' as $$
  select case when not public.most_asked_visible() then null
    when p_key = 'gfr' then json_build_object('title', 'Most asked: GFR test', 'questions',
      (select count(*)::int from public.most_asked_tests t join public.questions q on q.id = t.question_id and q.correct is not null
         join public.papers p on p.id = q.paper_id and p.status = 'published' where t.test = 'gfr'))
    else (select json_build_object('title', 'Most asked: ' || mr.title, 'questions',
      (select least(25, count(distinct private.ma_norm(q.question)))::int from public.most_asked_questions mq
         join public.questions q on q.id = mq.question_id and q.correct is not null and q.option_a is not null
         join public.papers p on p.id = q.paper_id and p.status = 'published' where mq.rule_key = mr.key and mq.in_practice))
      from public.most_asked_rules mr where mr.key = p_key and mr.title is not null) end;
$$;

revoke all on function public.most_asked_visible(), public.most_asked(), public.most_asked_test_info(text),
  public.start_most_asked_test(text, text) from public, anon, authenticated;
grant execute on function public.most_asked_visible(), public.most_asked(), public.most_asked_test_info(text) to anon, authenticated;
grant execute on function public.start_most_asked_test(text, text) to authenticated;
revoke all on function private.ma_line(text), private.ma_norm(text) from public, anon, authenticated;

create or replace function public.site_flags()
returns json language sql stable security definer set search_path to '' as $$
  select json_build_object(
    'topic_tests', public.topic_tests_visible(),
    'custom_tests', public.custom_tests_visible(),
    'open_access', public.open_access(),
    'discussions', public.discussions_visible(),
    'plans', public.plans_visible(),
    'plans_live', coalesce((select lower(value) = 'true' from public.app_settings where key = 'plans_live'), false),
    'is_admin', public.is_admin(),
    'daily_quiz', public.daily_quiz_visible(),
    'most_asked', public.most_asked_visible()
  );
$$;

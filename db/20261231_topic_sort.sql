-- Dec 31 2026: every live question sorted into its own topic, and exam questions linked to their chapter.
--
-- The new topic (and chapter, for office rules, law and Constitution questions) of all 96,410 live
-- questions was worked out outside the database and stored, with the old code, in
-- private.topic_sort_20261231 (question_id, paper_code, q_no, old_code, new_code, chapter_code).
-- That table is also the way back: see 20261231_topic_sort_undo.sql.
-- Exam papers stay whole. A chapter only points at an exam question; nothing is moved or copied.

-- 1. Topics and topic sets as they were.
create table if not exists private.topics_backup_20261231 as select * from public.topics;
create table if not exists private.topic_sets_backup_20261231 as select * from public.topic_sets;

-- 2. New topics.
insert into public.topics (code, name, topic_group, description, sort_order) values
 ('FRSR-PENSION','Pension and retirement benefits','FRSR','CCS (Pension) Rules, commutation, gratuity, NPS and UPS',55),
 ('FRSR-WELFARE','GPF, advances, medical and accommodation','FRSR','GPF, advances, CGHS and CS (MA) Rules, CGEGIS and government accommodation',56),
 ('OL-RULES','Official Language rules','Language','Official Languages Act and Rules, Rajbhasha implementation',121),
 ('QA-ALGEBRA','Algebra, numbers and simplification','Quantitative Aptitude','Number system, simplification, equations, surds, logarithms and trigonometry',141),
 ('QA-GEOM','Geometry and mensuration','Quantitative Aptitude','Lines, triangles, circles, areas and volumes',142),
 ('QA-DI','Data interpretation','Quantitative Aptitude','Tables, bar graphs, pie charts and line graphs',143),
 ('QA-ADV','Higher mathematics','Quantitative Aptitude','Calculus, matrices, differential equations and transforms',144),
 ('GA-HIST','History and culture','General Awareness','Ancient, medieval and modern history, freedom movement, art and culture',21),
 ('GA-GEO','Geography','General Awareness','Physical, Indian and world geography',22),
 ('GA-ENV','Environment and ecology','General Awareness','Ecology, biodiversity, pollution and climate',23),
 ('GA-STATIC','Static general knowledge','General Awareness','Books, awards, sports, days, dances, capitals and firsts',24),
 ('ENGG-METAL','Metallurgy and materials','Engineering','Material properties, heat treatment, alloys and testing',67),
 ('ENGG-CHEM','Chemical engineering','Engineering','Unit operations, process control, reaction engineering',68),
 ('SCI-PHY','Physics','Science','Mechanics, heat, light, sound, electricity, magnetism and modern physics',64),
 ('SCI-CHEM','Chemistry','Science','Physical, organic, inorganic and analytical chemistry',65),
 ('SCI-BIO','Biology and life sciences','Science','Cell biology, human body, plants, animals, genetics and microbiology',66),
 ('MED-RADIO','Radiology and imaging','Medical','X-ray, CT, MRI, ultrasound and radiation safety',59),
 ('MED-AYUSH','Ayurveda, homoeopathy and AYUSH','Medical','Ayurveda, homoeopathy, yoga therapy and other AYUSH systems',59),
 ('LAW-GEN','General law','Law and Regulation','Contract, civil procedure, arbitration, IT Act, motor vehicles and other laws',107),
 ('LIB-SCI','Library and information science','Domain Specific','Classification, cataloguing, reference service, library software and laws of library science',96),
 ('MGMT','Management and HR','Management','Principles of management, HR, organisational behaviour and project management',136),
 ('MARKETING','Marketing, stores and logistics','Management','Marketing, supply chain, inventory and warehousing',137),
 ('RAILWAY','Railway rules and working','Domain Specific','Train working, railway commercial, establishment and organisation',97),
 ('SECURITY','Security and vigilance duties','Safety','Campus and industrial security, CISF and RPF, access control',77),
 ('EDU-TEACH','Teaching and pedagogy','Education','Learning theories, child development, teaching methods and assessment',111),
 ('RESEARCH','Research methodology','Education','Research design, clinical trials, ethics and measurement',112),
 ('SPORTS-PE','Sports and physical education','Domain Specific','Training, rules of games, kinesiology, yoga and sports management',98),
 ('MINING','Mining','Domain Specific','Mining methods, mine ventilation, shafts and mine safety law',99),
 ('AVIATION','Aviation and aerospace','Domain Specific','Aircraft, airports and air navigation',99),
 ('HOSPITALITY','Hostel, catering and hospitality','Domain Specific','Hostel management, food service and housekeeping',99),
 ('PRINT-PACK','Printing and packaging','Domain Specific','Printing processes, paper and packaging technology',99),
 ('MEDIA','Media, video and public relations','Domain Specific','Journalism, video production, mass communication and public relations',126),
 ('ENG-LIT','English literature','English','Authors, works and literary terms',161),
 ('POSTAL','Postal rules','Domain Specific','Post office rules and postal services',99)
on conflict (code) do nothing;

update public.topics set name = 'Travelling allowance and LTC' where code = 'FRSR-TA';
update public.topics set name = 'Laboratory techniques', description = 'Laboratory instruments, glassware, safety and upkeep' where code = 'SCI-LAB';
update public.topics set name = 'Design, art and music', description = 'Elements of design, colour, graphic design and Indian music' where code = 'DESIGN-ART';
update public.topics set name = 'Office procedure', description = 'CSMOP, noting, drafting, files, meetings and secretarial practice' where code = 'OP-PROC';

-- 3. Topic tests. The old codes stay in their sets, so a paper loaded later with one still shows.
update public.topic_sets s set topic_codes = v.codes, title = coalesce(v.title, s.title), sort_order = v.ord
from (values
 ('TW-02', null, 2, array['FRSR-PAY','FRSR-DEPUTE','FRSR-JOINING','FRSR-SERVICE','FRSR-LEAVE','FRSR-TA','FRSR-PENSION','FRSR-WELFARE','CONDUCT','CCA','ESTAB-RESERVE']),
 ('TW-06', null, 6, array['QA-GEN','QA-ARITH','QA-TIMEWORK','QA-ALGEBRA','QA-GEOM','QA-DI','QA-ADV','STAT-PROB','STAT-INFER','STAT-DESC','STAT-REGR','STAT-TIME','STAT-SAMPLE','STAT-ANOVA','STAT-OFFICIAL']),
 ('TW-08', null, 8, array['GA-CONST','GA-CURRENT','GA-HIST','GA-GEO','GA-ENV','GA-STATIC','GA-IR','GEN-STUDIES','GA-SOCIETY','GEN-SECTION']),
 ('TW-11', null, 11, array['HINDI','OL-RULES']),
 ('TW-12', null, 12, array['ENGG-MECH','ENGG-THERMAL','ENGG-FLUID','ENGG-DRAWING','ENGG-METAL','TRADE-WELD','TRADE-MACHINE','TRADE-CARP','TRADE-METRO']),
 ('TW-15', 'Chemistry, Chemical Engineering & Lab Sciences', 15, array['SCI-CHEM','SCI-LAB','ENGG-CHEM']),
 ('TW-16', 'Medical, Nursing, Biology & Life Sciences', 17, array['MED-MEDICINE','MED-SURGERY','MED-OBGY','MED-PAED','MED-PSM','MED-PATH','MED-PHARMA','MED-RADIO','MED-AYUSH','NURSING','PSYCH-CLIN','SCI-BIO','SUB-BIOTECH','SUB-ZOOL','SUB-BOT']),
 ('TW-17', 'Agriculture, Geology, Mining, Media, Design & Others', 25, array['SUB-AGRI','SUB-FOREST','SUB-GEOL','MINING','AVIATION','HOSPITALITY','PRINT-PACK','DESIGN-ART','MEDIA','ENG-LIT','POSTAL','DOMAIN'])
) v(code, title, ord, codes) where s.code = v.code;

insert into public.topic_sets (code, slug, title, sort_order, topic_codes) values
 ('TW-18','physics','Physics',16,array['SCI-PHY']),
 ('TW-19','law','Law: Criminal, Labour, Patents, Consumer & Others',18,array['LAW-GEN','LAW-CRIMINAL','LAW-VIGILANCE','LAW-CONSUMER','LABOUR','IPR','FSSAI','POCSO']),
 ('TW-20','library-science','Library & Information Science',20,array['LIB-SCI']),
 ('TW-21','management','Management, HR, Marketing & Stores',19,array['MGMT','MARKETING']),
 ('TW-22','railway','Railway Rules & Working',22,array['RAILWAY']),
 ('TW-23','security-safety','Security, Fire & Workplace Safety',23,array['SECURITY','SAFETY-FIRE','SAFETY-WORK']),
 ('TW-24','teaching-research','Teaching, Pedagogy & Research',21,array['EDU-TEACH','RESEARCH']),
 ('TW-25','sports','Sports & Physical Education',24,array['SPORTS-PE'])
on conflict (code) do nothing;

-- 4. The questions themselves (46,789 of 96,410 change).
update public.questions q set topic_code = s.new_code
  from private.topic_sort_20261231 s
 where s.question_id = q.id and q.topic_code is distinct from s.new_code;

-- 5. Chapter links. `main` marks one copy where the same question came in more than one exam, and
--    leaves out a question the chapter already has as its own, so a chapter test never asks it twice.
create table if not exists private.chapter_questions (
  question_id uuid primary key references public.questions(id) on delete cascade,
  chapter_code text not null,
  main boolean not null default true);

with t as (
  select q.id, q.paper_id, p.code,
         case when p.code like 'RD-MCQ-CH%' then right(p.code, 4) else s.chapter_code end as ch,
         p.code like 'RD-MCQ-CH%' as own, p.exam_year,
         md5(regexp_replace(lower(q.question || ' ' || (select string_agg(o, ' ' order by o)
              from unnest(array[lower(q.option_a), lower(q.option_b), lower(q.option_c), lower(q.option_d)]) o)), '[^[:alnum:]]+', '', 'g')) as h,
         (coalesce(q.explanation, '') <> '')::int + (coalesce(q.rule_code, q.rule_reference, '') <> '')::int as full_
    from private.topic_sort_20261231 s
    join public.questions q on q.id = s.question_id
    join public.papers p on p.id = q.paper_id
   where s.chapter_code is not null or p.code like 'RD-MCQ-CH%'
), r as (
  select t.*, row_number() over (partition by ch, h order by own desc, full_ desc, exam_year desc nulls last, code, id) as n from t
)
insert into private.chapter_questions (question_id, chapter_code, main)
select id, ch, n = 1 from r where not own
on conflict (question_id) do nothing;
create index if not exists chapter_questions_chapter_idx on private.chapter_questions (chapter_code) where main;

-- 6. A chapter's own questions and the exam questions linked to it.
create or replace function private.chapter_pool(p_chapter text)
returns table(question_id uuid)
language sql stable set search_path to ''
as $function$
  select q.id from public.questions q join public.papers p on p.id = q.paper_id
   where p.code = 'RD-MCQ-' || p_chapter and p.status = 'published' and q.option_a is not null and q.correct is not null
  union all
  select q.id from private.chapter_questions c
    join public.questions q on q.id = c.question_id
    join public.papers p on p.id = q.paper_id and p.status = 'published'
   where c.chapter_code = p_chapter and c.main and q.option_a is not null and q.correct is not null;
$function$;

create or replace function public.concept_chapters()
 returns table(code text, slug text, title text, question_count integer, topic_code text, topic_name text, topic_sort integer)
 language sql
 stable security definer
 set search_path to ''
as $function$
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
  ), exam as (
    select c.chapter_code, count(*)::int as n
      from private.chapter_questions c
      join public.questions q on q.id = c.question_id and q.option_a is not null and q.correct is not null
      join public.papers p on p.id = q.paper_id and p.status = 'published'
     where c.main
     group by c.chapter_code
  )
  select ch.code, ch.slug, ch.title, coalesce(ch.question_count, 0) + coalesce(e.n, 0),
         m.topic_code, t.name, coalesce(t.sort_order, 9999)
  from ch
  left join main m on m.paper_id = ch.id
  left join public.topics t on t.code = m.topic_code
  left join exam e on e.chapter_code = right(ch.code, 4)
  order by coalesce(t.sort_order, 9999), t.name, ch.code;
$function$;

create or replace function public.start_chapter_test(p_slug text, p_count integer default 25, p_mode text default 'practice'::text)
 returns table(attempt_id uuid, question_id uuid, pos integer, question text, option_a text, option_b text, option_c text, option_d text, topic_code text, difficulty text)
 language plpgsql
 security definer
 set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_code text;
  v_title text;
  v_attempt uuid;
  v_n int := least(greatest(coalesce(p_count, 25), 5), 600);
  v_mode text := case when lower(coalesce(p_mode, '')) = 'exam' then 'exam' else 'practice' end;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not private.is_premium(v_user) then raise exception 'PASS_REQUIRED'; end if;
  select right(p.code, 4), left(regexp_replace(p.title, '^.*?(Chapter \d+)', '\1'), 120) into v_code, v_title
    from public.papers p
   where p.slug = p_slug and p.code like 'RD-MCQ-CH%' and p.status = 'published';
  if v_code is null then raise exception 'CHAPTER_NOT_FOUND'; end if;

  insert into public.attempts (user_id, custom_title, mode) values (v_user, v_title, v_mode) returning id into v_attempt;

  -- The chapter's own questions and the exam questions of the chapter; ones not answered yet come first.
  insert into public.topic_attempt_questions (attempt_id, question_id, pos)
  select v_attempt, x.id, row_number() over (order by x.seen, x.r)
    from (select c.question_id as id, random() as r, (s.question_id is not null) as seen
            from private.chapter_pool(v_code) c
            left join (select distinct aa.question_id from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id
                        where a.user_id = v_user and aa.chosen is not null) s on s.question_id = c.question_id
           order by seen, r limit v_n) x;
  if not found then raise exception 'NO_QUESTIONS'; end if;

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d, q.topic_code, q.difficulty
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt
   order by t.pos;
end $function$;

-- 7. For the website's chapter page: how many questions are the chapter's own and how many came in exams.
create or replace function public.chapter_info(p_slug text)
returns json language sql stable security definer set search_path to ''
as $function$
  select json_build_object('own', o.n, 'exam', e.n)
    from public.papers p
    cross join lateral (select count(*)::int n from public.questions q where q.paper_id = p.id and q.option_a is not null and q.correct is not null) o
    cross join lateral (select count(*)::int n from private.chapter_questions c
        join public.questions q on q.id = c.question_id and q.option_a is not null and q.correct is not null
        join public.papers x on x.id = q.paper_id and x.status = 'published'
       where c.chapter_code = right(p.code, 4) and c.main) e
   where p.slug = p_slug and p.code like 'RD-MCQ-CH%' and p.status = 'published';
$function$;
revoke all on function public.chapter_info(text) from public;
grant execute on function public.chapter_info(text) to anon, authenticated;
revoke all on function private.chapter_pool(text) from public;

-- 8. Topic and mock tests pick random questions of a topic without opening every question row
--    (a maths test took about 3 s to start with 96,410 questions; now about 0.2 s).
create index if not exists questions_topic_pick_idx on public.questions (topic_code) include (id, paper_id);
-- Run on its own after a large update, or the counts on the home page turn slow:
-- vacuum (analyze) public.questions;

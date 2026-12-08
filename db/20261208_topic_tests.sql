-- Topic-wise exams: practice tests drawn from already-tagged questions.
-- Hidden from the public menu until app_settings.topic_tests_live = 'true'.

-- 2. Topic sets
create table if not exists public.topic_sets (
  code        text primary key,
  slug        text not null unique,
  title       text not null,
  description text,
  sort_order  int  not null default 100,
  topic_codes text[] not null
);
alter table public.topic_sets enable row level security;
drop policy if exists p_topic_sets_read on public.topic_sets;
create policy p_topic_sets_read on public.topic_sets for select using (true);
grant select on public.topic_sets to anon, authenticated;

insert into public.topic_sets (code, slug, title, sort_order, topic_codes) values
 ('TW-01','gfr-procurement','GFR 2017 & Public Procurement',1,'{GFR}'),
 ('TW-02','ccs-rules','CCS Service, Conduct, CCA, Leave & Pension Rules',2,'{FRSR-PAY,FRSR-DEPUTE,FRSR-JOINING,FRSR-SERVICE,FRSR-LEAVE,FRSR-TA,CONDUCT,CCA,ESTAB-RESERVE}'),
 ('TW-03','rti-office-procedure','RTI Act, Office Procedure & Administration',3,'{RTI,OP-PROC,OP-NOTING,OP-FILES,OP-RECEIPT}'),
 ('TW-04','higher-education','Higher Education, NEP 2020 & University Acts',4,'{HIEDU,SCHOOL-ADMIN}'),
 ('TW-05','accounting-finance','Accounting, Finance, Budget & Tally',5,'{ACCOUNTS,ECON,ECONOMETRICS}'),
 ('TW-06','quantitative-aptitude','Quantitative Aptitude & Mathematics',6,'{QA-GEN,QA-ARITH,QA-TIMEWORK,STAT-PROB,STAT-INFER,STAT-DESC,STAT-REGR,STAT-TIME,STAT-SAMPLE,STAT-ANOVA,STAT-OFFICIAL}'),
 ('TW-07','reasoning','Logical & Analytical Reasoning',7,'{REASON}'),
 ('TW-08','general-knowledge','General Knowledge, Polity, History & Geography',8,'{GA-CONST,GA-CURRENT,GEN-STUDIES,GA-IR,GA-SOCIETY,GEN-SECTION}'),
 ('TW-09','english','General English & Comprehension',9,'{ENG-COMP,ENG-GRAM,ENG-VOCAB,ENG-WRITING,ENG-ESSAY}'),
 ('TW-10','computer','Computer, ICT & MS Office',10,'{COMP,CS-DSA,CS-DBMS,CS-OS,CS-DEV,IT-SUPPORT}'),
 ('TW-11','hindi','Hindi & Rajbhasha',11,'{HINDI}'),
 ('TW-12','mechanical','Mechanical & Production Engineering',12,'{ENGG-MECH,ENGG-THERMAL,ENGG-FLUID,ENGG-DRAWING,TRADE-WELD,TRADE-MACHINE,TRADE-CARP,TRADE-METRO}'),
 ('TW-13','electrical','Electrical & Electronics Engineering',13,'{ENGG-ELEC,ENGG-ECE}'),
 ('TW-14','civil','Civil, Structural & Estate Engineering',14,'{ENGG-CIVIL}'),
 ('TW-15','science-lab','Chemistry, Physics, Chemical & Lab Sciences',15,'{SCI-LAB}'),
 ('TW-16','medical','Medical, Clinical, Nursing & Life Sciences',16,'{MED-MEDICINE,MED-SURGERY,MED-OBGY,MED-PAED,MED-PSM,MED-PATH,MED-PHARMA,NURSING,PSYCH-CLIN,SUB-ZOOL,SUB-BOT,SUB-BIOTECH}'),
 ('TW-17','specialized','Specialized Domains (Agriculture, Forestry, Safety, Law & Others)',17,'{SUB-AGRI,SUB-FOREST,SUB-GEOL,IPR,FSSAI,POCSO,LABOUR,SAFETY-FIRE,SAFETY-WORK,DESIGN-ART}')
on conflict (code) do update set slug=excluded.slug, title=excluded.title, sort_order=excluded.sort_order, topic_codes=excluded.topic_codes;

insert into public.app_settings (key, value, note) values
  ('topic_tests_live', 'false', 'Show the Topic-wise exams tab to everyone (true) or only to admins (false)'),
  ('topic_test_questions', '25', 'Questions in one topic-wise test'),
  ('topic_test_minutes', '25', 'Minutes for one topic-wise test')
on conflict (key) do nothing;

-- 3. Attempts can belong to a paper or to a topic set
alter table public.attempts alter column paper_id drop not null;
alter table public.attempts add column if not exists topic_set text references public.topic_sets(code);
alter table public.attempts drop constraint if exists attempts_paper_or_topic;
alter table public.attempts add constraint attempts_paper_or_topic check ((paper_id is null) <> (topic_set is null));

-- Questions drawn for a topic attempt. Written only by start_topic_test (security definer).
create table if not exists public.topic_attempt_questions (
  attempt_id  uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  pos         int  not null,
  primary key (attempt_id, question_id)
);
alter table public.topic_attempt_questions enable row level security;
drop policy if exists p_taq_read on public.topic_attempt_questions;
create policy p_taq_read on public.topic_attempt_questions for select
  using (exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid()));
grant select on public.topic_attempt_questions to authenticated;

-- 4. Is the tab live (or is this an admin preview)?
create or replace function public.topic_tests_visible()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'topic_tests_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;
grant execute on function public.topic_tests_visible() to anon, authenticated;

-- Published MCQ count per topic set
create or replace function public.topic_set_counts()
returns table (code text, questions bigint)
language sql stable security definer set search_path = '' as $$
  select s.code, count(q.id)
    from public.topic_sets s
    left join public.questions q on q.topic_code = any(s.topic_codes)
         and q.option_a is not null and q.correct is not null
         and exists (select 1 from public.papers p where p.id = q.paper_id and p.status = 'published')
   group by s.code;
$$;
grant execute on function public.topic_set_counts() to anon, authenticated;

-- 5. Start a topic test: draws random published questions, returns them without answers
create or replace function public.start_topic_test(p_set text, p_count int default null)
returns table (attempt_id uuid, question_id uuid, pos int, question text,
               option_a text, option_b text, option_c text, option_d text,
               topic_code text, difficulty text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_codes text[];
  v_n int;
  v_attempt uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.topic_tests_visible() then raise exception 'TOPIC_TESTS_OFF'; end if;
  if not private.is_premium(v_user) then
    raise exception 'PASS_REQUIRED' using hint = 'Topic-wise exams are part of RuleDesk Pass.';
  end if;
  select s.topic_codes into v_codes from public.topic_sets s where s.code = p_set;
  if v_codes is null then raise exception 'TOPIC_SET_NOT_FOUND'; end if;
  v_n := least(greatest(coalesce(p_count, private.setting_int('topic_test_questions', 25)), 5), 100);

  insert into public.attempts (user_id, topic_set) values (v_user, p_set) returning id into v_attempt;

  insert into public.topic_attempt_questions (attempt_id, question_id, pos)
  select v_attempt, x.id, row_number() over ()
    from (select q.id from public.questions q
            join public.papers p on p.id = q.paper_id and p.status = 'published'
           where q.topic_code = any(v_codes) and q.option_a is not null and q.correct is not null
           order by random() limit v_n) x;

  return query
  select v_attempt, q.id, t.pos::int, q.question, q.option_a, q.option_b, q.option_c, q.option_d,
         q.topic_code, q.difficulty
    from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
   where t.attempt_id = v_attempt
   order by t.pos;
end $$;
revoke all on function public.start_topic_test(text, int) from public, anon;
grant execute on function public.start_topic_test(text, int) to authenticated;

-- 6. Grading handles both paper and topic attempts
create or replace function public.grade_attempt(p_attempt_id uuid, p_answers jsonb)
 returns table(question_id uuid, q_no integer, chosen character, correct character, is_correct boolean,
               explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
 language plpgsql security definer set search_path to '' as $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_paper uuid;
  v_set text;
  v_found boolean := false;
  v_premium boolean;
  v_total int;
  v_score int;
  v_attempted int;
  v_seconds int;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;

  select a.paper_id, a.topic_set, true, greatest(0, extract(epoch from (now() - a.started_at))::int)
    into v_paper, v_set, v_found, v_seconds
    from public.attempts a
   where a.id = p_attempt_id and a.user_id = v_user;

  if not coalesce(v_found, false) then raise exception 'ATTEMPT_NOT_FOUND'; end if;

  v_premium := private.is_premium(v_user);

  if v_set is not null then
    if not v_premium then raise exception 'PASS_REQUIRED'; end if;

    insert into public.attempt_answers as aa (attempt_id, question_id, chosen, is_correct)
    select p_attempt_id, q.id,
           nullif(upper(p_answers ->> q.id::text), '')::char(1),
           nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
      from public.topic_attempt_questions t join public.questions q on q.id = t.question_id
     where t.attempt_id = p_attempt_id
    on conflict (attempt_id, question_id) do update
       set chosen = excluded.chosen, is_correct = excluded.is_correct;

    select count(*), count(*) filter (where a2.is_correct), count(*) filter (where a2.chosen is not null)
      into v_total, v_score, v_attempted
      from public.attempt_answers a2
      join public.topic_attempt_questions t on t.attempt_id = a2.attempt_id and t.question_id = a2.question_id
     where a2.attempt_id = p_attempt_id;

    update public.attempts
       set submitted_at = now(), score = v_score, total = v_total,
           attempted = v_attempted, seconds_taken = v_seconds
     where id = p_attempt_id;

    return query
    select q.id, t.pos::int, a3.chosen, q.correct, coalesce(a3.is_correct, false),
           q.explanation,
           case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
           case when v_premium then q.rule_notes else null end,
           case when v_premium then q.similar_example else null end,
           not v_premium
      from public.topic_attempt_questions t
      join public.questions q on q.id = t.question_id
      left join public.attempt_answers a3 on a3.question_id = q.id and a3.attempt_id = p_attempt_id
      left join public.rules r on r.code = q.rule_code
     where t.attempt_id = p_attempt_id
     order by t.pos;
    return;
  end if;

  if not private.can_open_paper(v_user, v_paper) then
    raise exception 'PAPER_NOT_OPEN';
  end if;

  insert into public.attempt_answers as aa (attempt_id, question_id, chosen, is_correct)
  select p_attempt_id, q.id,
         nullif(upper(p_answers ->> q.id::text), '')::char(1),
         nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct
    from public.questions q
   where q.paper_id = v_paper
  on conflict (attempt_id, question_id) do update
     set chosen = excluded.chosen, is_correct = excluded.is_correct;

  select count(*), count(*) filter (where a2.is_correct),
         count(*) filter (where a2.chosen is not null)
    into v_total, v_score, v_attempted
    from public.attempt_answers a2
   where a2.attempt_id = p_attempt_id;

  update public.attempts
     set submitted_at = now(), score = v_score, total = v_total,
         attempted = v_attempted, seconds_taken = v_seconds
   where id = p_attempt_id;

  return query
  select q.id, q.q_no, a3.chosen, q.correct, coalesce(a3.is_correct, false),
         q.explanation,
         case when v_premium then coalesce(r.citation, q.rule_reference) else null end,
         case when v_premium then q.rule_notes else null end,
         case when v_premium then q.similar_example else null end,
         not v_premium
    from public.questions q
    join public.attempt_answers a3
      on a3.question_id = q.id and a3.attempt_id = p_attempt_id
    left join public.rules r on r.code = q.rule_code
   where q.paper_id = v_paper
   order by q.q_no;
end $function$;

-- 7. Live switch and test size, readable by visitors (app_settings is not)
create or replace function public.topic_test_config()
returns table (live boolean, questions int, minutes int)
language sql stable security definer set search_path = '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'topic_tests_live'), false),
         coalesce((select nullif(value,'')::int from public.app_settings where key = 'topic_test_questions'), 25),
         coalesce((select nullif(value,'')::int from public.app_settings where key = 'topic_test_minutes'), 25);
$$;
grant execute on function public.topic_test_config() to anon, authenticated;

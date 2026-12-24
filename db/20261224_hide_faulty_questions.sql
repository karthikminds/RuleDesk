-- 24 December 2026. Karthik: "Yes, fix 1 to 5" (3 = hide the faulty questions, with a backup first).
-- Each question below was read one by one. Reasons:
--   same option twice   two options are the same, so two answers are right
--   unfinished options  "Alternative Option A" and the like were never filled in, or an option gives the answer away
--   figure missing      the question needs a picture that is not there and is not described well enough
--   Hindi text broken   the Hindi letters were damaged when the PDF was read
-- Nothing is deleted. Each question moves to one hidden paper (RD-HOLD); its id stays the same, so
-- past tests, mistakes and saved questions still find it. The backup keeps the full original row.

create table if not exists public.question_holds (
  question_id uuid primary key,
  paper_id uuid not null references public.papers(id),
  paper_code text not null,
  q_no integer not null,
  reason text not null,
  original jsonb not null,
  held_at timestamptz not null default now()
);
alter table public.question_holds enable row level security;
revoke all on public.question_holds from anon, authenticated;
drop policy if exists p_admin_question_holds on public.question_holds;
create policy p_admin_question_holds on public.question_holds for all using (public.is_admin()) with check (public.is_admin());
comment on table public.question_holds is 'Backup of questions hidden from students. To put one back: set its paper_id and q_no (and is_free) from here, recount the paper, delete the row here.';

insert into public.papers (code, slug, org_id, title, post, exam_year, access, status, language)
select 'RD-HOLD', 'questions-under-correction', p.org_id, 'Question under correction', 'Question under correction', 2026, 'premium', 'hidden', 'English'
  from public.papers p where p.code = 'RD-022'
on conflict (code) do nothing;

insert into public.question_holds (question_id, paper_id, paper_code, q_no, reason, original)
select q.id, p.id, p.code, q.q_no, g.reason, to_jsonb(q)
  from (values
    ('figure missing', '010:100 015:25/28 020:60/69 026:2 030:4/12 031:18 040:31/32 049:81/82/90/93/94/99/100 050:59/60/61/62/69/70/71/72/75 051:42/45/52/54/55/56/58/59/60 052:9/54/55/56/58/59/60/61/64/65/66/74/75 054:76/77 058:7 059:7 060:7 061:7 062:7 084:11 101:10 102:8/16/25 103:10 105:52 113:87 120:115 125:95 126:95 127:95 165:12 222:3 233:34/55 248:173/174/175 261:59/60/62/63'),
    ('unfinished options', '022:104/111/189/190/196/198/199 051:47 077:51 078:47 079:28 109:1 209:69/100 219:59/66/69/70/71/73/75/86/88/91/96'),
    ('same option twice', '022:126/159/162 030:196 053:59 073:52 163:51 164:12 205:9 206:18 210:91 227:65 245:50 276:41 302:89 CGL26-S20:82 CGL26-S21:23 CGL26-S51:78'),
    ('Hindi text broken', '031:92/94/96/97/98/99 032:94/98/99 033:93/94 035:19/47/57 036:13/36/55/60/62/64/68 037:65/67/68 038:61/64/66 040:62/66/67/69 119:101/103/106/110/111/112/114/116/119 182:9 186:5/6/7 192:12/15 195:7/10/12 196:5 197:25/26/27/28 198:12/13/15 199:9/10/11 200:5/6/7 201:9/10 202:10 205:10/14/15 206:5/6/7 248:92/98/99/269/270')
  ) as g(reason, list)
  cross join lateral unnest(string_to_array(g.list, ' ')) as e(entry)
  cross join lateral unnest(string_to_array(split_part(e.entry, ':', 2), '/')) as n(no)
  join public.papers p on p.code = 'RD-' || split_part(e.entry, ':', 1) and p.status = 'published'
  join public.questions q on q.paper_id = p.id and q.q_no = n.no::int
on conflict (question_id) do nothing;

update public.questions q
   set paper_id = (select id from public.papers where code = 'RD-HOLD'),
       q_no = n.q_no, is_free = false
  from (select h.question_id,
               (select coalesce(max(x.q_no), 0) from public.questions x join public.papers hp on hp.id = x.paper_id where hp.code = 'RD-HOLD')
               + row_number() over (order by h.paper_code, h.q_no) as q_no
          from public.question_holds h join public.questions q2 on q2.id = h.question_id
         where q2.paper_id = h.paper_id) n
 where q.id = n.question_id;

-- the count trigger only recounts the paper a question moves to
update public.papers p
   set question_count = (select count(*) from public.questions q where q.paper_id = p.id), updated_at = now()
 where p.id in (select paper_id from public.question_holds);

-- stop, and undo everything above, unless the numbers are right
do $$
declare v_holds int; v_moved int; v_left int; v_bad int;
begin
  select count(*) into v_holds from public.question_holds;
  select count(*) into v_moved from public.questions q join public.papers p on p.id = q.paper_id where p.code = 'RD-HOLD';
  select count(*) into v_left from public.question_holds h join public.questions q on q.id = h.question_id and q.paper_id = h.paper_id;
  select count(*) into v_bad from public.papers p
   where p.id in (select paper_id from public.question_holds)
     and (p.question_count = 0 or p.question_count <> (select count(*) from public.questions q where q.paper_id = p.id));
  if v_holds <> 199 or v_moved <> 199 or v_left <> 0 or v_bad <> 0 then
    raise exception 'numbers do not match: holds %, moved %, left %, bad counts %', v_holds, v_moved, v_left, v_bad;
  end if;
end $$;

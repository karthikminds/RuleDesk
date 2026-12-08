-- Trial run: open every published paper to every visitor, with one switch.
--
-- app_settings.open_access = 'true'  -> no sign-in wall, no free quota, no Pass:
--   answers, rule positions, similar examples and model answers are served to
--   anyone, signed in or not.
-- app_settings.open_access = 'false' -> the original gating comes back exactly:
--   3 free papers for a signed-in account, Pass for the rest.
--
-- The column-level protection is unchanged. `correct`, `rule_reference`,
-- `rule_notes`, `model_answer` and the rest stay revoked from anon and
-- authenticated; they still only leave the database through grade_attempt(),
-- grade_open(), search_concepts() and descriptive_paper().

insert into public.app_settings (key, value, note) values
  ('open_access', 'true',
   'Trial run switch. true = every visitor opens every published paper with all answers, rule positions and model answers, no sign-in, quota or Pass. false = free quota and RuleDesk Pass gating are back on.')
on conflict (key) do update set value = excluded.value, note = excluded.note;

create or replace function private.open_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select lower(value) = 'true' from public.app_settings where key = 'open_access'),
    false);
$$;

-- app_settings is readable only by admins, so the site asks through this.
create or replace function public.open_access()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.open_access();
$$;
revoke all on function public.open_access() from public;
grant execute on function public.open_access() to anon, authenticated;

-- During the trial everyone counts as a Pass holder. This one change carries
-- through can_open_paper(), enforce_free_quota(), grade_attempt() and
-- search_concepts(), which all ask private.is_premium().
create or replace function private.is_premium(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.open_access()
      or exists (select 1 from public.subscriptions s
                  where s.user_id = p_user and s.status = 'active' and s.expires_at > now());
$$;

-- Row access for visitors who are not signed in: a published paper is open to
-- all while the switch is on. Only the granted columns are readable anyway.
create or replace function public.paper_is_open(p_paper uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.open_access()
     and exists (select 1 from public.papers p
                  where p.id = p_paper and p.status = 'published');
$$;
revoke all on function public.paper_is_open(uuid) from public;
grant execute on function public.paper_is_open(uuid) to anon, authenticated;

drop policy if exists p_questions_read on public.questions;
create policy p_questions_read on public.questions for select using (
  is_free or public.is_admin() or public.paper_is_open(paper_id)
  or (auth.uid() is not null and public.can_open_paper(paper_id)));

drop policy if exists p_descriptive_read on public.descriptive_questions;
create policy p_descriptive_read on public.descriptive_questions for select using (
  is_free or public.is_admin() or public.paper_is_open(paper_id)
  or (auth.uid() is not null and public.can_open_paper(paper_id)));

-- Model answers for a signed-out reader during the trial.
create or replace function public.descriptive_paper(p_paper uuid)
 returns table(id uuid, q_no integer, sub_part text, q_label text, question text, marks integer, word_limit integer, topic_code text, topic_name text, core_thesis text, model_answer text, rule_citation text, rule_notes text, locked boolean)
 language plpgsql security definer set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_unlocked boolean;
begin
  if not exists (
    select 1 from papers p
    where p.id = p_paper and (p.status = 'published' or public.is_admin())
  ) then
    raise exception 'paper not available';
  end if;

  v_unlocked := public.is_admin()
                or private.open_access()
                or (auth.uid() is not null and public.can_open_paper(p_paper));

  return query
  select d.id, d.q_no, d.sub_part, d.q_label, d.question,
         d.marks, d.word_limit, d.topic_code, t.name,
         case when v_unlocked or d.is_free then d.core_thesis end,
         case when v_unlocked or d.is_free then d.model_answer end,
         -- a linked reusable rule wins over the per-question text, matching
         -- grade_attempt() and search_concepts()
         case when v_unlocked or d.is_free
              then coalesce(r.citation, d.rule_reference) end,
         case when v_unlocked or d.is_free then d.rule_notes end,
         not (v_unlocked or d.is_free)
  from descriptive_questions d
  left join topics t on t.code = d.topic_code
  left join rules  r on r.code = d.rule_code
  where d.paper_id = p_paper
  order by d.q_no, d.sub_part;
end $function$;

-- Grading for a visitor who is not signed in. Nothing is stored, so there is
-- no attempt history; signing in still keeps one through grade_attempt().
-- Refuses outright when the switch is off.
create or replace function public.grade_open(p_paper uuid, p_answers jsonb)
returns table(question_id uuid, q_no integer, chosen character, correct character, is_correct boolean, explanation text, rule_citation text, rule_notes text, similar_example text, locked boolean)
language plpgsql stable security definer set search_path = ''
as $function$
#variable_conflict use_column
begin
  if not private.open_access() then raise exception 'NOT_SIGNED_IN'; end if;
  if not exists (select 1 from public.papers p
                  where p.id = p_paper and p.status = 'published') then
    raise exception 'PAPER_NOT_OPEN';
  end if;

  return query
  select q.id, q.q_no,
         nullif(upper(p_answers ->> q.id::text), '')::char(1),
         q.correct,
         coalesce(nullif(upper(p_answers ->> q.id::text), '')::char(1) = q.correct, false),
         q.explanation,
         coalesce(r.citation, q.rule_reference),
         q.rule_notes,
         q.similar_example,
         false
    from public.questions q
    left join public.rules r on r.code = q.rule_code
   where q.paper_id = p_paper
   order by q.q_no;
end $function$;
revoke all on function public.grade_open(uuid, jsonb) from public;
grant execute on function public.grade_open(uuid, jsonb) to anon, authenticated;

-- Feedback from trial users. Anyone may write, signed in or not; only admins read.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  page text check (page is null or char_length(page) <= 300),
  message text not null check (char_length(btrim(message)) between 3 and 4000),
  contact text check (contact is null or char_length(contact) <= 200)
);

alter table public.feedback enable row level security;

revoke all on public.feedback from anon, authenticated;
grant insert (user_id, page, message, contact) on public.feedback to anon, authenticated;
grant select on public.feedback to authenticated;

create policy p_feedback_insert on public.feedback for insert
  with check (user_id is null or user_id = auth.uid());

create policy p_feedback_admin_read on public.feedback for select
  using (public.is_admin());

-- Later the same day (migration trial_signin_for_tests): practice tests
-- need sign-in, so the signed-out grader above is dropped, and admins can
-- read every attempt for the usage view on /admin.
drop function if exists public.grade_open(uuid, jsonb);
create policy p_attempts_admin_read on public.attempts
  for select using (public.is_admin());

-- Migration trial_signin_for_model_answers: descriptive_paper() returns the
-- core thesis, model answer and rule position only to a signed-in reader
-- (v_signed := auth.uid() is not null), free samples included. See the
-- function in the database for the full body.

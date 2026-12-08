-- Visitor uploads of recruitment question papers ("Support us").
--
-- A signed-in visitor uploads a PDF or picture to the private `paper-uploads`
-- bucket and files a row in `paper_submissions`. An admin approves or rejects it
-- on /admin. Approval adds a free `contributor_week` subscription, so the reward
-- runs through the same private.is_premium() check as a paid Pass and still
-- means something once the trial switch is off. Nothing here touches papers or
-- questions: an upload never enters the question bank on its own.

-- Close a hole found while building this: signed-in users could update every
-- column of their own profile, is_admin included. The site never edits
-- profiles from the browser, so only full_name stays editable.
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- The reward plan. Inactive, so it never shows on the Pass page for sale.
insert into public.plans (code, name, price_paise, days, is_active, sort_order)
values ('contributor_week', 'Contributor week (uploaded a paper)', 0, 7, false, 900)
on conflict (code) do nothing;

do $$ begin
  create type public.submission_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.paper_submissions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  organisation    text not null check (char_length(organisation) between 2 and 200),
  post            text not null check (char_length(post) between 2 and 200),
  exam_year       int  not null check (exam_year between 1980 and 2100),
  note            text check (char_length(note) <= 1000),
  file_path       text not null unique,
  file_name       text not null check (char_length(file_name) <= 300),
  file_size       int  not null check (file_size > 0 and file_size <= 15728640),
  mime_type       text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  status          public.submission_status not null default 'pending',
  review_note     text,
  reviewed_at     timestamptz,
  reviewed_by     uuid references auth.users(id),
  subscription_id uuid references public.subscriptions(id),
  created_at      timestamptz not null default now()
);
create index if not exists paper_submissions_user_idx on public.paper_submissions (user_id, created_at desc);
create index if not exists paper_submissions_status_idx on public.paper_submissions (status, created_at desc);

alter table public.paper_submissions enable row level security;

revoke all on public.paper_submissions from anon, authenticated;
grant select on public.paper_submissions to authenticated;
grant insert (organisation, post, exam_year, note, file_path, file_name, file_size, mime_type)
  on public.paper_submissions to authenticated;

drop policy if exists p_sub_insert on public.paper_submissions;
create policy p_sub_insert on public.paper_submissions
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists p_sub_read on public.paper_submissions;
create policy p_sub_read on public.paper_submissions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Each row must point at a file the same user really uploaded, and one user
-- cannot flood the queue.
create or replace function private.check_paper_submission()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.file_path not like auth.uid()::text || '/%' then
    raise exception 'file must be in your own upload folder';
  end if;
  if not exists (select 1 from storage.objects o
                  where o.bucket_id = 'paper-uploads' and o.name = new.file_path
                    and o.owner_id = auth.uid()::text) then
    raise exception 'uploaded file not found';
  end if;
  if (select count(*) from public.paper_submissions s
       where s.user_id = new.user_id and s.status = 'pending') >= 10 then
    raise exception 'You already have 10 uploads waiting for review. Please wait until they are checked.';
  end if;
  if (select count(*) from public.paper_submissions s
       where s.user_id = new.user_id and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Upload limit reached for today. Please try again tomorrow.';
  end if;
  return new;
end $$;

drop trigger if exists trg_check_paper_submission on public.paper_submissions;
create trigger trg_check_paper_submission
  before insert on public.paper_submissions
  for each row execute function private.check_paper_submission();

-- Admin decision. Approval adds 7 days of access, starting now or when the
-- user's current access ends, whichever is later.
create or replace function public.review_paper_submission(
  p_id uuid, p_approve boolean, p_note text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_sub     public.paper_submissions;
  v_start   timestamptz;
  v_expires timestamptz;
  v_sub_id  uuid;
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;

  select * into v_sub from public.paper_submissions where id = p_id for update;
  if not found then raise exception 'submission not found'; end if;
  if v_sub.status <> 'pending' then
    raise exception 'this upload was already %', v_sub.status;
  end if;

  if p_approve then
    select greatest(now(), coalesce(max(s.expires_at), now())) into v_start
      from public.subscriptions s
     where s.user_id = v_sub.user_id and s.status = 'active' and s.expires_at > now();
    v_expires := v_start + interval '7 days';

    insert into public.subscriptions (user_id, plan_code, status, starts_at, expires_at, amount_paise)
    values (v_sub.user_id, 'contributor_week', 'active', v_start, v_expires, 0)
    returning id into v_sub_id;

    update public.paper_submissions
       set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(),
           review_note = nullif(trim(p_note), ''), subscription_id = v_sub_id
     where id = p_id;
    return json_build_object('status', 'approved', 'access_until', v_expires);
  else
    update public.paper_submissions
       set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(),
           review_note = nullif(trim(p_note), '')
     where id = p_id;
    return json_build_object('status', 'rejected');
  end if;
end $$;

revoke all on function public.review_paper_submission(uuid, boolean, text) from public, anon;
grant execute on function public.review_paper_submission(uuid, boolean, text) to authenticated;

-- Private storage for the uploaded files, one folder per user.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('paper-uploads', 'paper-uploads', false, 15728640,
        array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users upload papers to own folder" on storage.objects;
create policy "Users upload papers to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'paper-uploads'
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users and admins read paper uploads" on storage.objects;
create policy "Users and admins read paper uploads" on storage.objects
  for select to authenticated
  using (bucket_id = 'paper-uploads'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

drop policy if exists "Admins delete paper uploads" on storage.objects;
create policy "Admins delete paper uploads" on storage.objects
  for delete to authenticated
  using (bucket_id = 'paper-uploads' and public.is_admin());

-- Discussion board (/discuss): aspirants start a discussion on a subject or on
-- one question, and others reply. Reading and posting both need an
-- account. Hidden from the public menu until app_settings.discussions_live =
-- 'true'; until then only admins see it, as a preview.
--
-- Every write goes through the security definer functions below, never through
-- the tables, so the rules sit in one place: who may post, how often, the
-- author name shown (taken from the profile, never typed by the poster),
-- reports and moderation.

insert into public.app_settings (key, value, note) values
  ('discussions_live', 'false', 'Show the Discussion board to everyone (true) or only to admins (false)')
on conflict (key) do nothing;

do $$ begin
  create type public.post_status as enum ('visible', 'hidden', 'deleted');
exception when duplicate_object then null; end $$;

-- 1. Tables ------------------------------------------------------------------

create table if not exists public.discussion_threads (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  author_name      text not null,
  author_is_team   boolean not null default false,
  title            text not null check (char_length(title) between 8 and 150),
  body             text not null check (char_length(body) between 10 and 5000),
  topic            text not null default 'GENERAL',   -- a topic_sets code, 'EXAMS' or 'GENERAL'
  question_id      uuid references public.questions(id) on delete set null,
  status           public.post_status not null default 'visible',
  reply_count      int not null default 0,
  created_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
create index if not exists discussion_threads_activity on public.discussion_threads (status, last_activity_at desc);
create index if not exists discussion_threads_topic on public.discussion_threads (topic, last_activity_at desc);
create index if not exists discussion_threads_question on public.discussion_threads (question_id);
create index if not exists discussion_threads_user on public.discussion_threads (user_id, created_at desc);

create table if not exists public.discussion_replies (
  id             uuid primary key default gen_random_uuid(),
  thread_id      uuid not null references public.discussion_threads(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade,
  author_name    text not null,
  author_is_team boolean not null default false,
  body           text not null check (char_length(body) between 2 and 5000),
  status         public.post_status not null default 'visible',
  created_at     timestamptz not null default now()
);
create index if not exists discussion_replies_thread on public.discussion_replies (thread_id, created_at);
create index if not exists discussion_replies_user on public.discussion_replies (user_id, created_at desc);

create table if not exists public.discussion_reports (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid references public.discussion_threads(id) on delete cascade,
  reply_id   uuid references public.discussion_replies(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  reason     text check (char_length(reason) <= 300),
  resolved   boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(thread_id, reply_id) = 1)
);
create unique index if not exists discussion_reports_once
  on public.discussion_reports (user_id, coalesce(thread_id, reply_id));

create table if not exists public.discussion_blocked_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.discussion_threads enable row level security;
alter table public.discussion_replies enable row level security;
alter table public.discussion_reports enable row level security;
alter table public.discussion_blocked_users enable row level security;

-- Nobody writes to these tables directly; the functions below do.
revoke insert, update, delete on public.discussion_threads, public.discussion_replies,
  public.discussion_reports, public.discussion_blocked_users from anon, authenticated;
grant select on public.discussion_threads, public.discussion_replies to anon, authenticated;
grant select on public.discussion_reports, public.discussion_blocked_users to authenticated;

-- 2. Is the board live (or is this an admin preview)? ------------------------

create or replace function public.discussions_live()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'discussions_live'), false);
$$;

create or replace function public.discussions_visible()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.discussions_live() or public.is_admin();
$$;
grant execute on function public.discussions_live(), public.discussions_visible() to anon, authenticated;

drop policy if exists p_dthreads_read on public.discussion_threads;
create policy p_dthreads_read on public.discussion_threads for select
  using ((status = 'visible' and public.discussions_visible()) or public.is_admin());

drop policy if exists p_dreplies_read on public.discussion_replies;
create policy p_dreplies_read on public.discussion_replies for select
  using ((status = 'visible' and public.discussions_visible()) or public.is_admin());

drop policy if exists p_dreports_admin on public.discussion_reports;
create policy p_dreports_admin on public.discussion_reports for select using (public.is_admin());

drop policy if exists p_dblocked_admin on public.discussion_blocked_users;
create policy p_dblocked_admin on public.discussion_blocked_users for select using (public.is_admin());

-- 3. Helpers -----------------------------------------------------------------

create schema if not exists private;

-- "Karthik M." from "Karthik Minds": first name and the last name's initial,
-- so a full name is never shown in public. No name on the profile: "Aspirant".
create or replace function private.discussion_author_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  with n as (
    select regexp_split_to_array(btrim(regexp_replace(coalesce(p.full_name, ''), '\s+', ' ', 'g')), ' ') as w
      from public.profiles p where p.id = p_user
  )
  select coalesce(
    (select case
       when w[1] = '' then null
       when array_length(w, 1) = 1 then left(w[1], 30)
       else left(w[1], 30) || ' ' || upper(left(w[array_length(w, 1)], 1)) || '.'
     end from n),
    'Aspirant');
$$;

-- Checks shared by every post: signed in, board visible, not blocked, not
-- posting faster than one post every 20 seconds.
create or replace function private.discussion_can_post(p_user uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.discussions_visible() then raise exception 'DISCUSSIONS_OFF'; end if;
  if exists (select 1 from public.discussion_blocked_users b where b.user_id = p_user) then
    raise exception 'BLOCKED';
  end if;
  if exists (select 1 from public.discussion_threads t where t.user_id = p_user and t.created_at > now() - interval '20 seconds')
     or exists (select 1 from public.discussion_replies r where r.user_id = p_user and r.created_at > now() - interval '20 seconds') then
    raise exception 'TOO_FAST';
  end if;
end $$;

create or replace function private.discussion_refresh_thread(p_thread uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.discussion_threads t
     set reply_count = (select count(*) from public.discussion_replies r
                         where r.thread_id = t.id and r.status = 'visible'),
         last_activity_at = greatest(t.created_at,
           coalesce((select max(r.created_at) from public.discussion_replies r
                      where r.thread_id = t.id and r.status = 'visible'), t.created_at))
   where t.id = p_thread;
$$;

-- 4. Posting -----------------------------------------------------------------

create or replace function public.discussion_create_thread(
  p_title text, p_body text, p_topic text, p_question uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_topic text := upper(btrim(coalesce(p_topic, '')));
  v_id uuid;
begin
  perform private.discussion_can_post(v_user);
  if char_length(v_title) < 8 then raise exception 'TITLE_SHORT'; end if;
  if char_length(v_title) > 150 then raise exception 'TITLE_LONG'; end if;
  if char_length(v_body) < 10 then raise exception 'BODY_SHORT'; end if;
  if char_length(v_body) > 5000 then raise exception 'BODY_LONG'; end if;
  if (select count(*) from public.discussion_threads t
       where t.user_id = v_user and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'HOURLY_LIMIT';
  end if;

  if p_question is not null then
    if not exists (select 1 from public.questions q join public.papers p on p.id = q.paper_id
                    where q.id = p_question and p.status = 'published') then
      raise exception 'NO_QUESTION';
    end if;
    if v_topic = '' then
      select s.code into v_topic
        from public.questions q join public.topic_sets s on q.topic_code = any (s.topic_codes)
       where q.id = p_question order by s.sort_order limit 1;
    end if;
  end if;
  if v_topic is null or v_topic = '' or not (v_topic in ('EXAMS', 'GENERAL')
     or exists (select 1 from public.topic_sets s where s.code = v_topic)) then
    v_topic := 'GENERAL';
  end if;

  insert into public.discussion_threads (user_id, author_name, author_is_team, title, body, topic, question_id)
  values (v_user, private.discussion_author_name(v_user), public.is_admin(), v_title, v_body, v_topic, p_question)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.discussion_reply(p_thread uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  perform private.discussion_can_post(v_user);
  if not exists (select 1 from public.discussion_threads t where t.id = p_thread and t.status = 'visible') then
    raise exception 'NO_THREAD';
  end if;
  if char_length(v_body) < 2 then raise exception 'BODY_SHORT'; end if;
  if char_length(v_body) > 5000 then raise exception 'BODY_LONG'; end if;
  if (select count(*) from public.discussion_replies r
       where r.user_id = v_user and r.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'HOURLY_LIMIT';
  end if;

  insert into public.discussion_replies (thread_id, user_id, author_name, author_is_team, body)
  values (p_thread, v_user, private.discussion_author_name(v_user), public.is_admin(), v_body)
  returning id into v_id;
  perform private.discussion_refresh_thread(p_thread);
  return v_id;
end $$;

-- The author (or an admin) removes a post. Kept in the table as 'deleted'.
create or replace function public.discussion_delete(p_kind text, p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_thread uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if p_kind = 'thread' then
    update public.discussion_threads set status = 'deleted'
     where id = p_id and (user_id = v_user or public.is_admin());
    if not found then raise exception 'NOT_ALLOWED'; end if;
  elsif p_kind = 'reply' then
    update public.discussion_replies set status = 'deleted'
     where id = p_id and (user_id = v_user or public.is_admin())
    returning thread_id into v_thread;
    if v_thread is null then raise exception 'NOT_ALLOWED'; end if;
    perform private.discussion_refresh_thread(v_thread);
  else
    raise exception 'BAD_KIND';
  end if;
end $$;

-- Report a post. Once three different people report it, it is hidden until an
-- admin looks at it. Returns true when this report hid the post.
create or replace function public.discussion_report(p_kind text, p_id uuid, p_reason text default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
  v_n int;
  v_thread uuid;
begin
  if v_user is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.discussions_visible() then raise exception 'DISCUSSIONS_OFF'; end if;
  if (select count(*) from public.discussion_reports r
       where r.user_id = v_user and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'HOURLY_LIMIT';
  end if;

  if p_kind = 'thread' then
    if not exists (select 1 from public.discussion_threads where id = p_id and status = 'visible') then
      raise exception 'NO_POST';
    end if;
    insert into public.discussion_reports (thread_id, user_id, reason) values (p_id, v_user, v_reason)
    on conflict do nothing;
    select count(*) into v_n from public.discussion_reports where thread_id = p_id and not resolved;
    if v_n >= 3 then
      update public.discussion_threads set status = 'hidden'
       where id = p_id and status = 'visible' and not author_is_team;
      return found;
    end if;
  elsif p_kind = 'reply' then
    if not exists (select 1 from public.discussion_replies where id = p_id and status = 'visible') then
      raise exception 'NO_POST';
    end if;
    insert into public.discussion_reports (reply_id, user_id, reason) values (p_id, v_user, v_reason)
    on conflict do nothing;
    select count(*) into v_n from public.discussion_reports where reply_id = p_id and not resolved;
    if v_n >= 3 then
      update public.discussion_replies set status = 'hidden'
       where id = p_id and status = 'visible' and not author_is_team
      returning thread_id into v_thread;
      if v_thread is not null then
        perform private.discussion_refresh_thread(v_thread);
        return true;
      end if;
    end if;
  else
    raise exception 'BAD_KIND';
  end if;
  return false;
end $$;

-- 5. Moderation (admins) -------------------------------------------------------

-- p_action: 'hide', 'show' (also clears its reports), 'delete', 'dismiss'
-- (clears reports and leaves the post as it is).
create or replace function public.discussion_moderate(p_kind text, p_id uuid, p_action text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_status public.post_status;
  v_thread uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  v_status := case p_action when 'hide' then 'hidden' when 'show' then 'visible'
                            when 'delete' then 'deleted' else null end;
  if p_action not in ('hide', 'show', 'delete', 'dismiss') then raise exception 'BAD_ACTION'; end if;

  if p_kind = 'thread' then
    if v_status is not null then
      update public.discussion_threads set status = v_status where id = p_id;
    end if;
    if p_action in ('show', 'dismiss', 'delete') then
      update public.discussion_reports set resolved = true where thread_id = p_id;
    end if;
  elsif p_kind = 'reply' then
    if v_status is not null then
      update public.discussion_replies set status = v_status where id = p_id returning thread_id into v_thread;
      perform private.discussion_refresh_thread(v_thread);
    end if;
    if p_action in ('show', 'dismiss', 'delete') then
      update public.discussion_reports set resolved = true where reply_id = p_id;
    end if;
  else
    raise exception 'BAD_KIND';
  end if;
end $$;

-- Stop (or let again) one account from posting. Blocking also hides every
-- post they have on the board.
create or replace function public.discussion_block_user(p_kind text, p_id uuid, p_block boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_user uuid;
  r record;
begin
  if not public.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_kind = 'thread' then select user_id into v_user from public.discussion_threads where id = p_id;
  elsif p_kind = 'reply' then select user_id into v_user from public.discussion_replies where id = p_id;
  end if;
  if v_user is null then raise exception 'NO_POST'; end if;
  if v_user = auth.uid() then raise exception 'NOT_YOURSELF'; end if;

  if p_block then
    insert into public.discussion_blocked_users (user_id) values (v_user) on conflict do nothing;
    update public.discussion_threads set status = 'hidden' where user_id = v_user and status = 'visible';
    for r in update public.discussion_replies set status = 'hidden'
              where user_id = v_user and status = 'visible' returning thread_id loop
      perform private.discussion_refresh_thread(r.thread_id);
    end loop;
  else
    delete from public.discussion_blocked_users where user_id = v_user;
  end if;
end $$;

-- What /admin lists: every post with open reports, most reported first.
create or replace function public.discussion_open_reports()
returns table (kind text, id uuid, thread_id uuid, thread_title text, body text,
               author_name text, status public.post_status, reports int,
               reasons text[], last_report timestamptz, author_blocked boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select 'thread'::text, t.id, t.id, t.title, t.body, t.author_name, t.status,
           count(*)::int, array_remove(array_agg(r.reason order by r.created_at desc), null),
           max(r.created_at),
           exists (select 1 from public.discussion_blocked_users b where b.user_id = t.user_id)
      from public.discussion_reports r join public.discussion_threads t on t.id = r.thread_id
     where not r.resolved and public.is_admin()
     group by t.id
    union all
    select 'reply'::text, p.id, p.thread_id, t.title, p.body, p.author_name, p.status,
           count(*)::int, array_remove(array_agg(r.reason order by r.created_at desc), null),
           max(r.created_at),
           exists (select 1 from public.discussion_blocked_users b where b.user_id = p.user_id)
      from public.discussion_reports r join public.discussion_replies p on p.id = r.reply_id
      join public.discussion_threads t on t.id = p.thread_id
     where not r.resolved and public.is_admin()
     group by p.id, t.title
  ) x order by 8 desc, 10 desc;
$$;

-- The paper a linked question comes from, for the "about this question" box.
-- The question's own text still goes through the questions table and its
-- access rules.
create or replace function public.discussion_question_ref(p_question uuid)
returns table (paper_code text, paper_slug text, paper_title text, q_no int)
language sql stable security definer set search_path = '' as $$
  select p.code, p.slug, p.title, q.q_no
    from public.questions q join public.papers p on p.id = q.paper_id
   where q.id = p_question and p.status = 'published';
$$;

revoke execute on function public.discussion_create_thread(text, text, text, uuid),
  public.discussion_reply(uuid, text), public.discussion_delete(text, uuid),
  public.discussion_report(text, uuid, text), public.discussion_moderate(text, uuid, text),
  public.discussion_block_user(text, uuid, boolean), public.discussion_open_reports()
  from public, anon;
grant execute on function public.discussion_create_thread(text, text, text, uuid),
  public.discussion_reply(uuid, text), public.discussion_delete(text, uuid),
  public.discussion_report(text, uuid, text), public.discussion_moderate(text, uuid, text),
  public.discussion_block_user(text, uuid, boolean), public.discussion_open_reports()
  to authenticated;
grant execute on function public.discussion_question_ref(uuid) to anon, authenticated;
revoke execute on function private.discussion_author_name(uuid), private.discussion_can_post(uuid),
  private.discussion_refresh_thread(uuid) from public, anon, authenticated;

-- Dec 9: Karthik asked that the board work only for signed-in candidates,
-- reading included. Signed-out visitors can't select posts at all.
drop policy if exists p_dthreads_read on public.discussion_threads;
create policy p_dthreads_read on public.discussion_threads for select to authenticated
  using ((auth.uid() is not null and status = 'visible' and public.discussions_visible()) or public.is_admin());
drop policy if exists p_dreplies_read on public.discussion_replies;
create policy p_dreplies_read on public.discussion_replies for select to authenticated
  using ((auth.uid() is not null and status = 'visible' and public.discussions_visible()) or public.is_admin());
revoke select on public.discussion_threads, public.discussion_replies from anon;
revoke execute on function public.discussion_question_ref(uuid) from public, anon;
grant execute on function public.discussion_question_ref(uuid) to authenticated;

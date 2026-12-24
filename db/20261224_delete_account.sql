-- Account deletion (asked for by Google Play for apps with sign-up).
--
-- Called only by the delete-account Edge Function, with the secret key, after it
-- has checked who is signed in and removed that person's uploaded files. Signed-in
-- users and visitors cannot call it, so nobody can name another person's account.
--
-- Deleting the auth.users row removes, through the existing ON DELETE CASCADE
-- links: profile, tests and answers, paused tests, revision, mistakes, saved
-- questions, goals, papers opened, uploads list, discussion posts and reports,
-- passes and payments. Two things need a hand:
--   * feedback keeps its row when a user goes (user_id becomes null), but it can
--     hold a contact detail, so it is deleted here;
--   * reply counts of other people's discussion threads are worked out again.
create or replace function public.delete_account(p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_threads uuid[];
  v_thread uuid;
begin
  if p_user is null then raise exception 'NO_USER'; end if;
  -- The admin account runs the site; it is never deleted this way.
  if exists (select 1 from public.profiles p where p.id = p_user and p.is_admin) then
    raise exception 'ADMIN_ACCOUNT';
  end if;

  select array_agg(distinct r.thread_id) into v_threads
    from public.discussion_replies r
    join public.discussion_threads t on t.id = r.thread_id
   where r.user_id = p_user and t.user_id <> p_user;

  delete from public.feedback f where f.user_id = p_user;
  delete from auth.users u where u.id = p_user;

  foreach v_thread in array coalesce(v_threads, '{}'::uuid[]) loop
    perform private.discussion_refresh_thread(v_thread);
  end loop;
end $$;

revoke all on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;

-- The Edge Function asks this before it removes any file.
create or replace function public.is_admin_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.is_admin);
$$;
revoke all on function public.is_admin_account(uuid) from public, anon, authenticated;
grant execute on function public.is_admin_account(uuid) to service_role;

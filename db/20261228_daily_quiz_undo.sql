-- Takes the Daily quiz out of the database. Turning it off without removing anything:
--   update public.app_settings set value = 'false' where key = 'daily_quiz_live';
-- Students' tries stay in their test history (public.attempts) either way.
create or replace function public.site_flags()
returns json language sql stable security definer set search_path to '' as $$
  select json_build_object(
    'topic_tests', public.topic_tests_visible(),
    'custom_tests', public.custom_tests_visible(),
    'open_access', public.open_access(),
    'discussions', public.discussions_visible(),
    'plans', public.plans_visible(),
    'plans_live', coalesce((select lower(value) = 'true' from public.app_settings where key = 'plans_live'), false),
    'is_admin', public.is_admin()
  );
$$;
drop trigger if exists daily_quiz_handed_in on public.attempts;
drop function if exists private.daily_quiz_handed_in();
drop function if exists public.start_daily_quiz(int, text);
drop function if exists public.daily_quiz_home();
drop function if exists public.daily_quiz_board(int);
drop function if exists public.set_daily_quiz_name(text, boolean);
drop function if exists public.daily_quiz_visible();
drop function if exists private.daily_quiz_fill(int);
drop function if exists private.daily_quiz_left(uuid);
drop function if exists private.daily_quiz_ranked(uuid);
drop function if exists private.daily_quiz_minutes();
drop function if exists private.daily_quiz_start();
drop table if exists public.daily_quiz_prefs, public.daily_quiz_runs, public.daily_quiz_items, public.daily_quiz_pool;
delete from public.app_settings where key in ('daily_quiz_live', 'daily_quiz_start', 'daily_quiz_minutes');

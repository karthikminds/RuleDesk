-- Takes Most asked out of the database. Turning it off without removing anything:
--   update public.app_settings set value = 'false' where key = 'most_asked_live';
-- Students' tests stay in their history (public.attempts) either way.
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
    'daily_quiz', public.daily_quiz_visible()
  );
$$;
drop function if exists public.start_most_asked_test(text, text);
drop function if exists public.most_asked_test_info(text);
drop function if exists public.most_asked();
drop function if exists public.most_asked_visible();
drop function if exists private.ma_norm(text);
drop function if exists private.ma_line(text);
drop table if exists public.most_asked_tests, public.most_asked_questions, public.most_asked_same, public.most_asked_points,
  public.most_asked_rules, public.most_asked_exams;
delete from public.app_settings where key = 'most_asked_live';

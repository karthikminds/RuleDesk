-- Speed (20 Dec 2026): every site switch in one call instead of five or six.
-- Each part is the same function the site already called one by one.
create or replace function public.site_flags()
returns json
language sql
stable
security definer
set search_path to ''
as $$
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
revoke all on function public.site_flags() from public;
grant execute on function public.site_flags() to anon, authenticated;

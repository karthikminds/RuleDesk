-- Plans tab (Dec 9 2026). Karthik's prices: 15 days Rs 199, 30 days Rs 349,
-- 60 days Rs 599, one year Rs 999. They replace the two provisional Pass
-- plans (nobody ever bought those; payments are not live yet).
--
-- app_settings.plans_live = 'false' keeps /plans and its menu link an
-- admin-only preview. Set it to 'true' to show the tab to everyone.

update public.plans set is_active = false where code in ('pass_monthly', 'pass_yearly');

insert into public.plans (code, name, price_paise, days, is_active, sort_order) values
  ('plan_15d',  '15 days',  19900,  15,  true, 30),
  ('plan_30d',  '30 days',  34900,  30,  true, 40),
  ('plan_60d',  '60 days',  59900,  60,  true, 50),
  ('plan_365d', '1 year',   99900, 365,  true, 60)
on conflict (code) do update
  set name = excluded.name, price_paise = excluded.price_paise, days = excluded.days,
      is_active = excluded.is_active, sort_order = excluded.sort_order;

insert into public.app_settings (key, value) values ('plans_live', 'false')
on conflict (key) do nothing;

create or replace function public.plans_visible()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'plans_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

grant execute on function public.plans_visible() to anon, authenticated;

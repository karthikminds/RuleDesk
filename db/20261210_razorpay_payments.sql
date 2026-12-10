-- Razorpay payments for the Plans tab.
--
-- Flow: the server creates a Razorpay order for a plan (amount read from
-- public.plans, never from the browser) and records it here. When Razorpay
-- confirms the payment, either through the checkout handler (signature checked
-- on the server) or through the webhook, the server calls razorpay_mark_paid(),
-- which checks the amount against this row and adds the plan to the user's
-- subscriptions. Calling it twice for the same order does nothing the second
-- time, so the handler and the webhook can both fire safely.
--
-- Only the server (service role) can write here or call the payment functions.
-- Buy buttons show only to admins until app_settings.payments_live = 'true'.

create table if not exists public.payments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  plan_code           text not null references public.plans(code),
  amount_paise        integer not null check (amount_paise > 0),
  currency            text not null default 'INR',
  status              text not null default 'created'
                        check (status in ('created', 'paid', 'failed')),
  razorpay_order_id   text not null unique,
  razorpay_payment_id text unique,
  live_mode           boolean not null default false,
  subscription_id     uuid references public.subscriptions(id),
  error               text,
  created_at          timestamptz not null default now(),
  paid_at             timestamptz
);

create index if not exists payments_user_idx on public.payments (user_id, created_at desc);

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

drop policy if exists p_payments_read on public.payments;
create policy p_payments_read on public.payments
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Switch: buy buttons for everyone only when 'true'. Admins always see them.
insert into public.app_settings (key, value, note)
values ('payments_live', 'false',
        'true = Razorpay buy buttons on /plans for everyone; false = admins only')
on conflict (key) do nothing;

create or replace function public.payments_visible()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'payments_live'), false)
      or coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;
grant execute on function public.payments_visible() to anon, authenticated;

-- True only when the switch is on for everyone (used for the admin preview note).
create or replace function public.payments_live()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select lower(value) = 'true' from public.app_settings where key = 'payments_live'), false);
$$;
grant execute on function public.payments_live() to anon, authenticated;

-- Marks an order paid and starts the plan. Idempotent per order.
create or replace function public.razorpay_mark_paid(
  p_order_id text, p_payment_id text, p_amount integer)
returns json
language plpgsql security definer
set search_path = ''
as $$
declare
  v       public.payments;
  v_days  integer;
  v_start timestamptz;
  v_exp   timestamptz;
  v_sub   uuid;
begin
  select * into v from public.payments
   where razorpay_order_id = p_order_id for update;
  if not found then
    return json_build_object('ok', false, 'reason', 'unknown_order');
  end if;

  if v.status = 'paid' then
    if v.razorpay_payment_id is distinct from p_payment_id then
      update public.payments
         set error = 'second payment on a paid order: ' || p_payment_id
       where id = v.id;
    end if;
    return json_build_object('ok', true, 'already', true,
      'expires_at', (select s.expires_at from public.subscriptions s where s.id = v.subscription_id));
  end if;

  if p_amount is distinct from v.amount_paise then
    update public.payments
       set error = 'amount mismatch: got ' || coalesce(p_amount::text, 'null')
     where id = v.id;
    return json_build_object('ok', false, 'reason', 'amount_mismatch');
  end if;

  select days into v_days from public.plans where code = v.plan_code;
  if v_days is null or v_days <= 0 then
    return json_build_object('ok', false, 'reason', 'plan_missing');
  end if;

  -- One plan change at a time per user, so two payments can't overlap dates.
  perform pg_advisory_xact_lock(hashtext('subs:' || v.user_id::text));

  select greatest(now(), coalesce(max(s.expires_at), now())) into v_start
    from public.subscriptions s
   where s.user_id = v.user_id and s.status = 'active' and s.expires_at > now();
  v_exp := v_start + make_interval(days => v_days);

  insert into public.subscriptions
    (user_id, plan_code, status, starts_at, expires_at, amount_paise,
     razorpay_order_id, razorpay_payment_id)
  values
    (v.user_id, v.plan_code, 'active', v_start, v_exp, v.amount_paise,
     p_order_id, p_payment_id)
  returning id into v_sub;

  update public.payments
     set status = 'paid', razorpay_payment_id = p_payment_id, paid_at = now(),
         subscription_id = v_sub, error = null
   where id = v.id;

  return json_build_object('ok', true, 'expires_at', v_exp);
end $$;

-- Notes a failed attempt. A later successful retry on the same order still
-- goes through razorpay_mark_paid.
create or replace function public.razorpay_mark_failed(
  p_order_id text, p_reason text)
returns void
language sql security definer
set search_path = ''
as $$
  update public.payments
     set status = 'failed', error = left(p_reason, 300)
   where razorpay_order_id = p_order_id and status <> 'paid';
$$;

revoke all on function public.razorpay_mark_paid(text, text, integer) from public, anon, authenticated;
revoke all on function public.razorpay_mark_failed(text, text) from public, anon, authenticated;
grant execute on function public.razorpay_mark_paid(text, text, integer) to service_role;
grant execute on function public.razorpay_mark_failed(text, text) to service_role;

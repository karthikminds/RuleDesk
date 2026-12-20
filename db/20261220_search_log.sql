-- Site searches, to see what visitors look for and don't find (admin "Searches that found nothing").
-- Only the words, where they were typed, the result count and the time are kept: no user,
-- no IP. Admins' own searches are not kept. Nobody but admins can read the table.

create table if not exists public.search_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  place text not null check (place in ('papers', 'vacancies', 'concepts')),
  query text not null check (char_length(query) between 1 and 100),
  results integer not null check (results >= 0)
);
create index if not exists search_log_created_idx on public.search_log (created_at desc);

alter table public.search_log enable row level security;
revoke all on public.search_log from anon, authenticated;
drop policy if exists search_log_admin_read on public.search_log;
create policy search_log_admin_read on public.search_log for select to authenticated using (public.is_admin());
grant select on public.search_log to authenticated;

create or replace function public.log_search(p_place text, p_query text, p_results integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_q text := lower(regexp_replace(btrim(coalesce(p_query, '')), '\s+', ' ', 'g'));
begin
  if v_q = '' or p_place not in ('papers', 'vacancies', 'concepts') or p_results is null or p_results < 0 then
    return;
  end if;
  if auth.uid() is not null and public.is_admin() then
    return; -- admin's own searches are left out
  end if;
  insert into public.search_log (place, query, results)
  values (p_place, left(v_q, 100), least(p_results, 100000));
end $$;
revoke all on function public.log_search(text, text, integer) from public;
grant execute on function public.log_search(text, text, integer) to anon, authenticated;

-- Searches since a time, grouped by place and words, for admin only.
create or replace function public.search_summary(p_since timestamptz)
returns table (place text, query text, searches bigint, last_at timestamptz, last_results integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  return query
    select s.place, s.query, count(*)::bigint,
           max(s.created_at),
           (array_agg(s.results order by s.created_at desc))[1]
      from public.search_log s
     where s.created_at >= p_since
     group by s.place, s.query
     order by count(*) desc, max(s.created_at) desc
     limit 500;
end $$;
revoke all on function public.search_summary(timestamptz) from public;
grant execute on function public.search_summary(timestamptz) to authenticated;

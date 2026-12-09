-- Question paper PDFs: signed-in visitors only (Dec 9 2026, Karthik's ask).
-- Before this, the open-access trial let anyone, signed in or not, open the
-- paper in the viewer. Now paper_pdf_file() returns nothing without a
-- signed-in account, and anonymous visitors can't call it at all.

create or replace function public.paper_pdf_file(p_slug text)
returns text
language sql
stable security definer
set search_path to ''
as $$
  select substring(p.drive_url from '/d/([A-Za-z0-9_-]+)')
  from public.papers p
  where p.slug = p_slug
    and auth.uid() is not null
    and p.drive_url is not null
    and (p.status = 'published' or public.is_admin())
    and (
      coalesce(private.is_premium(auth.uid()), false)
      or p.access = 'free_sample'
      or public.is_admin()
      or exists (select 1 from public.paper_views v
                 where v.paper_id = p.id and v.user_id = auth.uid())
    );
$$;

revoke all on function public.paper_pdf_file(text) from public, anon;
grant execute on function public.paper_pdf_file(text) to authenticated;

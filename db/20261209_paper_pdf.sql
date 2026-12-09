-- View-only question papers (Dec 9 2026).
--
-- Paper PDFs live in Karthik's Google Drive, which is private. The site now
-- shows them in its own viewer (/paper/<slug>/view) and fetches the file on
-- the server, so the Drive link never has to reach a visitor's browser.
--
-- has_pdf: lets pages show "View question paper" without reading drive_url.
-- paper_pdf_file(): the Drive file id for a paper, but only when the caller may
-- read that paper. Same rule as the paper page: everyone during the trial
-- (private.is_premium() is true while open_access is on), a Pass holder, a
-- free sample, a paper this account has already opened, or an admin.

alter table public.papers
  add column if not exists has_pdf boolean
  generated always as (drive_url is not null or pdf_key is not null) stored;

create or replace function public.paper_pdf_file(p_slug text)
returns text
language sql
stable security definer
set search_path to ''
as $$
  select substring(p.drive_url from '/d/([A-Za-z0-9_-]+)')
  from public.papers p
  where p.slug = p_slug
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

revoke all on function public.paper_pdf_file(text) from public;
grant execute on function public.paper_pdf_file(text) to anon, authenticated;

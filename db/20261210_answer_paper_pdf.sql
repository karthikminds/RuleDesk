-- View-only answer / solution papers (Dec 10 2026, Karthik's ask).
--
-- Each paper's solved PDF (answer_drive_url, in the Drive folder
-- "Answer Papers - RD") is shown in the same in-site viewer as the question
-- paper, right below it on the paper page. Same rules as the question paper:
-- signed-in visitors only, and only when they may read that paper.

alter table public.papers
  add column if not exists has_answer_pdf boolean
  generated always as (answer_drive_url is not null) stored;

-- New column: grant it like the others (see 20261209_hide_drive_links.sql).
grant select (has_answer_pdf) on public.papers to anon, authenticated;

create or replace function public.paper_answer_pdf_file(p_slug text)
returns text
language sql
stable security definer
set search_path to ''
as $$
  select substring(p.answer_drive_url from '/d/([A-Za-z0-9_-]+)')
  from public.papers p
  where p.slug = p_slug
    and auth.uid() is not null
    and p.answer_drive_url is not null
    and (p.status = 'published' or public.is_admin())
    and (
      coalesce(private.is_premium(auth.uid()), false)
      or p.access = 'free_sample'
      or public.is_admin()
      or exists (select 1 from public.paper_views v
                 where v.paper_id = p.id and v.user_id = auth.uid())
    );
$$;

revoke all on function public.paper_answer_pdf_file(text) from public, anon;
grant execute on function public.paper_answer_pdf_file(text) to authenticated;

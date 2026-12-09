-- Hide the Google Drive links from the public API (Dec 9 2026).
-- Apply only after the site code that stops selecting papers.* is live:
-- select('*') on papers fails once these columns are no longer granted.
--
-- anon and authenticated keep reading every other column. drive_url and
-- answer_drive_url are read only by security definer functions
-- (paper_pdf_file) and by the loaders, which run as postgres.
-- A NEW column added to papers later must be granted here too, or pages
-- that select it will fail.

revoke select on public.papers from anon, authenticated;

grant select (
  id, code, slug, org_id, title, post, exam_year, exam_date_text, paper_type,
  focus, access, language, has_answer_key, pdf_key, pdf_pages, source_url,
  source_note, duration_min, question_count, status, created_at, updated_at,
  has_pdf
) on public.papers to anon, authenticated;

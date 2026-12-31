-- Dec 31 2026: the site passed 1,000 papers and 98,000 questions.
-- 1) home_data: its 'latest' list stopped at 1,000 papers; now 5,000.
do $$ declare d text; begin
  select pg_get_functiondef('public.home_data(text)'::regprocedure) into d;
  execute replace(d, 'limit 1000) t)', 'limit 5000) t)');
end $$;
-- 2) topic_set_counts reads this index alone. (The earlier partial index can't be
--    used since Postgres drops "is not null" checks on columns that are never null.)
create index if not exists questions_paper_topic_idx on public.questions (paper_id, topic_code);

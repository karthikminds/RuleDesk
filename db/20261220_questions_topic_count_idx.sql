-- Speed (20 Dec 2026): topic_set_counts reads this small index instead of the
-- whole questions table. Applied as migration speed_questions_topic_count_idx.
create index if not exists questions_answerable_topic_idx
  on public.questions (paper_id, topic_code)
  where option_a is not null and correct is not null;

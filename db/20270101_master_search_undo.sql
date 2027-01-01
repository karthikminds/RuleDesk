-- Takes out db/20270101_master_search.sql. Take /search off the website and the app first.
drop function if exists public.search_questions(text, text, int, int);
drop index if exists public.questions_find_idx;
drop index if exists public.questions_find_question_idx;
drop index if exists public.descriptive_questions_find_idx;
drop function if exists private.search_query(text, text);
drop function if exists private.search_forms(text);
drop function if exists private.search_words(text, text, text, text, text, text, text, text, text);
drop function if exists private.search_words(text);
drop function if exists private.search_text(text);
-- log_search may keep the extra place 'search'; it does no harm.

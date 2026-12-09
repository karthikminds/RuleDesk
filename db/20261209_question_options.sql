-- Question of the day on the home page: show the answer options, not only the answer.
-- `questions` is not readable by signed-out visitors, so the home page asks for the
-- options of its one sample question through this function. Same gate as
-- search_concepts(): only when the caller has full access (everyone during the trial).

create or replace function public.question_options(p_question uuid)
returns table(option_a text, option_b text, option_c text, option_d text)
language sql
stable security definer
set search_path to ''
as $$
  select q.option_a, q.option_b, q.option_c, q.option_d
  from public.questions q
  join public.papers p on p.id = q.paper_id
  where q.id = p_question
    and p.status = 'published'
    and coalesce(private.is_premium(auth.uid()), false);
$$;

revoke all on function public.question_options(uuid) from public;
grant execute on function public.question_options(uuid) to anon, authenticated;

-- UAV Student: find-the-error items in exams (docs/FINAL-EXAMS.md).
-- Course quiz items of kind "apply" carry a log, config or frame `fragment` (at most 1500 characters, shown
-- preformatted). Exam banks built from them keep it: a new column, returned by exam_start next to the question.
-- Grading, the bank freeze and the access rules are unchanged; staff may still fix a typo in an unused bank.
begin;

alter table public.exam_questions add column fragment text
  check (fragment is null or length(fragment) between 1 and 1500);
grant update (fragment) on public.exam_questions to authenticated;   -- staff only through RLS, as for q/options

create or replace function public.exam_start(p_exam uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.exams;
  a public.exam_attempts;
  used int;
  qs jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and confirmed_at is not null) then
    raise exception 'log in with a confirmed account' using errcode = '42501';
  end if;
  -- one exam_start per (user, exam) at a time; the next statement sees what the previous call committed
  perform pg_advisory_xact_lock(hashtextextended('exam_start:' || p_exam::text || ':' || auth.uid()::text, 0));
  select * into e from public.exams where id = p_exam and published for share;   -- bank edits wait for us (freeze trigger)
  if not found then
    raise exception 'no such exam' using errcode = 'P0002';
  end if;
  if (e.opens_at is not null and now() < e.opens_at) or (e.closes_at is not null and now() > e.closes_at) then
    raise exception 'the exam is not open now' using errcode = '42501';
  end if;
  select * into a from public.exam_attempts
   where exam_id = p_exam and user_id = auth.uid() and submitted_at is null and deadline > now()
   order by started_at desc limit 1;
  if not found then
    select count(*) into used from public.exam_attempts where exam_id = p_exam and user_id = auth.uid();
    if used >= e.attempts_allowed then
      raise exception 'no attempts left (% of %)', used, e.attempts_allowed using errcode = '42501';
    end if;
    insert into public.exam_attempts (exam_id, user_id, attempt_no, deadline, question_ids)
    select p_exam, auth.uid(), used + 1,
           least(now() + make_interval(mins => e.time_limit_min), coalesce(e.closes_at, 'infinity')),   -- L1
           coalesce(array_agg(id), '{}')
      from (select id from public.exam_questions where exam_id = p_exam order by random() limit e.questions_per_attempt) s
    returning * into a;
    if cardinality(a.question_ids) = 0 then
      raise exception 'the exam has no questions' using errcode = 'P0002';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'q', q.q, 'options', q.options, 'fragment', q.fragment) order by x.ord), '[]'::jsonb)
    into qs
    from unnest(a.question_ids) with ordinality as x(qid, ord)
    join public.exam_questions q on q.id = x.qid and q.exam_id = a.exam_id;
  return jsonb_build_object('attempt', a.id, 'exam', e.id, 'title', e.title, 'deadline', a.deadline, 'questions', qs);
end $$;

commit;

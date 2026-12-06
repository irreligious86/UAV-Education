-- UAV Student: evidence per lab criterion in the progress document (docs/PROGRESS-STATUSES.md).
-- The browser keeps {"<module>:lab:<i>": {src: "record" | "grader", ...}} under data.evidence; the statuses
-- (studied, performed, verified, credited) are computed from it in assets/grading.js, never stored.
-- The shape check gains the new key, and the size cap goes from 256 KB to 512 KB: 644 criteria with a written
-- record of up to 300 characters each come close to the old cap.
begin;

alter table public.progress drop constraint progress_data_check;
alter table public.progress add constraint progress_data_check
  check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 524288);

alter table public.progress drop constraint progress_shape;
alter table public.progress add constraint progress_shape check (
  (not data ? 'done'     or jsonb_typeof(data -> 'done')     = 'array') and
  (not data ? 'checks'   or jsonb_typeof(data -> 'checks')   = 'array') and
  (not data ? 'labs'     or jsonb_typeof(data -> 'labs')     = 'array') and
  (not data ? 'quiz'     or jsonb_typeof(data -> 'quiz')     = 'object') and
  (not data ? 'tasks'    or jsonb_typeof(data -> 'tasks')    = 'object') and
  (not data ? 'evidence' or jsonb_typeof(data -> 'evidence') = 'object') and
  not jsonb_path_exists(data, '$.done[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.checks[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.labs[*] ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() == "object" && !(@.src == "record" || @.src == "grader"))'));

commit;

-- UAV Student: practice control test results per block in the progress document (docs/CONTROL-TESTS.md).
-- The browser keeps {"<block id>": {correct, total, ts, attempts, last}} under data.blocks (assets/progress-store.js,
-- assets/account.js normBlocks). Public practice only: graded control tests are exams (migration 0002).
begin;

alter table public.progress drop constraint progress_shape;
alter table public.progress add constraint progress_shape check (
  (not data ? 'done'     or jsonb_typeof(data -> 'done')     = 'array') and
  (not data ? 'checks'   or jsonb_typeof(data -> 'checks')   = 'array') and
  (not data ? 'labs'     or jsonb_typeof(data -> 'labs')     = 'array') and
  (not data ? 'quiz'     or jsonb_typeof(data -> 'quiz')     = 'object') and
  (not data ? 'tasks'    or jsonb_typeof(data -> 'tasks')    = 'object') and
  (not data ? 'evidence' or jsonb_typeof(data -> 'evidence') = 'object') and
  (not data ? 'blocks'   or jsonb_typeof(data -> 'blocks')   = 'object') and
  not jsonb_path_exists(data, '$.done[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.checks[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.labs[*] ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() == "object" && !(@.src == "record" || @.src == "grader"))') and
  not jsonb_path_exists(data, '$.blocks.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.blocks.* ? (@.type() == "object" && !(@.total.type() == "number" && @.correct.type() == "number"))'));

commit;

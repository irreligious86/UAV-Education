-- UAV Student: imported qualification records in the progress document (docs/COMPETENCIES.md, plan slot 52).
-- The browser keeps {"<id>": {direction, capstones, mode, reviewer, student, date, verdict, gates, variant?}} under
-- data.quals (assets/progress-store.js, assets/account.js normQuals). The records are files the student imported:
-- the competence map reads them, nothing on the server trusts them (docs/COMPETENCIES.md, "Honest limit").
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
  (not data ? 'quals'    or jsonb_typeof(data -> 'quals')    = 'object') and
  not jsonb_path_exists(data, '$.done[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.checks[*] ? (@.type() != "string")') and
  not jsonb_path_exists(data, '$.labs[*] ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.evidence.* ? (@.type() == "object" && !(@.src == "record" || @.src == "grader"))') and
  not jsonb_path_exists(data, '$.blocks.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.blocks.* ? (@.type() == "object" && !(@.total.type() == "number" && @.correct.type() == "number"))') and
  not jsonb_path_exists(data, '$.quals.* ? (@.type() != "object")') and
  not jsonb_path_exists(data, '$.quals.* ? (@.type() == "object" && !(@.direction.type() == "string" && @.verdict.type() == "string" && @.gates.type() == "object"))'));

commit;

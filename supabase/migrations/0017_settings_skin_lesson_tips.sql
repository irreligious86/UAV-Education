-- UAV Education: two more keys in the synced account settings (owner's yes, 2026-12-22), additive only:
--   skin        the interface skin (scripts/build_site.py SKINS; a pattern, so a new skin needs no migration)
--   lessonTips  false turns off the hint cards on links to lessons (assets/lesson-ref.js); absent means on
-- Every row valid before stays valid: the old keys and their rules are unchanged.
begin;
alter table public.user_settings drop constraint user_settings_shape;
alter table public.user_settings add constraint user_settings_shape check (
  jsonb_typeof(data) = 'object' and pg_column_size(data) < 16384 and
  (data - array['readyOnly', 'resumeOnOpen', 'notesPanel', 'firmwarePath', 'theme', 'skin', 'lessonTips']) = '{}'::jsonb and
  (not data ? 'readyOnly'    or jsonb_typeof(data -> 'readyOnly')    = 'boolean') and
  (not data ? 'resumeOnOpen' or jsonb_typeof(data -> 'resumeOnOpen') = 'boolean') and
  (not data ? 'notesPanel'   or jsonb_typeof(data -> 'notesPanel')   = 'boolean') and
  (not data ? 'firmwarePath' or (jsonb_typeof(data -> 'firmwarePath') = 'string' and data ->> 'firmwarePath' ~ '^[a-z0-9-]{0,64}$')) and
  (not data ? 'theme'        or (jsonb_typeof(data -> 'theme') = 'string' and data ->> 'theme' ~ '^[a-z0-9-]{1,32}$')) and
  (not data ? 'skin'         or (jsonb_typeof(data -> 'skin') = 'string' and data ->> 'skin' ~ '^[a-z0-9-]{1,32}$')) and
  (not data ? 'lessonTips'   or jsonb_typeof(data -> 'lessonTips')   = 'boolean'));
commit;

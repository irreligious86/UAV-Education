-- UAV Student: colour theme in the synced account settings (assets/site.css [data-theme], scripts/build_site.py THEMES).
-- A pattern, not a list: a new theme must not need a migration.
begin;
alter table public.user_settings drop constraint user_settings_shape;
alter table public.user_settings add constraint user_settings_shape check (
  jsonb_typeof(data) = 'object' and pg_column_size(data) < 16384 and
  (data - array['readyOnly', 'resumeOnOpen', 'notesPanel', 'firmwarePath', 'theme']) = '{}'::jsonb and
  (not data ? 'readyOnly'    or jsonb_typeof(data -> 'readyOnly')    = 'boolean') and
  (not data ? 'resumeOnOpen' or jsonb_typeof(data -> 'resumeOnOpen') = 'boolean') and
  (not data ? 'notesPanel'   or jsonb_typeof(data -> 'notesPanel')   = 'boolean') and
  (not data ? 'firmwarePath' or (jsonb_typeof(data -> 'firmwarePath') = 'string' and data ->> 'firmwarePath' ~ '^[a-z0-9-]{0,64}$')) and
  (not data ? 'theme'        or (jsonb_typeof(data -> 'theme') = 'string' and data ->> 'theme' ~ '^[a-z0-9-]{1,32}$')));
commit;

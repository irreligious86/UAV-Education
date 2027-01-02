-- UAV Education: the new default theme, carbon, is shown once to every account that already has a theme of its own
-- (Alex, 2 Jan 2027: "for those who have an account, update it once to carbon; what the user picks after that stays").
--   - Only the theme changes. A row without a theme already shows the default one and is not touched.
--   - Once: the column theme_before_carbon is the mark. While it exists, the file does nothing, so running it again
--     never overwrites a theme picked after the switch.
--   - Devices need nothing: the switch gives the row a new updated_at, so a page opened after it takes carbon even if
--     the browser still holds the old theme (assets/user-data.js pullAll). A page open since before the switch sends
--     its whole settings when any of them changes, so it can bring the old theme back; that is accepted.
--   - skin is an older spelling of two themes (0017), and the browser lets it win over theme, so it goes with it.
-- Undo, for everyone who still has carbon (then drop the column):
--   update public.user_settings set data = (data - 'theme') || theme_before_carbon
--    where theme_before_carbon <> '{}' and data ->> 'theme' = 'carbon';
begin;
do $$
begin
  if exists (select from information_schema.columns
              where table_schema = 'public' and table_name = 'user_settings' and column_name = 'theme_before_carbon') then
    return;
  end if;
  alter table public.user_settings add column theme_before_carbon jsonb not null default '{}';
  update public.user_settings
     set theme_before_carbon = data - array['readyOnly', 'resumeOnOpen', 'notesPanel', 'firmwarePath', 'lessonTips'],
         data = (data - 'skin') || '{"theme": "carbon"}'
   where data ? 'skin' or data ->> 'theme' <> 'carbon';
end $$;
commit;

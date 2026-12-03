-- UAV Student: profile picture (assets/account.js setAvatar, assets/account-page.js).
-- The browser crops and shrinks the photo to 128 x 128 and stores it as a data URL, so no file storage is
-- needed; without one the site draws initials. NULL means no photo.
begin;

alter table public.profiles
  add column avatar text check (
    avatar ~ '^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$' and length(avatar) <= 120000);

-- the owner may change their own picture (RLS profiles_rename_self limits rows to their own)
grant update (avatar) on public.profiles to authenticated;

commit;

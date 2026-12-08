-- 0016: usernames as people write them (Alex, 8 December 2026: «Пусть будет имя с большой или маленькой буквы, это
-- пользователю решать. И латиница, и кириллица. И давай спецсимволы разрешим самые ходовые для имён, кроме опасных»).
--
-- Allowed: Latin and Cyrillic letters (Ukrainian і ї є ґ included), digits, and inside the name the separators people
-- use in names: space, _ - . and the apostrophe (' or ’, as in Мар'яна). The name starts and ends with a letter or a
-- digit, has no double spaces, and is 3–32 characters long. Everything else stays out: < > " & / \ ` $ ; % { } and
-- the like, control and invisible characters — nothing that could break a page, a CSV export or a log line.
-- Case is kept as typed.
--
-- Uniqueness no longer compares the text but its skeleton, public.username_key(): lower case, Cyrillic letters that
-- look like Latin ones folded onto them, and every separator folded onto one. So "Voron", "voron", "Vоron" (with a
-- Cyrillic о) and "Bopoh" cannot all exist side by side and pose as each other, while "Ворон" and "Voron" can.

create or replace function public.valid_username(name text) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select name is not null
     and char_length(name) between 3 and 32
     and name ~ '^[A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9]([A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9_ .''’-]*[A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])?$'
     and position('  ' in name) = 0
$$;

create or replace function public.username_key(name text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(lower(name),
                   'аеорсухкмтвнзіїјёґ -.''’',
                   'aeopcyxkmtbh3iijeг_____')
$$;

-- profiles: the old check and the case-sensitive unique constraint go, the new check and the skeleton index come
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles drop constraint if exists profiles_username_key;
alter table public.profiles add constraint profiles_username_check check (public.valid_username(username));
create unique index if not exists profiles_username_key on public.profiles (public.username_key(username));

-- invites: the same
alter table public.invites drop constraint if exists invites_username_check;
alter table public.invites drop constraint if exists invites_username_key;
alter table public.invites add constraint invites_username_check check (username is null or public.valid_username(username));
create unique index if not exists invites_username_key on public.invites (public.username_key(username)) where username is not null;

-- the invite trigger: keep the case, compare by skeleton
create or replace function public.stamp_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
    new.used_at := null;
    new.used_by := null;
  else
    if old.used_at is not null then
      raise exception 'this invite has been used' using errcode = '42501';
    end if;
    new.email := old.email;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.used_at := old.used_at;
    new.used_by := old.used_by;
  end if;
  new.email := lower(btrim(coalesce(new.email, '')));
  new.username := nullif(btrim(coalesce(new.username, '')), '');
  if exists (select 1 from public.profiles p where lower(btrim(p.email)) = new.email) then
    raise exception 'this e-mail already has an account' using errcode = '23505';
  end if;
  if new.username is not null
     and exists (select 1 from public.profiles p where public.username_key(p.username) = public.username_key(new.username)) then
    raise exception 'this username is taken' using errcode = '23505';
  end if;
  return new;
end $$;

-- sign-up: the same rules; the roster's name still wins while it is free
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uname text := btrim(coalesce(new.raw_user_meta_data ->> 'username', ''));
  inv   public.invites;
begin
  select * into inv from public.invites
    where email = lower(btrim(coalesce(new.email, ''))) and used_at is null for update;
  if inv.email is not null and inv.username is not null
     and not exists (select 1 from public.profiles p where public.username_key(p.username) = public.username_key(inv.username)) then
    uname := inv.username;
  end if;
  if not public.valid_username(uname) then
    raise exception 'username must be 3-32 characters: letters, digits, space _ - . and apostrophe inside' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles p where public.username_key(p.username) = public.username_key(uname)) then
    raise exception 'this username is taken' using errcode = '23505';
  end if;
  insert into public.profiles (id, username, email, confirmed_at, role)
    values (new.id, uname, new.email, new.email_confirmed_at, coalesce(inv.role, 'student'));
  insert into public.progress (user_id) values (new.id);
  if inv.email is not null then
    if inv.cohort_id is not null then
      insert into public.cohort_members (cohort_id, user_id, added_by, added_at)
        values (inv.cohort_id, new.id, inv.created_by, now())
        on conflict do nothing;
    end if;
    if inv.role <> 'student' then
      insert into public.role_audit (actor, target, old_role, new_role)
        values (inv.created_by, new.id, null, inv.role);
    end if;
    update public.invites set used_at = now(), used_by = new.id where email = inv.email;
  end if;
  return new;
end $$;

-- the one-time bootstrap compared the stored name with the lower-cased expected one
create or replace function public.bootstrap_superadmin(user_email text, expected_username text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid; uname text; n int;
begin
  if exists (select 1 from public.profiles where role = 'superadmin') then
    raise exception 'a superadmin already exists' using errcode = '42501';
  end if;
  select count(*), min(p.id::text)::uuid, min(p.username) into n, uid, uname
    from public.profiles p join auth.users u on u.id = p.id
   where lower(u.email) = lower(user_email) and u.email_confirmed_at is not null;
  if n <> 1 then
    raise exception 'need exactly one confirmed account with this email (found %)', n using errcode = 'P0002';
  end if;
  if public.username_key(uname) <> public.username_key(expected_username) then
    raise exception 'this email belongs to username %, not %', uname, expected_username using errcode = '22023';
  end if;
  delete from auth.sessions where user_id = uid;
  update public.profiles set role = 'superadmin' where id = uid;
  insert into public.role_audit (actor, target, old_role, new_role) values (null, uid, 'student', 'superadmin');
end $$;
revoke all on function public.bootstrap_superadmin(text, text) from public, anon, authenticated;

-- the check constraint evaluates valid_username() as the role that writes the row (a signed-in student renaming
-- himself); nobody else needs them
revoke all on function public.valid_username(text) from public, anon;
revoke all on function public.username_key(text) from public, anon;
grant execute on function public.valid_username(text), public.username_key(text) to authenticated;

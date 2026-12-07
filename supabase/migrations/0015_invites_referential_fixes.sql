-- UAV Student: fixes to the invite mechanism of 0014, from the independent check of 7 December 2026
-- (docs/audit/REGISTER.md A-096 … A-100, docs/MULTIUSER-PLAN.md §16). 0014 is already applied on the server, so
-- the corrections come as their own migration.
--
-- The blocking fault: `stamp_invite` froze a used row, and PostgreSQL's own referential actions are UPDATEs on that
-- row. Deleting a cohort an invited student had joined, deleting such a student, and deleting the profile that
-- wrote any invite all failed with «this invite has been used» — the last one makes the superadmin undeletable as
-- soon as he writes one invite. The trigger now runs only for a statement of the caller's own (`pg_trigger_depth`),
-- so a SET NULL from a foreign key goes through untouched.

begin;

-- 1. the trigger stays out of the way of referential actions and of handle_new_user marking the row used
-- pg_trigger_depth() is read before this trigger is entered: 0 for a statement of the caller's own, 1 or more for
-- one a trigger ran (a foreign key's SET NULL, handle_new_user marking the row used).
drop trigger invites_stamp on public.invites;
create trigger invites_stamp before insert or update on public.invites
  for each row when (pg_trigger_depth() = 0) execute function public.stamp_invite();

-- 2. `used_by` is set to null when that profile is deleted, so it can no longer be tied to `used_at`:
--    the row stays used, it just no longer says by whom
alter table public.invites drop constraint invites_used_together;
alter table public.invites add constraint invites_used_by_needs_used_at
  check (used_by is null or used_at is not null);

-- 3. the address and the name are normalised instead of refused: «ALICE@example.org» now says what is really wrong
--    («this e-mail already has an account»), not that the address is malformed
create or replace function public.stamp_invite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- a logged-in client cannot name anybody but itself; a server-side insert (tools/vps/backend/add-user.sh runs
    -- psql as postgres, where there is no JWT) may say who asked for it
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
  new.username := nullif(lower(btrim(coalesce(new.username, ''))), '');
  -- an invite for somebody who is already here is a mistake, and so is a name that is taken: say so now, while the
  -- superadmin is looking at the form, instead of at the student's sign-up
  if exists (select 1 from public.profiles p where lower(btrim(p.email)) = new.email) then
    raise exception 'this e-mail already has an account' using errcode = '23505';
  end if;
  if new.username is not null and exists (select 1 from public.profiles p where p.username = new.username) then
    raise exception 'this username is taken' using errcode = '23505';
  end if;
  return new;
end $$;

-- 4. sign-up: two corrections
--    * `found` is reset by any INSERT, not only by SELECT INTO, so the second `if found` was always true. It did
--      nothing only because the record was all NULL; the record itself is now the test.
--    * a reserved name that somebody else took in the meantime no longer locks the invited student out for good:
--      the roster's name wins while it is free, otherwise he keeps the one he typed.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uname text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  inv   public.invites;
begin
  select * into inv from public.invites
    where email = lower(btrim(coalesce(new.email, ''))) and used_at is null for update;
  if inv.email is not null and inv.username is not null
     and not exists (select 1 from public.profiles p where p.username = inv.username) then
    uname := inv.username;                       -- the roster's name wins: staff see the name they wrote down
  end if;
  if uname !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'username must be 3-32 characters: a-z, 0-9, _' using errcode = '22023';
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

-- 5. cohort_members.added_by: the 0003 trigger overwrote it with auth.uid(), which is null during a sign-up, so the
--    invite's author was lost. A client still cannot name anybody but itself.
create or replace function public.stamp_cohort_member() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.added_by := coalesce(auth.uid(), new.added_by);
  new.added_at := now();
  return new;
end $$;

commit;

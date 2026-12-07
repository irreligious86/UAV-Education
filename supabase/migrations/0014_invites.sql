-- UAV Student: invites — how the superadmin adds a user (docs/MULTIUSER-PLAN.md §16).
-- Alex, 7 December 2026: "еще понадобиться механизм добавления пользователя средствами суперадмина".
--
-- An account can only be created by Auth (GoTrue hashes the password, owns auth.users and sends the mail), and the
-- admin API that creates one needs the service_role key, which never leaves /etc/uav-backend on the server. So the
-- browser cannot create an account, and this table does the half that can live in the database: the superadmin
-- writes down who may join, under what name, with what role and in which group; the sign-up trigger consumes the
-- row. That covers both ways in without the key ever reaching a page:
--   * the student signs up himself on pages/account.html — the invite decides his name, role and group;
--   * tools/vps/backend/add-user.sh creates the account on the server with the service_role key, and the same
--     trigger fills in the rest.
-- Tests: supabase/tests/test_invites.py.

begin;

create table public.invites (
  email       text primary key
              check (email = lower(btrim(email)) and length(email) between 6 and 254
                     and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  -- null: the student picks his own name at sign-up. Set: the roster's name wins over the one he typed.
  username    text unique check (username is null or username ~ '^[a-z0-9_]{3,32}$'),
  role        public.app_role not null default 'student' check (role <> 'superadmin'),
  cohort_id   uuid references public.cohorts (id) on delete set null,
  note        text check (note is null or length(btrim(note)) between 1 and 200),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  used_by     uuid references public.profiles (id) on delete set null,
  constraint invites_used_together check ((used_at is null) = (used_by is null))
);
create index invites_pending on public.invites (created_at) where used_at is null;

-- Who wrote the row and when is the database's business, not the client's; a used row is history and is frozen.
create function public.stamp_invite() returns trigger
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
    -- handle_new_user() marking the row used. No client can reach this: used_at and used_by are not in the column
    -- grant below, so only the definer function gets here — and the checks underneath would now see the profile it
    -- has just written and refuse its own invite.
    if new.used_at is not null then
      return new;
    end if;
    new.email := old.email;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.used_at := old.used_at;
    new.used_by := old.used_by;
  end if;
  -- an invite for somebody who is already here is a mistake, and so is a name that is taken: say so now, while the
  -- superadmin is looking at the form, instead of at the student's sign-up
  if exists (select 1 from public.profiles p where lower(p.email) = new.email) then
    raise exception 'this e-mail already has an account' using errcode = '23505';
  end if;
  if new.username is not null and exists (select 1 from public.profiles p where p.username = new.username) then
    raise exception 'this username is taken' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger invites_stamp before insert or update on public.invites
  for each row execute function public.stamp_invite();

-- ---------------------------------------------------------------- sign-up consumes the invite
-- Replaces the 0001 version. Without a matching invite the behaviour is exactly as before.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uname text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  inv   public.invites;
begin
  select * into inv from public.invites
    where email = lower(btrim(new.email)) and used_at is null for update;
  if found and inv.username is not null then
    uname := inv.username;                       -- the roster's name wins: staff see the name they wrote down
  end if;
  if uname !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'username must be 3-32 characters: a-z, 0-9, _' using errcode = '22023';
  end if;
  insert into public.profiles (id, username, email, confirmed_at, role)
    values (new.id, uname, new.email, new.email_confirmed_at, coalesce(inv.role, 'student'));
  insert into public.progress (user_id) values (new.id);
  if found then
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

-- the trigger writes cohort_members and role_audit on behalf of the invite, so it must get past their RLS
alter function public.handle_new_user() owner to postgres;

-- ---------------------------------------------------------------- privileges and RLS
revoke all on public.invites from anon, authenticated;
grant select, insert, delete on public.invites to authenticated;   -- RLS: the superadmin writes, staff read
grant update (username, role, cohort_id, note) on public.invites to authenticated;
revoke all on function public.stamp_invite() from public, anon, authenticated;

alter table public.invites enable row level security;

-- Staff read the roster (an admin running a group has to see who is expected), the superadmin alone writes it:
-- an invite carries a role, so whoever can write one can hand out the admin role.
create policy invites_staff_read on public.invites for select to authenticated using (public.is_staff());
create policy invites_super_insert on public.invites for insert to authenticated
  with check (public.my_role() = 'superadmin');
create policy invites_super_update on public.invites for update to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');
create policy invites_super_delete on public.invites for delete to authenticated
  using (public.my_role() = 'superadmin');

commit;

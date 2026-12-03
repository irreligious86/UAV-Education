-- Database roles and schemas that Supabase normally provides, for the self-hosted core
set client_min_messages = warning;
-- (PostgreSQL + Supabase Auth + PostgREST). Run as postgres in database uav. Idempotent.
-- Passwords are set by install-backend.sh with ALTER ROLE, never stored in this file.
do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit; end if;
  if not exists (select from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls; end if;
  if not exists (select from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit; end if;
  if not exists (select from pg_roles where rolname = 'supabase_auth_admin') then
    create role supabase_auth_admin login noinherit createrole; end if;
  if not exists (select from pg_roles where rolname = 'dashboard_user') then
    create role dashboard_user nologin; end if;          -- referenced by some Auth migrations
end $$;

grant anon, authenticated, service_role to authenticator;   -- PostgREST switches into these

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
grant usage on schema extensions to public;

create schema if not exists auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role, postgres;
grant create on database uav to supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth, extensions, public;

grant usage on schema public to anon, authenticated, service_role;
-- Supabase's default grants; the course migrations take them back table by table.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;

create schema if not exists uav_meta;
revoke all on schema uav_meta from public;
create table if not exists uav_meta.migrations (name text primary key, applied_at timestamptz not null default now());

-- ═══════════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v10 · LOCK-DOWN OF ALL 17 TABLES
-- ═══════════════════════════════════════════════════════════════════════════
-- Today every table is open to the public anon key (the key inside the web
-- pages): anyone who finds it can read, edit or wipe all survey data, make
-- themselves admin, or forge the audit log. After this file:
--
--   anon key (not signed in)   may only: call legacy_login / lookup_account,
--                              and INSERT a sign-in log line, a password-reset
--                              request or a recovery-log line. Nothing else.
--   signed-in, status pending  nothing (until an admin approves).
--   signed-in, approved field  read surveys and reference data; add surveys;
--                              edit/delete only their own surveys; read their
--                              own permissions and profile.
--   signed-in, approved admin  everything the dashboard does.
--   audit_log                  written by database triggers only; admins read.
--   profiles                   role/status can only be changed by an admin —
--                              the old guard let an anon request through.
--
-- Prerequisites — in this order, otherwise users are locked out:
--   1. supabase-schema-v9-legacy-logins.sql has been run (legacy accounts exist).
--   2. The app code that signs legacy users in through legacy_login() is live
--      (field app, signin.html, dashboard). Until then the live app still
--      uploads with the anon key, which this file blocks.
--   3. Then run this file. Undo at any time: supabase-schema-v10-lockdown-undo.sql
--
-- Tables covered (17): profiles, adult_surveys, larval_surveys,
--   manual_adult_surveys, manual_larval_surveys, reset_requests,
--   user_permissions, licenses, signin_log, recovery_log, thresholds,
--   resurveys, interventions, monthly_data, locality_aliases, audit_log,
--   legacy_logins. (licenses, signin_log and recovery_log come from schema
--   v4 / v5; the file skips them cleanly if those were never run.)
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────────────
-- PART A · helpers  (defined here as well: schema v4 may never have been run)
-- ───────────────────────────────────────────────────────────────────────────
create or replace function public.my_username()
returns text language sql security definer stable set search_path = public as $$
  select username from public.profiles where id = auth.uid();
$$;
create or replace function public.is_approved()
returns boolean language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and status = 'approved');
$$;
revoke all on function public.my_username(), public.is_approved() from public;
grant execute on function public.my_username(), public.is_approved() to anon, authenticated;

-- Does the signed-in user own this survey row? (new rows carry user_id,
-- older rows only the username text, stored in any letter case)
create or replace function public.est_owns(p_user_id uuid, p_username text)
returns boolean language sql security definer stable set search_path = public as $$
  select auth.uid() is not null and (
    p_user_id = auth.uid()
    or (coalesce(p_username, '') <> '' and upper(p_username) = upper(coalesce(public.my_username(), '')))
  );
$$;
revoke all on function public.est_owns(uuid, text) from public;
grant execute on function public.est_owns(uuid, text) to anon, authenticated;

-- Who is acting, for audit rows and owner stamps
create or replace function public.est_actor()
returns text language sql security definer stable set search_path = public as $$
  select coalesce(nullif(public.my_username(), ''), auth.uid()::text, session_user::text);
$$;
revoke all on function public.est_actor() from public;
grant execute on function public.est_actor() to anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- PART B · privileges: anon loses everything except three log/request inserts
-- ───────────────────────────────────────────────────────────────────────────
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
do $$
declare t text; sq text;
begin
  foreach t in array array['signin_log','reset_requests','recovery_log'] loop      -- the three append-only tables (+ their id counters)
    if to_regclass('public.' || t) is null then continue; end if;                  -- signin_log / recovery_log exist only if v4 / v5 were run
    execute format('grant insert on public.%I to anon', t);
    sq := pg_get_serial_sequence('public.' || t, 'id');
    if sq is not null then execute format('grant usage, select on sequence %s to anon', sq); end if;
  end loop;
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;   -- RLS below decides per row
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.audit_log from authenticated;  grant select on public.audit_log to authenticated;
revoke all on public.legacy_logins from authenticated, anon, public;
do $$ begin if to_regclass('public.licenses') is not null then
  revoke all on public.licenses from authenticated; grant select on public.licenses to authenticated;   -- writes go through grant_license()
end if; end $$;

-- internal / trigger functions were callable by everyone (PostgreSQL default); each only if it exists
do $$
declare f text;
begin
  foreach f in array array['public._sync_one_auth_contact(uuid)','public.handle_new_user()','public.protect_profile_fields()',
                           'public.profiles_sync_contacts_trg()','public.stamp_survey_owner()','public.est_set_updated_at()'] loop
    if to_regprocedure(f) is not null then execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end if;
  end loop;
  -- signed-in users only (each checks is_admin() or acts on the caller's own account)
  foreach f in array array['public.grant_license(text, int, text, text)','public.revoke_license(text)','public.sync_auth_contacts()',
                           'public.delete_my_account()','public.is_pro()'] loop
    if to_regprocedure(f) is not null then
      execute 'revoke all on function ' || f || ' from public, anon';
      execute 'grant execute on function ' || f || ' to authenticated';
    end if;
  end loop;
end $$;
-- lookup_account stays callable by anon: the sign-in page needs it to turn a
-- username/phone into the address to send a code to (it only returns hints).

-- ───────────────────────────────────────────────────────────────────────────
-- PART C · profiles — the self-promotion hole
-- ───────────────────────────────────────────────────────────────────────────
-- Any request that comes through the API carries a JWT (anon or signed-in).
-- Only the SQL editor / auth service have none, and they may do anything.
create or replace function public.est_is_api_call()
returns boolean language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true), '') <> '' or session_user = 'authenticator';
$$;
-- guard runs for every update, whoever sends it; through the API only admins
-- may change role or status (the old guard let requests without a user through)
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and public.est_is_api_call()
     and not public.is_admin() then
    raise exception 'Only admins can change role or status';
  end if;
  if new.id is distinct from old.id then raise exception 'profile id is fixed'; end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields before update on public.profiles
  for each row execute procedure public.protect_profile_fields();

drop policy if exists "profiles: anon read"     on public.profiles;
drop policy if exists "profiles: anon update"   on public.profiles;
drop policy if exists "profiles: anon delete"   on public.profiles;
drop policy if exists "profiles: own read"      on public.profiles;
drop policy if exists "profiles: admin read"    on public.profiles;
drop policy if exists "profiles: own update"    on public.profiles;
drop policy if exists "profiles: admin update"  on public.profiles;
drop policy if exists "profiles: insert own"    on public.profiles;
drop policy if exists "profiles: admin delete"  on public.profiles;
create policy "profiles: own read"     on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles: admin read"   on public.profiles for select to authenticated using (public.is_admin());
create policy "profiles: own update"   on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles: admin update" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "profiles: insert own"   on public.profiles for insert to authenticated
  with check (auth.uid() = id and role = 'field' and status = 'pending');
create policy "profiles: admin delete" on public.profiles for delete to authenticated using (public.is_admin());

-- ───────────────────────────────────────────────────────────────────────────
-- PART D · the four survey tables
-- ───────────────────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: open read"   on public.%I', t, t);
    execute format('drop policy if exists "%s: open insert" on public.%I', t, t);
    execute format('drop policy if exists "%s: open update" on public.%I', t, t);
    execute format('drop policy if exists "%s: open delete" on public.%I', t, t);
    execute format('drop policy if exists "%s: approved read"  on public.%I', t, t);
    execute format('drop policy if exists "%s: approved add"   on public.%I', t, t);
    execute format('drop policy if exists "%s: own or admin edit"   on public.%I', t, t);
    execute format('drop policy if exists "%s: own or admin delete" on public.%I', t, t);
    execute format('create policy "%s: approved read" on public.%I for select to authenticated using (public.is_approved())', t, t);
    execute format('create policy "%s: approved add"  on public.%I for insert to authenticated with check (public.is_approved())', t, t);
    execute format('create policy "%s: own or admin edit" on public.%I for update to authenticated
                      using (public.is_admin() or public.est_owns(user_id, username))
                      with check (public.is_admin() or public.est_owns(user_id, username))', t, t);
    execute format('create policy "%s: own or admin delete" on public.%I for delete to authenticated
                      using (public.is_admin() or public.est_owns(user_id, username))', t, t);
  end loop;
end $$;

-- the owner stamp can no longer be skipped: a signed-in user's uploads always carry their id
create or replace function public.stamp_survey_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.user_id is null then new.user_id := auth.uid(); end if;
    if coalesce(new.username, '') = '' then new.username := coalesce(public.my_username(), ''); end if;
    -- a non-admin may not file a survey under someone else's name
    if not public.is_admin() and new.user_id <> auth.uid() then new.user_id := auth.uid(); end if;
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('drop trigger if exists stamp_owner on public.%I', t);
    execute format('create trigger stamp_owner before insert on public.%I for each row execute procedure public.stamp_survey_owner()', t);
  end loop;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- PART E · reference / programme tables: approved users read, admins write
-- ───────────────────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['thresholds','resurveys','interventions','monthly_data','locality_aliases'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('drop policy if exists "%s: approved read" on public.%I', t, t);
    execute format('drop policy if exists "%s: admin write"   on public.%I', t, t);
    execute format('create policy "%s: approved read" on public.%I for select to authenticated using (public.is_approved())', t, t);
    execute format('create policy "%s: admin write" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- PART F · accounts side tables
-- ───────────────────────────────────────────────────────────────────────────
-- user_permissions: a user sees their own row, admins manage all
drop policy if exists "user_permissions: open read"   on public.user_permissions;
drop policy if exists "user_permissions: open insert" on public.user_permissions;
drop policy if exists "user_permissions: open update" on public.user_permissions;
drop policy if exists "user_permissions: open delete" on public.user_permissions;
drop policy if exists "user_permissions: own read"    on public.user_permissions;
drop policy if exists "user_permissions: admin all"   on public.user_permissions;
create policy "user_permissions: own read"  on public.user_permissions for select to authenticated
  using (upper(username) = upper(coalesce(public.my_username(), '')));
create policy "user_permissions: admin all" on public.user_permissions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- reset_requests: anyone may file one (forgot password), only admins see or close them
drop policy if exists "reset_requests: open read"   on public.reset_requests;
drop policy if exists "reset_requests: open insert" on public.reset_requests;
drop policy if exists "reset_requests: open update" on public.reset_requests;
drop policy if exists "reset_requests: open delete" on public.reset_requests;
drop policy if exists "reset_requests: file"        on public.reset_requests;
drop policy if exists "reset_requests: admin all"   on public.reset_requests;
create policy "reset_requests: file"      on public.reset_requests for insert to anon, authenticated with check (true);
create policy "reset_requests: admin all" on public.reset_requests for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- signin_log / recovery_log: append-only for everyone, read by admins (only if these v4 / v5 tables exist)
do $$
declare t text;
begin
  foreach t in array array['signin_log','recovery_log'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: insert"     on public.%I', t, t);
    execute format('drop policy if exists "%s: admin read" on public.%I', t, t);
    execute format('create policy "%s: insert"     on public.%I for insert to anon, authenticated with check (true)', t, t);
    execute format('create policy "%s: admin read" on public.%I for select to authenticated using (public.is_admin())', t, t);
  end loop;
end $$;

-- licenses (v4): own/admin read only; no write path except grant_license()
do $$ begin if to_regclass('public.licenses') is not null then execute 'alter table public.licenses enable row level security'; end if; end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- PART G · audit_log: written by triggers, never by the browser
-- ───────────────────────────────────────────────────────────────────────────
drop policy if exists audit_log_all          on public.audit_log;
drop policy if exists "audit_log: admin read" on public.audit_log;
create policy "audit_log: admin read" on public.audit_log for select to authenticated using (public.is_admin());
-- (no insert/update/delete policy: the API cannot write it; the trigger below runs as the table owner)

create or replace function public.est_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_local text; v_before jsonb; v_after jsonb;
begin
  v_before := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_after  := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_local  := coalesce(coalesce(v_after, v_before)->>'local_id', coalesce(v_after, v_before)->>'id',
                       coalesce(v_after, v_before)->>'idx', coalesce(v_after, v_before)->>'username', '');
  insert into public.audit_log (actor, action, table_name, local_id, before, after)
  values (public.est_actor(), case tg_op when 'INSERT' then 'insert' when 'UPDATE' then 'edit' else 'delete' end,
          tg_table_name, v_local, v_before, v_after);
  return coalesce(new, old);
end;
$$;
revoke all on function public.est_audit() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys',
                           'thresholds','resurveys','interventions','monthly_data','locality_aliases','user_permissions'] loop
    execute format('drop trigger if exists est_audit on public.%I', t);
    execute format('create trigger est_audit after insert or update or delete on public.%I for each row execute procedure public.est_audit()', t);
  end loop;
end $$;
-- role/status changes on profiles are audited too
drop trigger if exists est_audit on public.profiles;
create trigger est_audit after update of role, status on public.profiles for each row execute procedure public.est_audit();

-- ───────────────────────────────────────────────────────────────────────────
-- PART H · helpers the pages need once anon can no longer read profiles
-- ───────────────────────────────────────────────────────────────────────────
-- sign-up form: "is this username free?"  (true/false only)
create or replace function public.username_available(p_username text)
returns boolean language sql security definer stable set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(username) = lower(trim(coalesce(p_username, ''))))
     and not exists (select 1 from public.legacy_logins where lower(username) = lower(trim(coalesce(p_username, ''))));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- sign-in by username: the address to sign in with (only for approved accounts
-- that have an e-mail; the same thing the pages used to read straight from profiles)
create or replace function public.signin_email_for(p_username text)
returns text language sql security definer stable set search_path = public, auth as $$
  select u.email from public.profiles p join auth.users u on u.id = p.id
   where lower(p.username) = lower(trim(coalesce(p_username, ''))) and p.status = 'approved'
   limit 1;
$$;
revoke all on function public.signin_email_for(text) from public;
grant execute on function public.signin_email_for(text) to anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- PART I · make sure RLS is on everywhere and no table is left open
-- ───────────────────────────────────────────────────────────────────────────
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- what should print: every table with rls = true and no policy that is "using (true)" for anything but the three inserts
select c.relname as table_name, c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r'
 order by 1;

-- ═══════════════════════════════════════════════════════════════════════════
-- EST v2.0 · UNDO for schema v10 · puts every table back the way it was
-- ═══════════════════════════════════════════════════════════════════════════
-- Restores the open policies and anon grants exactly as the earlier schema
-- files (v3, v4, v5, v6, v7, v8) created them, so the live apps work again
-- with the public anon key. Run it in the SQL editor if anything stops
-- working after v10. It keeps: the legacy accounts (v9), the audit triggers
-- (harmless — they only add rows) and the new helper functions.
-- The data is never touched.
-- ═══════════════════════════════════════════════════════════════════════════

-- privileges back to the Supabase defaults
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
revoke all on table public.legacy_logins from anon, authenticated;        -- this one was never open

-- profiles (schema v3 state)
drop policy if exists "profiles: own read"     on public.profiles;
drop policy if exists "profiles: admin read"   on public.profiles;
drop policy if exists "profiles: own update"   on public.profiles;
drop policy if exists "profiles: admin update" on public.profiles;
drop policy if exists "profiles: insert own"   on public.profiles;
drop policy if exists "profiles: admin delete" on public.profiles;
drop policy if exists "profiles: anon read"    on public.profiles;
drop policy if exists "profiles: anon update"  on public.profiles;
drop policy if exists "profiles: anon delete"  on public.profiles;
create policy "profiles: own read"     on public.profiles for select using (auth.uid() = id);
create policy "profiles: admin read"   on public.profiles for select using (public.is_admin());
create policy "profiles: own update"   on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles: admin update" on public.profiles for update using (public.is_admin());
create policy "profiles: insert own"   on public.profiles for insert with check (auth.uid() = id);
create policy "profiles: anon read"    on public.profiles for select to anon using (true);
create policy "profiles: anon update"  on public.profiles for update to anon using (true) with check (true);
create policy "profiles: anon delete"  on public.profiles for delete to anon using (true);

create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Only admins can change role or status';
  end if;
  return new;
end;
$$;

-- survey tables (schema v3 state)
do $$
declare t text;
begin
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    execute format('drop policy if exists "%s: approved read"      on public.%I', t, t);
    execute format('drop policy if exists "%s: approved add"       on public.%I', t, t);
    execute format('drop policy if exists "%s: own or admin edit"  on public.%I', t, t);
    execute format('drop policy if exists "%s: own or admin delete" on public.%I', t, t);
    execute format('drop policy if exists "%s: open read"   on public.%I', t, t);
    execute format('drop policy if exists "%s: open insert" on public.%I', t, t);
    execute format('drop policy if exists "%s: open update" on public.%I', t, t);
    execute format('drop policy if exists "%s: open delete" on public.%I', t, t);
    execute format('create policy "%s: open read"   on public.%I for select using (true)', t, t);
    execute format('create policy "%s: open insert" on public.%I for insert with check (true)', t, t);
    execute format('create policy "%s: open update" on public.%I for update using (true) with check (true)', t, t);
    execute format('create policy "%s: open delete" on public.%I for delete using (true)', t, t);
  end loop;
end $$;

create or replace function public.stamp_survey_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null and auth.uid() is not null then new.user_id := auth.uid(); end if;
  if (new.username is null or new.username = '') and auth.uid() is not null then
    new.username := coalesce(public.my_username(), '');
  end if;
  return new;
end;
$$;

-- reference tables (v6, v7, v8 state)
do $$
declare t text;
begin
  foreach t in array array['thresholds','resurveys','interventions','monthly_data','locality_aliases'] loop
    execute format('drop policy if exists "%s: approved read" on public.%I', t, t);
    execute format('drop policy if exists "%s: admin write"   on public.%I', t, t);
    execute format('drop policy if exists %I on public.%I', t || '_all', t);
    execute format('create policy %I on public.%I for all using (true) with check (true)', t || '_all', t);
  end loop;
end $$;

-- accounts side tables (v3 / v4 / v5 state)
drop policy if exists "user_permissions: own read"    on public.user_permissions;
drop policy if exists "user_permissions: admin all"   on public.user_permissions;
drop policy if exists "user_permissions: open read"   on public.user_permissions;
drop policy if exists "user_permissions: open insert" on public.user_permissions;
drop policy if exists "user_permissions: open update" on public.user_permissions;
drop policy if exists "user_permissions: open delete" on public.user_permissions;
create policy "user_permissions: open read"   on public.user_permissions for select using (true);
create policy "user_permissions: open insert" on public.user_permissions for insert with check (true);
create policy "user_permissions: open update" on public.user_permissions for update using (true) with check (true);
create policy "user_permissions: open delete" on public.user_permissions for delete using (true);

drop policy if exists "reset_requests: file"        on public.reset_requests;
drop policy if exists "reset_requests: admin all"   on public.reset_requests;
drop policy if exists "reset_requests: open read"   on public.reset_requests;
drop policy if exists "reset_requests: open insert" on public.reset_requests;
drop policy if exists "reset_requests: open update" on public.reset_requests;
drop policy if exists "reset_requests: open delete" on public.reset_requests;
create policy "reset_requests: open read"   on public.reset_requests for select using (true);
create policy "reset_requests: open insert" on public.reset_requests for insert with check (true);
create policy "reset_requests: open update" on public.reset_requests for update using (true) with check (true);
create policy "reset_requests: open delete" on public.reset_requests for delete using (true);

do $$
declare t text;
begin
  foreach t in array array['signin_log','recovery_log'] loop        -- only if these v4 / v5 tables exist
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "%s: insert"     on public.%I', t, t);
    execute format('drop policy if exists "%s: admin read" on public.%I', t, t);
    execute format('create policy "%s: insert"     on public.%I for insert with check (true)', t, t);
    execute format('create policy "%s: admin read" on public.%I for select using (public.is_admin())', t, t);
  end loop;
end $$;

-- audit_log (v8 state: the browser may write it again)
drop policy if exists "audit_log: admin read" on public.audit_log;
drop policy if exists audit_log_all on public.audit_log;
create policy audit_log_all on public.audit_log for all using (true) with check (true);

-- functions callable again as before v10 (each only if it exists)
do $$
declare f text;
begin
  foreach f in array array['public.is_pro()','public.grant_license(text, int, text, text)','public.revoke_license(text)'] loop
    if to_regprocedure(f) is not null then execute 'grant execute on function ' || f || ' to anon, authenticated'; end if;
  end loop;
end $$;

select 'undone: tables are open to the anon key again' as result;

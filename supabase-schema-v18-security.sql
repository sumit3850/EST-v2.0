-- ═══════════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v18 · SECURITY: login names, text guard, staff phones and duty GPS
-- ═══════════════════════════════════════════════════════════════════════════
-- Run in Supabase → SQL editor, AFTER supabase-schema-v16-team.sql and
-- supabase-schema-v17-joined-database.sql (order: v16, v17, v18).
-- Undo: supabase-schema-v18-security-undo.sql.  Safe to run twice.
-- (If v18 is run before v17, run it once more after v17 so the v17 patient
-- table gets the text guard too; nothing else depends on v17.)
--
-- 1. LOGIN NAMES
--    Until now a field login could change its own username (policy
--    "profiles: own update", v10), and the ownership checks — est_owns,
--    my_username, the duty log and the v17 patient lock — compare names
--    ignoring capitals. A worker could take another station's name, or the
--    same name with other capitals, and pass as that station. From now:
--      · only an admin (console) or the SQL editor may change a login name;
--        a field login that tries gets "Only an admin can change a login name";
--      · login names are unique ignoring capitals, in profiles and in
--        legacy_logins: "worker-1" is refused while "Worker-1" exists.
--    The file stops with a list if two existing names differ only in
--    capitals; rename one of them (Table editor → profiles) and run it again.
--
-- 2. TEXT GUARD (the database side of the console/phone clean-up)
--    Every table the apps write to refuses a value that contains an HTML tag
--    opening — "<" plus a name and then a space, "/" or ">" (such as <img …,
--    <svg/…, <b>), or "</", "<!", "<?" — in any text field, including inside
--    the survey JSON (zone, locality, house numbers, remarks, trap codes,
--    names…). "<5 larvae" and "HI<CI" are still fine. The four
--    survey tables also refuse a count that is not a number (pupae, larvae,
--    containers, houses, dips, man-hours, GPS…): 12, "12", "" and null pass;
--    "abc" and code do not. The last query of this file lists rows saved
--    earlier that the guard would refuse today, so they can be corrected
--    (an edit of such a row is refused until it is clean).
--
-- 3. STAFF PHONES AND DUTY GPS (v16 tables)
--    Every approved login could read every staff phone number and every
--    duty-log GPS point. From now:
--      · phone numbers live in a new table staff_contact: admins read and
--        write all; an inspector reads the numbers of the people under them
--        and their own; a worker reads only their own. The phone column
--        leaves staff (the numbers are copied first). staff itself — names,
--        IDs, who works under whom — stays readable by every approved login,
--        because the phones need it for the Team card.
--      · duty_log: admins read all; an inspector reads their own entries and
--        those of the people under them; a worker reads and writes only their
--        own entries, as before.
--    "Inspector" means: the staff row linked to the login (staff.username)
--    that other staff rows point at through inspector_id.
-- ═══════════════════════════════════════════════════════════════════════════

-- ───────────────────────────────────────────────────────────────────────────
-- 0 · prerequisites
-- ───────────────────────────────────────────────────────────────────────────
do $$ begin
  if to_regprocedure('public.is_admin()') is null or to_regprocedure('public.my_username()') is null or to_regprocedure('public.is_approved()') is null then
    raise exception 'run supabase-schema-v10-lockdown.sql and supabase-schema-v12-case-response.sql first';
  end if;
  if to_regclass('public.profiles') is null then raise exception 'public.profiles is missing'; end if;
  if to_regclass('public.staff') is null or to_regclass('public.duty_log') is null then
    raise exception 'run supabase-schema-v16-team.sql first (staff and duty_log are missing)';
  end if;
end $$;

-- as in v10: a request through the API carries a JWT; only the SQL editor and the auth service have none
create or replace function public.est_is_api_call()
returns boolean language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true), '') <> '' or session_user = 'authenticator';
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 1 · LOGIN NAMES
-- ───────────────────────────────────────────────────────────────────────────
-- 1a. names that differ only in capitals must be sorted out by hand first
do $$
declare dup text;
begin
  select string_agg(names, '; ') into dup from (
    select string_agg(username, ' / ' order by username) as names
      from public.profiles where coalesce(username, '') <> ''
     group by lower(username) having count(*) > 1) d;
  if dup is not null then
    raise exception 'profiles: these login names differ only in capitals: %. Rename one of each pair (Table editor → profiles) and run this file again.', dup;
  end if;
  if to_regclass('public.legacy_logins') is not null then
    select string_agg(names, '; ') into dup from (
      select string_agg(username, ' / ' order by username) as names
        from public.legacy_logins group by lower(username) having count(*) > 1) d;
    if dup is not null then
      raise exception 'legacy_logins: these login names differ only in capitals: %. Remove one of each pair and run this file again.', dup;
    end if;
  end if;
end $$;

-- 1b. unique ignoring capitals (a signup, a legacy_set() or an admin rename that collides is refused)
create unique index if not exists profiles_username_ci_key on public.profiles (lower(username)) where coalesce(username, '') <> '';
do $$ begin
  if to_regclass('public.legacy_logins') is not null then
    create unique index if not exists legacy_logins_username_ci_key on public.legacy_logins (lower(username));
  end if;
end $$;

-- 1c. the v10 guard on profiles, now also for the login name
create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status)
     and public.est_is_api_call()
     and not public.is_admin() then
    raise exception 'Only admins can change role or status';
  end if;
  if new.username is distinct from old.username
     and public.est_is_api_call()
     and not public.is_admin() then
    raise exception 'Only an admin can change a login name';
  end if;
  if new.id is distinct from old.id then raise exception 'profile id is fixed'; end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields before update on public.profiles
  for each row execute procedure public.protect_profile_fields();

-- ───────────────────────────────────────────────────────────────────────────
-- 2 · STAFF PHONES AND DUTY GPS
-- ───────────────────────────────────────────────────────────────────────────
-- the staff row of the signed-in login, and "does this login supervise that username?"
create or replace function public.est_my_staff_id()
returns uuid language sql security definer stable set search_path = public as $$
  select s.id from public.staff s
   where coalesce(s.username, '') <> '' and coalesce(public.my_username(), '') <> ''
     and lower(s.username) = lower(public.my_username())
   order by s.active desc, s.created_at limit 1;
$$;
create or replace function public.est_supervises(p_username text)
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce(p_username, '') <> '' and exists (
    select 1 from public.staff w
     where w.inspector_id is not null and w.inspector_id = public.est_my_staff_id()
       and lower(coalesce(w.username, '')) = lower(p_username));
$$;
revoke all on function public.est_my_staff_id(), public.est_supervises(text) from public, anon;
grant execute on function public.est_my_staff_id(), public.est_supervises(text) to authenticated;

create table if not exists public.staff_contact (
  staff_id   uuid primary key references public.staff(id) on delete cascade,
  phone      text,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.staff_contact enable row level security;
drop policy if exists "staff_contact: admin all"        on public.staff_contact;
drop policy if exists "staff_contact: own or team read" on public.staff_contact;
create policy "staff_contact: admin all" on public.staff_contact for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "staff_contact: own or team read" on public.staff_contact for select to authenticated
  using (public.is_approved() and exists (
    select 1 from public.staff s where s.id = staff_contact.staff_id and coalesce(s.username, '') <> ''
       and (lower(s.username) = lower(coalesce(public.my_username(), '')) or public.est_supervises(s.username))));
revoke all on public.staff_contact from public, anon;
grant select, insert, update, delete on public.staff_contact to authenticated;   -- the policies decide who may

-- move the numbers out of staff
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff' and column_name = 'phone') then
    insert into public.staff_contact (staff_id, phone, updated_by)
      select id, phone, 'v18' from public.staff where coalesce(phone, '') <> ''
      on conflict (staff_id) do update set phone = excluded.phone where coalesce(staff_contact.phone, '') = '';
    alter table public.staff drop column phone;
  end if;
end $$;

-- duty log: own rows, the rows of the people under me, or everything for an admin
drop policy if exists "duty_log: approved read"    on public.duty_log;
drop policy if exists "duty_log: own or team read" on public.duty_log;
create policy "duty_log: own or team read" on public.duty_log for select to authenticated
  using (public.is_admin() or (public.is_approved() and coalesce(username, '') <> ''
         and (upper(username) = upper(coalesce(public.my_username(), '')) or public.est_supervises(username))));

-- ───────────────────────────────────────────────────────────────────────────
-- 3 · TEXT GUARD
-- ───────────────────────────────────────────────────────────────────────────
-- the tables the apps write to (derived v17 tables are filled by the database itself from these)
create or replace function public.est_guarded_tables() returns text[] language sql immutable as $$
  select array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys',
               'profiles','reset_requests','signin_log','recovery_log','user_permissions','licenses',
               'thresholds','resurveys','interventions','monthly_data','locality_aliases','localities_master',
               'cases','response_tasks','followups','ovitraps','ovitrap_readings','lighttrap_readings',
               'breeding_sites','site_observations','ews_alerts',
               'staff','staff_contact','duty_log','house_rechecks','app_settings','case_patient'];
$$;
-- survey JSON keys that must hold numbers
create or replace function public.est_count_keys() returns text[] language sql immutable as $$
  select array['pupae','pupal','larvae','positive','containers','examined','dips','rooms','indoor','outdoor',
               'hours','dissected','total','count','collectors','eggs','manHours',
               'totalMosq','totalPositive','totalContainers','totalPupalContainers','totalPupae','totalManHours',
               'totalLarvae','totalDips','housesExamined','totNonCulex','totCulex','cxPupae','cxLarvae','anPupae','anLarvae',
               'lat','lng','gpsAccuracy'];
$$;

-- what counts as a tag opening: "<" plus a name and then a space, "/" or ">", or "</", "<!", "<?"
create or replace function public.est_tag_pattern() returns text language sql immutable as $$
  select '<(/|!|\?|[A-Za-z][A-Za-z0-9-]*[[:space:]/>])'::text;
$$;
-- any text field, top level or inside JSON, that contains a tag (the trigger functions run as the owner so the
-- helpers above stay closed to the API roles; they only look at the new row)
create or replace function public.est_guard_text()
returns trigger language plpgsql security definer set search_path = public as $$
declare bad text;
begin
  select e.k into bad from jsonb_each_text(to_jsonb(new)) as e(k, v) where e.v ~ public.est_tag_pattern() limit 1;
  if bad is not null then
    raise exception 'EST: the value of "%" in % contains an HTML tag (a "<" that opens a tag) and was not saved', bad, tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- walk a survey JSON: a count key holding text that is not a number
create or replace function public.est_jsonb_bad_number(j jsonb, keys text[])
returns text language plpgsql immutable as $$
declare k text; v jsonb; found text;
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) = 'object' then
    for k, v in select * from jsonb_each(j) loop
      if k = any(keys) and jsonb_typeof(v) = 'string' and not ((v #>> '{}') ~ '^\s*-?[0-9]*([.][0-9]+)?\s*$') then
        return k || ' = ' || left(v #>> '{}', 40);
      end if;
      if jsonb_typeof(v) in ('object', 'array') then
        found := public.est_jsonb_bad_number(v, keys);
        if found is not null then return found; end if;
      end if;
    end loop;
  elsif jsonb_typeof(j) = 'array' then
    for v in select * from jsonb_array_elements(j) loop
      found := public.est_jsonb_bad_number(v, keys);
      if found is not null then return found; end if;
    end loop;
  end if;
  return null;
end;
$$;
create or replace function public.est_guard_survey()
returns trigger language plpgsql security definer set search_path = public as $$
declare bad text;
begin
  bad := public.est_jsonb_bad_number(new.data, public.est_count_keys());
  if bad is not null then
    raise exception 'EST: "%" in % must be a number (got "%") and was not saved', split_part(bad, ' = ', 1), tg_table_name, split_part(bad, ' = ', 2)
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array public.est_guarded_tables() loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists est_guard_text on public.%I', t);
    execute format('create trigger est_guard_text before insert or update on public.%I for each row execute procedure public.est_guard_text()', t);
  end loop;
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists est_guard_survey on public.%I', t);
    execute format('create trigger est_guard_survey before insert or update on public.%I for each row execute procedure public.est_guard_survey()', t);
  end loop;
end $$;

-- rows saved before this file that the guard would refuse today (SQL editor only)
create or replace function public.est_guard_report()
returns table (tbl text, row_id text, problem text) language plpgsql security definer set search_path = public as $$
declare t text; k text[] := public.est_count_keys();
begin
  foreach t in array public.est_guarded_tables() loop
    if to_regclass('public.' || t) is null then continue; end if;
    return query execute format(
      $q$select %L::text, coalesce(to_jsonb(r)->>'id', to_jsonb(r)->>'key', to_jsonb(r)->>'username', '?')::text, ('looks like HTML in ' || e.k)::text
           from public.%I r, lateral jsonb_each_text(to_jsonb(r)) e(k, v) where e.v ~ %L$q$, t, t, public.est_tag_pattern());
  end loop;
  foreach t in array array['adult_surveys','larval_surveys','manual_adult_surveys','manual_larval_surveys'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    return query execute format(
      $q$select %L::text, r.id::text, ('not a number: ' || public.est_jsonb_bad_number(r.data, %L::text[]))::text
           from public.%I r where public.est_jsonb_bad_number(r.data, %L::text[]) is not null$q$, t, k, t, k);
  end loop;
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 4 · no default grants on the internal functions
-- ───────────────────────────────────────────────────────────────────────────
revoke all on function public.est_is_api_call(), public.protect_profile_fields(), public.est_guarded_tables(), public.est_count_keys(), public.est_tag_pattern(),
  public.est_guard_text(), public.est_jsonb_bad_number(jsonb, text[]), public.est_guard_survey(), public.est_guard_report()
  from public, anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 5 · what changed, and the rows to clean (expected: no rows)
-- ───────────────────────────────────────────────────────────────────────────
select (select count(*) from pg_trigger where tgname in ('est_guard_text', 'est_guard_survey') and not tgisinternal)      as guard_triggers,
       (select count(*) from pg_indexes where schemaname = 'public' and indexname in ('profiles_username_ci_key', 'legacy_logins_username_ci_key')) as unique_name_indexes,
       (select count(*) from public.staff_contact)                                                                          as phone_numbers,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff' and column_name = 'phone') as staff_still_has_phone,
       (select count(*) from pg_policy where polrelid = 'public.duty_log'::regclass and polname = 'duty_log: own or team read') as duty_policy;
select * from public.est_guard_report() order by 1, 2;

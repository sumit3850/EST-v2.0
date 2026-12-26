-- EST v2.0 · undo for schema v18 (security). Run after v18 only; v16 and v17 stay as they are.
-- Puts back: the v10 profile guard (a field login may change its own username again), no unique
-- login-name indexes, no text guard, phone numbers on staff, duty log readable by every approved login.

-- 1 · login names
drop index if exists public.profiles_username_ci_key;
drop index if exists public.legacy_logins_username_ci_key;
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

-- 2 · text guard
do $$
declare r record;
begin
  for r in select tgrelid::regclass as rel, tgname from pg_trigger where tgname in ('est_guard_text', 'est_guard_survey') and not tgisinternal loop
    execute format('drop trigger if exists %I on %s', r.tgname, r.rel);
  end loop;
end $$;
drop function if exists public.est_guard_report();
drop function if exists public.est_guard_survey();
drop function if exists public.est_guard_text();
drop function if exists public.est_jsonb_bad_number(jsonb, text[]);
drop function if exists public.est_count_keys();
drop function if exists public.est_tag_pattern();
drop function if exists public.est_guarded_tables();

-- 3 · phone numbers back on staff; duty log as in v16
do $$ begin
  if to_regclass('public.staff') is not null then
    alter table public.staff add column if not exists phone text;
    if to_regclass('public.staff_contact') is not null then
      update public.staff s set phone = c.phone from public.staff_contact c where c.staff_id = s.id and coalesce(c.phone, '') <> '';
    end if;
  end if;
  if to_regclass('public.duty_log') is not null then
    drop policy if exists "duty_log: own or team read" on public.duty_log;
    drop policy if exists "duty_log: approved read"    on public.duty_log;
    create policy "duty_log: approved read" on public.duty_log for select to authenticated using (public.is_approved());
  end if;
end $$;
drop table if exists public.staff_contact;
drop function if exists public.est_supervises(text);
drop function if exists public.est_my_staff_id();

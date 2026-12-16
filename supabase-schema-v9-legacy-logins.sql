-- ═══════════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v9 · LEGACY LOGINS MOVE INTO THE DATABASE
-- ═══════════════════════════════════════════════════════════════════════════
-- What this does
--   The four station logins that today live as plain text in the code
--   (app.html VALID_USERS, config.json, signin.html, dashboard) become real
--   Supabase accounts. Each gets:
--     • a row in public.legacy_logins  — username, bcrypt hash of the PIN, role
--     • an auth.users account          — e-mail  legacy-<username>@est-andaman.in,
--                                        a random 40-character password that only
--                                        the database knows
--     • a public.profiles row          — role admin/field, status approved
--   The apps keep the SAME username + PIN boxes. Behind them they call
--   legacy_login(username, pin); when the PIN is right the function hands back
--   the account's e-mail + password for one Supabase sign-in, so every request
--   afterwards runs as a real signed-in user (role "authenticated") instead of
--   the public anon key. That is what lets schema v10 close the anon key.
--
--   Brute force: 5 wrong PINs lock the login for 15 minutes.
--   The 4-digit PINs themselves are still weak — changing them is your step.
--
-- Safe to run BEFORE v10 and before the new app code: it only adds accounts.
-- Re-running is safe (re-run = reset the PIN and rotate the hidden password).
--
-- HOW TO RUN
--   1. Supabase → SQL editor → paste this whole file.
--   2. In PART D at the bottom replace every  '<PIN>'  with the real PIN for
--      that user (keep the quotes). Do not commit this file with PINs in it.
--   3. Run. Expected result: 4 rows "login_username | login_role | approved".
--   4. Check Authentication → Users: four users ending @est-andaman.in.
-- ═══════════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────────────────────────────────────────────────────────
-- PART A · the table (never readable from the apps; only the functions below)
-- ───────────────────────────────────────────────────────────────────────────
create table if not exists public.legacy_logins (
  username      text primary key,                 -- as typed in the app (case kept for display)
  pin_hash      text not null,                    -- bcrypt(PIN)
  role          text not null default 'field' check (role in ('admin','field')),
  auth_email    text not null unique,             -- legacy-<username>@est-andaman.in
  auth_secret   text not null,                    -- random password of the auth.users account
  enabled       boolean not null default true,
  failed_count  int not null default 0,
  locked_until  timestamptz,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.legacy_logins enable row level security;
revoke all on table public.legacy_logins from public, anon, authenticated;
-- (no policies on purpose: nobody reads it through the API)

-- ───────────────────────────────────────────────────────────────────────────
-- PART B · admin-side: create / reset a legacy login (runs only from the SQL
-- editor or by a signed-in admin)
-- ───────────────────────────────────────────────────────────────────────────
drop function if exists public.legacy_set(text, text, text);
create or replace function public.legacy_set(p_username text, p_pin text, p_role text default 'field')
returns table (login_username text, login_role text, profile_status text)
language plpgsql security definer set search_path = public, auth, extensions as $$
#variable_conflict use_column
declare
  v_user   text := trim(coalesce(p_username, ''));
  v_email  text;
  v_secret text;
  v_uid    uuid;
begin
  if v_user = '' or coalesce(p_pin, '') = '' then raise exception 'username and PIN are required'; end if;
  if p_pin like '<%>' or p_pin ilike '%pin%' then raise exception 'replace <PIN> with the real PIN for % before running', v_user; end if;
  if p_role not in ('admin', 'field') then raise exception 'role must be admin or field'; end if;
  -- callable from the SQL editor (no JWT) or by an approved admin; never by anon
  -- through the API (any JWT present) only an approved admin may call this; the SQL editor always may
  if (coalesce(current_setting('request.jwt.claims', true), '') <> '' or session_user = 'authenticator')
     and not public.is_admin() then raise exception 'admins only'; end if;

  v_email  := 'legacy-' || lower(regexp_replace(v_user, '[^A-Za-z0-9_.-]', '', 'g')) || '@est-andaman.in';
  v_secret := encode(extensions.gen_random_bytes(30), 'base64');

  -- 1. the auth account (create or rotate its password)
  select u.id into v_uid from auth.users u where lower(u.email) = v_email;
  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            email_change_token_current, phone_change, phone_change_token, reauthentication_token, is_sso_user)
    values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
            extensions.crypt(v_secret, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('username', v_user, 'legacy', true), now(), now(),
            '', '', '', '', '', '', '', '', false);
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text,
            jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  else
    update auth.users set encrypted_password = extensions.crypt(v_secret, extensions.gen_salt('bf')), updated_at = now() where id = v_uid;
  end if;

  -- 2. the profile (handle_new_user may already have made a pending one)
  insert into public.profiles (id, username, full_name, role, status)
  values (v_uid, v_user, v_user, p_role, 'approved')
  on conflict (id) do update set username = excluded.username, role = excluded.role, status = 'approved';

  -- 3. the login row
  insert into public.legacy_logins as l (username, pin_hash, role, auth_email, auth_secret)
  values (v_user, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), p_role, v_email, v_secret)
  on conflict (username) do update
     set pin_hash = excluded.pin_hash, role = excluded.role, auth_email = excluded.auth_email,
         auth_secret = excluded.auth_secret, enabled = true, failed_count = 0, locked_until = null, updated_at = now();

  return query select l.username, l.role, p.status from public.legacy_logins l join public.profiles p on p.id = v_uid where l.username = v_user;
end;
$$;
revoke all on function public.legacy_set(text, text, text) from public, anon;
grant execute on function public.legacy_set(text, text, text) to authenticated;   -- body re-checks is_admin()

-- disable (or re-enable) a legacy login without deleting its history
create or replace function public.legacy_enable(p_username text, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  -- through the API (any JWT present) only an approved admin may call this; the SQL editor always may
  if (coalesce(current_setting('request.jwt.claims', true), '') <> '' or session_user = 'authenticator')
     and not public.is_admin() then raise exception 'admins only'; end if;
  update public.legacy_logins set enabled = p_enabled, updated_at = now() where lower(username) = lower(trim(p_username));
  return found;
end;
$$;
revoke all on function public.legacy_enable(text, boolean) from public, anon;
grant execute on function public.legacy_enable(text, boolean) to authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- PART C · app-side: the one function the public anon key may call
-- ───────────────────────────────────────────────────────────────────────────
create or replace function public.legacy_login(p_username text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.legacy_logins;
begin
  select * into r from public.legacy_logins where lower(username) = lower(trim(coalesce(p_username, '')));
  if r is null or not r.enabled then
    perform pg_sleep(0.3);                                          -- same timing as a wrong PIN
    return jsonb_build_object('ok', false, 'reason', 'bad_login');
  end if;
  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'until', r.locked_until);
  end if;
  if extensions.crypt(coalesce(p_pin, ''), r.pin_hash) <> r.pin_hash then
    update public.legacy_logins
       set failed_count = failed_count + 1,
           locked_until = case when failed_count + 1 >= 5 then now() + interval '15 minutes' else null end,
           updated_at = now()
     where username = r.username;
    perform pg_sleep(0.3);
    return jsonb_build_object('ok', false, 'reason', 'bad_login');
  end if;
  update public.legacy_logins set failed_count = 0, locked_until = null, last_login_at = now(), updated_at = now() where username = r.username;
  return jsonb_build_object('ok', true, 'username', r.username, 'role', r.role, 'email', r.auth_email, 'secret', r.auth_secret);
end;
$$;
revoke all on function public.legacy_login(text, text) from public;
grant execute on function public.legacy_login(text, text) to anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- PART D · YOUR PART — type the real PINs here, then run. Never commit PINs.
-- ───────────────────────────────────────────────────────────────────────────
select * from public.legacy_set('ANIENTO',  '<PIN>', 'admin');
select * from public.legacy_set('Sumit-1',  '<PIN>', 'field');   -- make this 'admin' if Sumit-1 should open the dashboard too
select * from public.legacy_set('Shiva-1',  '<PIN>', 'field');
select * from public.legacy_set('Shivan-1', '<PIN>', 'field');

-- Later, to change a PIN:      select * from public.legacy_set('Shiva-1', '<new PIN>', 'field');
-- To switch a login off:       select public.legacy_enable('Shiva-1', false);

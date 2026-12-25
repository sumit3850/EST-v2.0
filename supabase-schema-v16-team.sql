-- EST v2.0 · schema v16 · team performance (inspectors, workers, duty log, scoring settings)
-- Run in Supabase → SQL editor. Undo: supabase-schema-v16-team-undo.sql
--
-- staff        one row per person: Malaria Inspector (MI-01 …), Surveillance Worker (SW-01 …), Insect
--              Collector (IC-01 …) or any role added later from the console (app_settings.team_roles);
--              a worker row points at its inspector; `username` is the EST login the person uses,
--              which is how surveys, trap cycles, case tasks and follow-ups are matched to them.
-- duty_log     one row per person per day from the phone: field / office / leave / holiday / absent.
--              A saved survey also marks the day as "field" automatically.
-- app_settings small JSON settings shared by console and phones (here: team_scoring weights).
-- No names, IDs or PINs live in the code or the repository: all of that is data in these tables.

do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'is_admin') then
    raise exception 'public.is_admin() is missing — run supabase-schema-v12-case-response.sql first';
  end if;
end $$;

-- ── staff ───────────────────────────────────────────────────────────────
create table if not exists public.staff (
  id            uuid primary key default gen_random_uuid(),
  staff_code    text not null unique,                     -- MI-01, SW-07, IC-02 … given by the console: role prefix + running number
  role          text not null,                             -- role prefix from app_settings.team_roles: MI, SW, IC … (the console can add roles)
  name          text not null,
  username      text,                                      -- EST login (matches surveys.savedBy, tasks.assigned_to …)
  inspector_id  uuid references public.staff(id) on delete set null,   -- field staff: their supervisor (a Malaria Inspector)
  district      text,
  phone         text,
  daily_target  integer,                                   -- houses per field day; null = the value in team_scoring
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  created_by    text,
  updated_at    timestamptz
);
create unique index if not exists staff_username_key on public.staff (lower(username)) where username is not null;
create index if not exists staff_inspector_idx on public.staff (inspector_id);

alter table public.staff enable row level security;
drop policy if exists "staff: approved read" on public.staff;
drop policy if exists "staff: admin write"   on public.staff;
create policy "staff: approved read" on public.staff for select to authenticated using (public.is_approved());
create policy "staff: admin write"   on public.staff for all    to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.staff to authenticated;
grant insert, update, delete on public.staff to authenticated;   -- the policies above decide who may

-- ── duty log ────────────────────────────────────────────────────────────
create table if not exists public.duty_log (
  id          uuid primary key default gen_random_uuid(),
  username    text not null,
  duty_date   date not null,
  status      text not null check (status in ('field','office','leave','holiday','absent')),
  note        text,
  lat         double precision,
  lng         double precision,
  source      text,                                        -- 'phone' (tapped) or 'survey' (set when a survey was saved)
  created_at  timestamptz not null default now(),
  created_by  text,
  unique (username, duty_date)
);
create index if not exists duty_log_date_idx on public.duty_log (duty_date desc);

alter table public.duty_log enable row level security;
drop policy if exists "duty_log: approved read"   on public.duty_log;
drop policy if exists "duty_log: field own"       on public.duty_log;
drop policy if exists "duty_log: field own update" on public.duty_log;
drop policy if exists "duty_log: admin write"     on public.duty_log;
create policy "duty_log: approved read"    on public.duty_log for select to authenticated using (public.is_approved());
create policy "duty_log: field own"        on public.duty_log for insert to authenticated
  with check (public.is_approved() and upper(coalesce(username, '')) = upper(coalesce(public.my_username(), '')));
create policy "duty_log: field own update" on public.duty_log for update to authenticated
  using (public.is_approved() and upper(coalesce(username, '')) = upper(coalesce(public.my_username(), '')))
  with check (public.is_approved() and upper(coalesce(username, '')) = upper(coalesce(public.my_username(), '')));
create policy "duty_log: admin write"      on public.duty_log for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.duty_log to authenticated;

-- ── shared settings (JSON) ──────────────────────────────────────────────
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.app_settings enable row level security;
drop policy if exists "app_settings: approved read" on public.app_settings;
drop policy if exists "app_settings: admin write"   on public.app_settings;
create policy "app_settings: approved read" on public.app_settings for select to authenticated using (public.is_approved());
create policy "app_settings: admin write"   on public.app_settings for all    to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.app_settings to authenticated;

-- default scoring method: domain weights (sum 100), prior strengths for shrinkage, z clip, GPS limit (the console's Team → Scoring form edits these)
insert into public.app_settings (key, value) values ('team_scoring', jsonb_build_object(
  'wOutput', 30, 'wAttendance', 25, 'wTimeliness', 20, 'wDetection', 15, 'wQuality', 10,
  'priorDays', 3, 'priorEvents', 5, 'clipZ', 2.5, 'gpsGoodM', 15,
  'dailyTarget', 20, 'sundayOff', true, 'inspectorTeamShare', 0.6
)) on conflict (key) do nothing;
insert into public.app_settings (key, value) values ('team_roles', '[{"code":"MI","name":"Malaria Inspector","kind":"supervisor"},{"code":"SW","name":"Surveillance Worker","kind":"larval"},{"code":"IC","name":"Insect Collector","kind":"entomology"}]'::jsonb)
on conflict (key) do nothing;
-- the console also writes 'team_scores' here: the current week's standardised scores per login, read by the phones

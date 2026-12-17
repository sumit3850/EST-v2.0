-- ═══════════════════════════════════════════════════════════════════════
-- EST v2.0 · schema v12 · CASE-BASED RESPONSE (dengue / malaria / chikungunya)
-- ═══════════════════════════════════════════════════════════════════════
-- Two new tables:
--   cases           one row per reported case: date, disease, district,
--                   locality, address text, source, optional reference no,
--                   a map point (centre of that locality's past survey GPS
--                   points, a point tapped on the map, or the first house of
--                   the response survey) and a response radius (default 400 m).
--                   No patient name or phone number is stored.
--   response_tasks  one task per case: "Survey around case, within 48 h",
--                   assigned to the station / team of that locality, due 48 h
--                   after the case was entered. The field app closes it with
--                   the larval survey that was done around the case.
--
-- Access (follows the v10 lock-down):
--   anon                      nothing
--   signed-in, approved       read both tables
--   admin (dashboard)         add / edit / delete both tables
--   field worker              may close a task assigned to them (status,
--                             survey id, done by / at) and set the exact point
--                             of that task's case (lat, lng, point source) —
--                             nothing else on either table
--   audit_log                 every change is written by the v10 trigger
--
-- Run after v10. Safe to re-run. Undo: supabase-schema-v12-case-response-undo.sql
-- ═══════════════════════════════════════════════════════════════════════

-- is_admin() comes from an earlier schema; defined here only if it is missing
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'is_admin') then
    execute $f$create function public.is_admin() returns boolean language sql security definer stable set search_path = public as
      'select exists(select 1 from public.profiles where id = auth.uid() and role = ''admin'' and status = ''approved'')'$f$;
    execute 'revoke all on function public.is_admin() from public';
    execute 'grant execute on function public.is_admin() to anon, authenticated';
  end if;
end $$;

-- ── tables ──────────────────────────────────────────────────────────────
create table if not exists public.cases (
  id            uuid primary key default gen_random_uuid(),
  case_ref      text,                                   -- hospital / IDSP reference, optional
  disease       text not null check (disease in ('dengue','malaria','chikungunya','other')),
  case_date     date not null,                          -- date of onset or of report
  district      text not null,
  locality      text not null,
  address       text,
  source        text check (source in ('hospital','idsp','other')),
  lat           double precision,
  lng           double precision,
  point_source  text not null default 'locality' check (point_source in ('locality','map','house','none')),
  radius_m      integer not null default 400 check (radius_m between 50 and 2000),
  notes         text,
  created_by    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists cases_date_idx on public.cases (case_date desc);
create index if not exists cases_place_idx on public.cases (district, locality);

create table if not exists public.response_tasks (
  id            uuid primary key default gen_random_uuid(),
  case_id       uuid not null references public.cases(id) on delete cascade,
  task          text not null default 'Survey around case, within 48 h',
  assigned_to   text,                                   -- station / team / username of the field login
  district      text,
  locality      text,
  due_at        timestamptz not null,
  status        text not null default 'pending' check (status in ('pending','done','cancelled')),
  survey_id     text,                                   -- local id of the larval survey that closed the task
  done_by       text,
  done_at       timestamptz,
  created_by    text,
  created_at    timestamptz not null default now()
);
create index if not exists response_tasks_case_idx on public.response_tasks (case_id);
create index if not exists response_tasks_assigned_idx on public.response_tasks (upper(assigned_to), status);

-- ── privileges ──────────────────────────────────────────────────────────
revoke all on public.cases, public.response_tasks from anon;
grant select, insert, update, delete on public.cases, public.response_tasks to authenticated;

-- ── row level security ──────────────────────────────────────────────────
alter table public.cases enable row level security;
alter table public.response_tasks enable row level security;

drop policy if exists "cases: approved read" on public.cases;
drop policy if exists "cases: admin write"   on public.cases;
drop policy if exists "cases: field point"   on public.cases;
create policy "cases: approved read" on public.cases for select to authenticated using (public.is_approved());
create policy "cases: admin write"   on public.cases for all    to authenticated using (public.is_admin()) with check (public.is_admin());
-- a field worker may update a case that has a task assigned to them (the trigger below limits the columns)
create policy "cases: field point"   on public.cases for update to authenticated
  using (public.is_approved() and exists (select 1 from public.response_tasks t where t.case_id = cases.id and upper(coalesce(t.assigned_to, '')) = upper(coalesce(public.my_username(), ''))))
  with check (public.is_approved());

drop policy if exists "response_tasks: approved read" on public.response_tasks;
drop policy if exists "response_tasks: admin write"   on public.response_tasks;
drop policy if exists "response_tasks: field close"   on public.response_tasks;
create policy "response_tasks: approved read" on public.response_tasks for select to authenticated using (public.is_approved());
create policy "response_tasks: admin write"   on public.response_tasks for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "response_tasks: field close"   on public.response_tasks for update to authenticated
  using (public.is_approved() and upper(coalesce(assigned_to, '')) = upper(coalesce(public.my_username(), '')))
  with check (public.is_approved());

-- ── field workers may change only the closing columns ───────────────────
create or replace function public.guard_case_response_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then
    if tg_table_name = 'cases' then new.updated_at := now(); end if;
    return new;
  end if;
  if tg_table_name = 'cases' then
    if new.case_ref is distinct from old.case_ref or new.disease is distinct from old.disease or new.case_date is distinct from old.case_date
       or new.district is distinct from old.district or new.locality is distinct from old.locality or new.address is distinct from old.address
       or new.source is distinct from old.source or new.radius_m is distinct from old.radius_m or new.notes is distinct from old.notes
       or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'field logins may only set the case point';
    end if;
    if new.point_source not in ('house','map') then raise exception 'field logins set the point from a house'; end if;
    new.updated_at := now();
  else
    if new.case_id is distinct from old.case_id or new.task is distinct from old.task or new.assigned_to is distinct from old.assigned_to
       or new.district is distinct from old.district or new.locality is distinct from old.locality or new.due_at is distinct from old.due_at
       or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
      raise exception 'field logins may only close the task';
    end if;
    if new.status = 'cancelled' then raise exception 'only an admin may cancel a task'; end if;
    if new.status = 'done' then
      new.done_by := coalesce(public.my_username(), new.done_by);
      new.done_at := coalesce(new.done_at, now());
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_case_edit on public.cases;
create trigger guard_case_edit before update on public.cases for each row execute procedure public.guard_case_response_edit();
drop trigger if exists guard_task_edit on public.response_tasks;
create trigger guard_task_edit before update on public.response_tasks for each row execute procedure public.guard_case_response_edit();

-- ── audit (the v10 trigger function; skipped cleanly if v10 was never run) ──
do $$ begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'est_audit') then
    execute 'drop trigger if exists est_audit on public.cases';
    execute 'create trigger est_audit after insert or update or delete on public.cases for each row execute procedure public.est_audit()';
    execute 'drop trigger if exists est_audit on public.response_tasks';
    execute 'create trigger est_audit after insert or update or delete on public.response_tasks for each row execute procedure public.est_audit()';
  end if;
end $$;

select 'v12 case response applied' as result;

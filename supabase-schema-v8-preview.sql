-- EST v3 preview — audit trail, locality aliases and updated_at on the survey tables.
-- Run once in the Supabase SQL Editor (safe to re-run). Nothing here changes survey data.

-- 1. Audit log of dashboard edits / deletes (a deleted survey's full record is kept in "before")
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      text,
  action     text not null,              -- insert | edit | delete
  table_name text not null,
  local_id   text not null,
  before     jsonb,
  after      jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_rec_idx on public.audit_log (table_name, local_id);

-- 2. Locality aliases: several spellings of one place grouped under one name on the dashboard
create table if not exists public.locality_aliases (
  id         bigint generated always as identity primary key,
  district   text not null,
  alias      text not null,
  canonical  text not null,
  created_by text,
  created_at timestamptz not null default now(),
  unique (district, alias)
);

-- 3. updated_at on the four survey tables, maintained by a trigger
create or replace function public.est_set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
do $$
declare t text;
begin
  foreach t in array array['larval_surveys','adult_surveys','manual_larval_surveys','manual_adult_surveys'] loop
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('drop trigger if exists %I on public.%I', t||'_set_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute procedure public.est_set_updated_at()', t||'_set_updated_at', t);
  end loop;
end $$;

-- 4. Access: same open policy as the other preview tables (tighten with the lock-down later)
alter table public.audit_log enable row level security;
alter table public.locality_aliases enable row level security;
drop policy if exists audit_log_all on public.audit_log;
drop policy if exists locality_aliases_all on public.locality_aliases;
create policy audit_log_all on public.audit_log for all using (true) with check (true);
create policy locality_aliases_all on public.locality_aliases for all using (true) with check (true);
grant select, insert on public.audit_log to anon, authenticated;
grant select, insert, update, delete on public.locality_aliases to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

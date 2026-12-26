-- EST v2.0 · undo for schema v16 (team performance).
-- Removes the staff register, the duty log and the shared settings table, with their data.
drop table if exists public.house_rechecks;
drop table if exists public.duty_log;
drop table if exists public.staff;
drop table if exists public.app_settings;

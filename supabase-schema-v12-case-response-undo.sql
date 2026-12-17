-- EST v2.0 · schema v12 UNDO · removes the case-response tables and their triggers.
-- All entered cases and response tasks are deleted with the tables. Surveys are not touched.
drop trigger if exists est_audit on public.response_tasks;
drop trigger if exists est_audit on public.cases;
drop trigger if exists guard_task_edit on public.response_tasks;
drop trigger if exists guard_case_edit on public.cases;
drop function if exists public.guard_case_response_edit();
drop table if exists public.response_tasks;
drop table if exists public.cases;
select 'v12 case response removed' as result;

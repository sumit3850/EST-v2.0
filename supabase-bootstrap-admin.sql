-- ═══════════════════════════════════════════════════════════════════════════
-- EST — first administrator after the password clean-up (v2.9.23)
--
-- Since v2.9.23 nobody can sign in with a password stored in the code or in
-- config.json: every user needs a Supabase Auth account, approved by an admin.
-- The very first admin cannot be approved from the dashboard (nobody is in yet),
-- so the owner promotes it here, once, in Supabase → SQL Editor.
--
-- STEPS
--  1. Open the Operations Console (signin.html) → "Create account" → sign up
--     with the username you want as admin (e.g. ANIENTO), a NEW strong
--     password, your real email and mobile number.
--  2. Run the block below with that username. It marks the account approved
--     and admin, and keeps a licence for the founding accounts.
--  3. Sign in to the dashboard with that username + new password.
--     Field users then sign up on the console and you approve them under
--     Users → Sign-up Requests. A user keeps their old survey data by choosing
--     the SAME username as before.
-- ═══════════════════════════════════════════════════════════════════════════

-- ← change 'ANIENTO' if you signed up with a different username
update public.profiles
   set role = 'admin', status = 'approved'
 where lower(username) = lower('ANIENTO');

-- show the result (expect one row: role admin, status approved)
select username, role, status, email, phone, created_at
  from public.profiles
 where lower(username) = lower('ANIENTO');

-- If the row is missing, the sign-up did not reach Supabase (check the console
-- message, or Authentication → Users in the Supabase dashboard).

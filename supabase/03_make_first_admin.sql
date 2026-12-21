-- =====================================================================
-- MediCare – FILE 3 of 3 : MAKE YOUR FIRST ADMIN
-- 1. First register an account on your live website (it becomes a patient).
-- 2. Replace the email below with that account's email.
-- 3. Run this in Supabase → SQL Editor. Log out and log in again.
-- =====================================================================

insert into public.admins (user_id, full_name, phone)
select user_id, username, null
  from public.users
 where email = 'your-admin-email@example.com'   -- <<< CHANGE THIS
on conflict (user_id) do nothing;

-- Check it worked (role should now be 'admin'):
select user_id, username, email, role from public.users order by user_id;

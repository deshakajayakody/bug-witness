-- Bug Witness: make an existing Supabase user a reviewer.
-- 1. In Supabase: Authentication, Users, Add user, Create new user.
--    Enter the reviewer's email and a password, and tick "Auto Confirm User".
-- 2. Replace the email below with that address, then run this in the SQL editor.

insert into public.reviewers (user_id)
select id from auth.users where email = 'reviewer@example.com'
on conflict (user_id) do nothing;

-- Check: list all reviewers
select u.email, r.added_at
  from public.reviewers r join auth.users u on u.id = r.user_id;

-- To remove a reviewer:
-- delete from public.reviewers
--  where user_id = (select id from auth.users where email = 'reviewer@example.com');

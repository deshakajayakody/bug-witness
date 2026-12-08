insert into public.reviewers (user_id)
select id from auth.users where email = 'reviewer@example.com'
on conflict (user_id) do nothing;

select u.email, r.added_at
  from public.reviewers r join auth.users u on u.id = r.user_id;


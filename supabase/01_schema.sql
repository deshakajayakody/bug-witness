-- Bug Witness: species database (Supabase)
-- Paste this whole file into the Supabase SQL editor and click Run.
-- It is safe to run again: existing tables and data are kept.
--
-- Tables
--   species_parameters  approved developmental parameters, read by the app
--   submissions         new parameter sets sent in through the submission form
--   reviewers           user accounts (Supabase Auth) allowed to review
--
-- Security (Row Level Security)
--   Public (not logged in): read APPROVED species only; insert submissions only.
--   Reviewers (logged in and listed in reviewers): read and change submissions,
--   approve or reject them, and add or change species parameters.

-- ---------------------------------------------------------------- helpers

-- Checks the stages list: 1 to 10 stages, each with a name, D0 and K (K > 0).
create or replace function public.valid_stages(s jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(s) is distinct from 'array' then false
    when jsonb_array_length(s) not between 1 and 10 then false
    else not exists (
      select 1
      from jsonb_array_elements(s) as e
      where jsonb_typeof(e) is distinct from 'object'
         or jsonb_typeof(e -> 'stage') is distinct from 'string'
         or jsonb_typeof(e -> 'D0') is distinct from 'number'
         or jsonb_typeof(e -> 'K') is distinct from 'number'
         or length(e ->> 'stage') not between 1 and 60
         or (e ->> 'D0')::numeric not between -10 and 45
         or (e ->> 'K')::numeric <= 0
         or (e ->> 'K')::numeric > 100000
    )
  end
$$;

-- ---------------------------------------------------------------- tables

create table if not exists public.reviewers (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  added_at  timestamptz not null default now()
);

create table if not exists public.submissions (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  species         text not null check (length(species) between 3 and 120),
  family          text not null check (length(family) between 3 and 80),
  reproduction    text not null check (reproduction in ('oviparous', 'larviparous')),
  reference       text not null check (length(reference) between 3 and 500),
  doi             text check (doi is null or length(doi) <= 200),
  method          text not null default 'Ikemoto Takai reduced major axis regression'
                    check (length(method) between 3 and 200),
  stages          jsonb not null check (public.valid_stages(stages)),
  submitter_name  text not null check (length(submitter_name) between 1 and 120),
  submitter_email text not null check (
                    length(submitter_email) <= 200
                    and submitter_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  notes           text check (notes is null or length(notes) <= 2000),
  status          text not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by     uuid references auth.users (id) on delete set null,
  reviewed_at     timestamptz,
  review_notes    text check (review_notes is null or length(review_notes) <= 2000)
);

create table if not exists public.species_parameters (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  species           text not null check (length(species) between 3 and 120),
  family            text not null check (length(family) between 3 and 80),
  reproduction      text not null check (reproduction in ('oviparous', 'larviparous')),
  reference         text not null check (length(reference) between 3 and 500),
  doi               text check (doi is null or length(doi) <= 200),
  method            text not null check (length(method) between 3 and 200),
  stages            jsonb not null check (public.valid_stages(stages)),
  status            text not null default 'approved' check (status in ('approved', 'retired')),
  source_submission uuid references public.submissions (id) on delete set null,
  approved_by       uuid references auth.users (id) on delete set null,
  unique (species, reference)
);

create index if not exists submissions_status_idx on public.submissions (status, created_at desc);

-- True when the logged in user is a reviewer.
create or replace function public.is_reviewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.reviewers r where r.user_id = (select auth.uid()))
$$;

-- ---------------------------------------------------------------- row level security

alter table public.reviewers          enable row level security;
alter table public.submissions        enable row level security;
alter table public.species_parameters enable row level security;

-- Table permissions: start from nothing, then allow only what is needed.
revoke all on public.reviewers, public.submissions, public.species_parameters from anon, authenticated;
grant select                 on public.species_parameters to anon, authenticated;
grant insert, update         on public.species_parameters to authenticated;
grant insert                 on public.submissions        to anon, authenticated;
grant select, update         on public.submissions        to authenticated;
grant select                 on public.reviewers          to authenticated;

-- reviewers: a logged in user can only see their own row (to know if they are a reviewer).
-- Reviewers are added by the project owner in the SQL editor, never from the app.
drop policy if exists "Users can see their own reviewer row" on public.reviewers;
create policy "Users can see their own reviewer row"
  on public.reviewers for select to authenticated
  using (user_id = (select auth.uid()));

-- species_parameters: everyone reads approved rows; reviewers read all and can add or change.
drop policy if exists "Public can read approved species" on public.species_parameters;
create policy "Public can read approved species"
  on public.species_parameters for select to anon, authenticated
  using (status = 'approved' or (select public.is_reviewer()));

drop policy if exists "Reviewers can add species" on public.species_parameters;
create policy "Reviewers can add species"
  on public.species_parameters for insert to authenticated
  with check ((select public.is_reviewer()));

drop policy if exists "Reviewers can change species" on public.species_parameters;
create policy "Reviewers can change species"
  on public.species_parameters for update to authenticated
  using ((select public.is_reviewer()))
  with check ((select public.is_reviewer()));

-- submissions: anyone can send one in (always as pending); only reviewers can read or change.
drop policy if exists "Public can submit pending submissions" on public.submissions;
create policy "Public can submit pending submissions"
  on public.submissions for insert to anon, authenticated
  with check (
    status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and review_notes is null
  );

drop policy if exists "Reviewers can read submissions" on public.submissions;
create policy "Reviewers can read submissions"
  on public.submissions for select to authenticated
  using ((select public.is_reviewer()));

drop policy if exists "Reviewers can change submissions" on public.submissions;
create policy "Reviewers can change submissions"
  on public.submissions for update to authenticated
  using ((select public.is_reviewer()))
  with check ((select public.is_reviewer()));

-- ---------------------------------------------------------------- review actions
-- These run with the reviewer's own permissions, so the rules above still apply.

create or replace function public.approve_submission(p_id uuid, p_notes text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s public.submissions;
  new_id uuid;
begin
  if not public.is_reviewer() then
    raise exception 'Only reviewers can approve submissions';
  end if;

  select * into s from public.submissions
   where id = p_id and status = 'pending'
   for update;
  if not found then
    raise exception 'Submission not found or already reviewed';
  end if;

  insert into public.species_parameters
    (species, family, reproduction, reference, doi, method, stages, status, source_submission, approved_by)
  values
    (s.species, s.family, s.reproduction, s.reference, s.doi, s.method, s.stages, 'approved', s.id, auth.uid())
  returning id into new_id;

  update public.submissions
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), review_notes = p_notes
   where id = p_id;

  return new_id;
end
$$;

create or replace function public.reject_submission(p_id uuid, p_notes text default null)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_reviewer() then
    raise exception 'Only reviewers can reject submissions';
  end if;

  update public.submissions
     set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), review_notes = p_notes
   where id = p_id and status = 'pending';
  if not found then
    raise exception 'Submission not found or already reviewed';
  end if;
end
$$;

grant  execute on function public.is_reviewer()       to anon, authenticated;
grant  execute on function public.valid_stages(jsonb) to anon, authenticated;
revoke execute on function public.approve_submission(uuid, text) from public, anon;
revoke execute on function public.reject_submission(uuid, text)  from public, anon;
grant  execute on function public.approve_submission(uuid, text) to authenticated;
grant  execute on function public.reject_submission(uuid, text)  to authenticated;

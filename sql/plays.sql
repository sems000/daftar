-- Plays: one row per viewing of a video, so the owner can tell whether a student
-- actually watched what was made for him.
--
-- Written ahead of time, like comments.sql: creating this table is DDL and the site
-- has no way to run DDL. Paste this whole file into the Supabase SQL editor once.
--
-- Shape the app writes: one row when playback starts, then the same row updated on
-- pause or when the player is closed. Never on a timer, never per second.
--   kind = 'request'  → ref_id is the video_requests row
--   kind = 'review'   → subject_key is the subject whose review was played
--   kind = 'solution' → subject_key is the subject whose solution video was played
-- part is the index of the part being played (0 for a single-file video).

create table if not exists public.plays (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  kind             text not null check (kind in ('request', 'review', 'solution')),
  ref_id           uuid references public.video_requests(id) on delete cascade,
  subject_key      text,
  part             int  not null default 0,
  position_seconds int  not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists plays_user_idx on public.plays (user_id, created_at desc);
create index if not exists plays_ref_idx  on public.plays (ref_id, created_at desc);
create index if not exists plays_subject_idx on public.plays (subject_key, created_at desc);

alter table public.plays enable row level security;

-- a play is written by the player, for the account that is playing
drop policy if exists plays_insert on public.plays;
create policy plays_insert on public.plays for insert to authenticated
with check (user_id = auth.uid());

-- the same row is updated as he pauses or leaves
drop policy if exists plays_update on public.plays;
create policy plays_update on public.plays for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

-- read: your own rows, and an admin reads everyone's (same rule as file_opens)
drop policy if exists plays_select on public.plays;
create policy plays_select on public.plays for select to authenticated
using (
  user_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

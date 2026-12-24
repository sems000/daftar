-- ============================================================================
-- يلا نذاكر — schema v2
--
-- Run this once in the Supabase SQL editor for project daftar
-- (osojmovarfjjdlmehion). It is safe to run twice: every object is created
-- with IF NOT EXISTS and every policy is dropped before it is created.
--
-- What this one run buys, so nothing here is a mystery later:
--
--   1. requested_videos — the shelf behind «فيديوهاتي». Each row is one video a
--      student asked for: who owns it, which lecture it belongs to, the title
--      they chose, where the file lives, and whether they published it.
--      Without this table there is no way to keep a video private to one
--      student: today any signed-in student can read any object in the bucket.
--
--   2. Storage read policy for the private folder. Right now writes are limited
--      to a user's own uid path but reads are open to every authenticated user,
--      which is why a "private until published" video would not be private.
--      This replaces the wide read with one that allows a user to read their
--      own folder, and keeps the shared library readable by everyone.
--
--   3. comments — comment boxes under a lecture, which the site has been
--      waiting on since the first round.
--
--   4. video and source_url on files — so a video can be a first-class row
--      instead of the "external:https://…" string the site writes today, and
--      the Drive copy can be kept as a fallback next to the hosted file.
--
--   5. Nothing here touches academic_year. The site reads it from the
--      profiles_with_year view, which derives it from profiles.enrolment_year,
--      so the year a student picks at signup is written by the app and needs no
--      column of its own.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. requested videos («فيديوهاتي»)
-- ---------------------------------------------------------------------------
create table if not exists public.requested_videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  file_id uuid references public.files (id) on delete set null,
  title text not null,
  storage_path text not null,
  poster_path text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists requested_videos_owner_idx on public.requested_videos (owner_id, created_at desc);
create index if not exists requested_videos_file_idx on public.requested_videos (file_id);

alter table public.requested_videos enable row level security;

-- the owner reads and manages their own rows, published or not
drop policy if exists requested_videos_owner_all on public.requested_videos;
create policy requested_videos_owner_all on public.requested_videos
  for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- everyone signed in reads published rows only
drop policy if exists requested_videos_published_read on public.requested_videos;
create policy requested_videos_published_read on public.requested_videos
  for select
  using (published = true);

-- the admin can see and moderate everything
drop policy if exists requested_videos_admin_all on public.requested_videos;
create policy requested_videos_admin_all on public.requested_videos
  for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

-- ---------------------------------------------------------------------------
-- 2. storage: private per-user folder, shared library still readable
-- ---------------------------------------------------------------------------
-- Writes stay per-uid (the bucket already enforces that on insert). This is the
-- read side: a student may read objects under their own uid folder, and every
-- signed-in student may read the shared library objects (paths that do not
-- start with a uuid). Replace the existing wide-open select policy.
drop policy if exists "library read for signed in users" on storage.objects;
drop policy if exists "library authenticated read" on storage.objects;
drop policy if exists library_read_own_or_shared on storage.objects;
create policy library_read_own_or_shared on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'library'
    and (
      -- his own folder
      (storage.foldername(name))[1] = auth.uid()::text
      -- the shared library: paths that are not a bare uuid folder
      or (storage.foldername(name))[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      -- published videos, which live under their owner's folder until published
      or exists (
        select 1 from public.requested_videos rv
        where rv.storage_path = storage.objects.name and rv.published = true
      )
    )
  );

-- the owner uploads only into their own folder
drop policy if exists library_insert_own on storage.objects;
create policy library_insert_own on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'library'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- the owner may delete their own objects
drop policy if exists library_delete_own on storage.objects;
create policy library_delete_own on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'library'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- 3. comments under a lecture
-- ---------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists comments_file_idx on public.comments (file_id, created_at desc);

alter table public.comments enable row level security;

drop policy if exists comments_read_all on public.comments;
create policy comments_read_all on public.comments
  for select
  to authenticated
  using (true);

drop policy if exists comments_insert_own on public.comments;
create policy comments_insert_own on public.comments
  for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists comments_delete_own_or_admin on public.comments;
create policy comments_delete_own_or_admin on public.comments
  for delete
  to authenticated
  using (
    auth.uid() = author_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---------------------------------------------------------------------------
-- 4. files: video as a real category, and the source url next to it
-- ---------------------------------------------------------------------------
alter table public.files add column if not exists source_url text;
alter table public.files add column if not exists poster_url text;

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'files_category_check') then
    alter table public.files drop constraint files_category_check;
  end if;
  alter table public.files
    add constraint files_category_check
    check (category in ('lecture', 'section', 'reference', 'summary', 'past_exam', 'video'));
end $$;

-- ---------------------------------------------------------------------------
-- 5. keep the API cache fresh
-- ---------------------------------------------------------------------------
notify pgrst, 'reload schema';

-- Comments under videos and lectures.
-- Written ahead of time: creating this table is DDL, and the site has no way to run DDL
-- yet (no dashboard SQL editor, no personal access token). Paste this whole file into the
-- SQL editor when one is available; the UI is a short job after that.
--
-- Shape the UI expects: one comment per row, a body up to 500 characters,
-- newest first per file, and users can edit or delete only their own.

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  file_id    uuid not null references public.files(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comments_file_idx on public.comments (file_id, created_at desc);
create index if not exists comments_user_idx on public.comments (user_id);

alter table public.comments enable row level security;

-- keep updated_at honest on edit
create or replace function public.comments_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists comments_touch on public.comments;
create trigger comments_touch before update on public.comments
for each row execute function public.comments_touch();

-- read: signed in, and the file is one you are allowed to see
-- (same academic year as your enrolment year, or you are an admin)
drop policy if exists comments_select on public.comments;
create policy comments_select on public.comments for select to authenticated
using (
  exists (
    select 1 from public.files f
    where f.id = comments.file_id
      and (
        public.is_admin()
        or f.academic_year::text = (select p.enrolment_year::text from public.profiles p where p.id = auth.uid())
      )
  )
);

-- insert: your own row only, on a file you can see, and not while blocked
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.blocked, false) = false)
  and exists (
    select 1 from public.files f
    where f.id = comments.file_id
      and (
        public.is_admin()
        or f.academic_year::text = (select p2.enrolment_year::text from public.profiles p2 where p2.id = auth.uid())
      )
  )
);

-- edit: your own row only
drop policy if exists comments_update on public.comments;
create policy comments_update on public.comments for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- delete: your own row, or an admin removing anything
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated
using (user_id = auth.uid() or public.is_admin());

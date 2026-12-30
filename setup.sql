-- Supabase > SQL Editor > New query > Run  (safe to run again)
create table if not exists public.wishes (
  id bigint generated always as identity primary key,
  message text not null check (char_length(message) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table public.wishes add column if not exists visible boolean not null default false;
alter table public.wishes enable row level security;
revoke all on public.wishes from anon, authenticated;  -- only your server can touch it
grant select, insert, update, delete on public.wishes to service_role;

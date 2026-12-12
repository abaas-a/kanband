-- Kanban schema. Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.columns (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null,
  position    double precision not null default 0,
  wip_limit   integer check (wip_limit is null or wip_limit > 0),
  created_at  timestamptz not null default now()
);

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  column_id   uuid not null references public.columns (id) on delete cascade,
  title       text not null,
  notes       text not null default '',
  due_date    date,
  priority    text check (priority in ('low', 'medium', 'high')),
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists columns_user_idx on public.columns (user_id);
create index if not exists tasks_user_idx on public.tasks (user_id);
create index if not exists tasks_column_idx on public.tasks (column_id);

-- Row level security: each user can only see and change their own rows.
alter table public.columns enable row level security;
alter table public.tasks enable row level security;

drop policy if exists "own columns" on public.columns;
create policy "own columns" on public.columns
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Give every new account a starter board.
create or replace function public.seed_default_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.columns (user_id, title, position, wip_limit) values
    (new.id, 'Backlog',     1024, null),
    (new.id, 'To Do',       2048, null),
    (new.id, 'In Progress', 3072, 3),
    (new.id, 'Done',        4096, null);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_seed_columns on auth.users;
create trigger on_auth_user_created_seed_columns
  after insert on auth.users
  for each row execute function public.seed_default_columns();

-- Live sync between devices.
do $$
begin
  begin
    alter publication supabase_realtime add table public.columns;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.tasks;
  exception when duplicate_object then null;
  end;
end $$;

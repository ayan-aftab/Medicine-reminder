-- Dawai Sathi: run this once in Supabase > SQL Editor
create table if not exists profiles(
  id uuid primary key references auth.users on delete cascade,
  name text not null default '', lang text default 'en', created_at timestamptz default now());
create table if not exists members(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, relation text default '', caregiver_email text, notify_caregiver boolean default false,
  created_at timestamptz default now());
create table if not exists medicines(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  member_id uuid not null references members on delete cascade,
  name text not null, instructions text default '', times text[] not null default '{}',
  start_date date, end_date date, stock int default 0 check (stock >= 0), low_stock_days int default 3,
  expiry date, notes text default '', color text default '#0E9F8E', active boolean default true,
  created_at timestamptz default now());
create table if not exists dose_logs(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  medicine_id uuid not null references medicines on delete cascade,
  member_id uuid not null references members on delete cascade,
  scheduled_for date not null, time text not null, status text not null check (status in ('taken','skipped')),
  logged_at timestamptz default now(),
  unique (medicine_id, scheduled_for, time));
create table if not exists push_subscriptions(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint text unique not null, p256dh text not null, auth text not null, tz_offset int default 0,
  created_at timestamptz default now());

-- Row Level Security: every user can only see and change their own rows
alter table profiles enable row level security;
alter table members enable row level security;
alter table medicines enable row level security;
alter table dose_logs enable row level security;
alter table push_subscriptions enable row level security;
create policy "own profile" on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy "own members" on members for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own medicines" on medicines for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own logs" on dose_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own push" on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.onboarding_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  goal text not null check (goal in ('cut', 'maintain', 'bulk')),
  height_cm numeric not null,
  weight_kg numeric not null,
  birth_year int not null,
  activity_level text not null,
  training_experience text not null,
  diet_preferences text,
  preferred_foods text,
  supplements text,
  calorie_target int not null,
  protein_target int not null,
  carbs_target int not null,
  fat_target int not null,
  completed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.food_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  aliases text[] not null default '{}',
  default_serving text,
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  last_used_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  source text not null check (source in ('text', 'voice')),
  raw_input text not null,
  parsed_foods jsonb not null default '[]'::jsonb,
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  source text not null check (source in ('text', 'voice')),
  raw_input text not null,
  parsed_exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_summaries (
  user_id uuid not null references auth.users(id) on delete cascade,
  summary_date date not null,
  calories numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  workout_count int not null default 0,
  ai_feedback text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, summary_date)
);

alter table public.profiles enable row level security;
alter table public.onboarding_profiles enable row level security;
alter table public.food_memories enable row level security;
alter table public.meal_logs enable row level security;
alter table public.workout_logs enable row level security;
alter table public.daily_summaries enable row level security;

create policy "profiles are user owned" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "onboarding profiles are user owned" on public.onboarding_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "food memories are user owned" on public.food_memories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "meal logs are user owned" on public.meal_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "workout logs are user owned" on public.workout_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "daily summaries are user owned" on public.daily_summaries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists meal_logs_user_date_idx on public.meal_logs(user_id, log_date);
create index if not exists workout_logs_user_date_idx on public.workout_logs(user_id, log_date);
create index if not exists food_memories_user_last_used_idx on public.food_memories(user_id, last_used_at desc);

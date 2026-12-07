-- Run this SQL in your Supabase project's SQL Editor

create table if not exists public.sales (
  id text primary key,
  order_id text,
  product text not null,
  price numeric not null default 0,
  quantity integer not null default 1,
  total numeric not null default 0,
  is_free boolean not null default false,
  date text not null,
  time text not null,
  user_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_sales_date on public.sales (date desc, time desc);

create table if not exists public.expenses (
  id text primary key,
  title text not null,
  category text not null,
  amount numeric not null default 0,
  notes text,
  date text not null,
  time text not null,
  user_name text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_date on public.expenses (date desc, time desc);

-- Enable Row Level Security and allow anon key access for the counter app
alter table public.sales enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Allow anon all on sales" on public.sales;
create policy "Allow anon all on sales"
  on public.sales
  for all
  to anon
  using (true)
  with check (true);

drop policy if exists "Allow anon all on expenses" on public.expenses;
create policy "Allow anon all on expenses"
  on public.expenses
  for all
  to anon
  using (true)
  with check (true);

notify pgrst, 'reload schema';

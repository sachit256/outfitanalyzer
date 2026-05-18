-- Premium payment orders (Razorpay)
create table if not exists public.premium_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  plan text not null check (plan in ('monthly', 'annual')),
  amount_paise integer not null,
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists premium_orders_user_id_idx on public.premium_orders (user_id);

alter table public.premium_orders enable row level security;

create policy "Users read own premium orders"
  on public.premium_orders for select
  using (auth.uid() = user_id);

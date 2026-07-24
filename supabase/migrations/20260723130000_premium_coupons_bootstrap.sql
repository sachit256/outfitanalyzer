-- StyleSense Premium: orders + coupons (run once in Supabase SQL Editor)
-- Safe to re-run (IF NOT EXISTS / ON CONFLICT)

-- 1) Orders table (required before coupon redemptions FK)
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

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'premium_orders'
      and policyname = 'Users read own premium orders'
  ) then
    create policy "Users read own premium orders"
      on public.premium_orders for select
      using (auth.uid() = user_id);
  end if;
end $$;

-- 2) Coupons table
create table if not exists public.premium_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  discount_percent integer not null
    check (discount_percent > 0 and discount_percent <= 100),
  max_uses integer check (max_uses is null or max_uses > 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  one_per_user boolean not null default true,
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  constraint premium_coupons_code_unique unique (code)
);

create unique index if not exists premium_coupons_code_upper_idx
  on public.premium_coupons (upper(trim(code)));

-- 3) Redemptions
create table if not exists public.premium_coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.premium_coupons (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  premium_order_id uuid references public.premium_orders (id) on delete set null,
  razorpay_order_id text,
  redeemed_at timestamptz not null default now(),
  constraint premium_coupon_redemptions_unique unique (coupon_id, user_id)
);

create index if not exists premium_coupon_redemptions_user_idx
  on public.premium_coupon_redemptions (user_id);

-- 4) Coupon audit columns on orders
alter table public.premium_orders
  add column if not exists original_amount_paise integer,
  add column if not exists discount_percent integer default 0,
  add column if not exists coupon_id uuid references public.premium_coupons (id),
  add column if not exists coupon_code text;

alter table public.premium_coupons enable row level security;
alter table public.premium_coupon_redemptions enable row level security;

-- 5) Seed coupon codes
insert into public.premium_coupons (code, discount_percent, max_uses, one_per_user, is_active, notes)
values
  ('WELCOME20', 20, 500, true, true, 'Welcome — 20% off Premium'),
  ('STYLE30',   30, 200, true, true, 'Style promo — 30% off'),
  ('LAUNCH50',  50, 100, true, true, 'Launch — 50% off'),
  ('EARLYBIRD', 40, 150, true, true, 'Early bird — 40% off')
on conflict (code) do update set
  discount_percent = excluded.discount_percent,
  max_uses         = excluded.max_uses,
  one_per_user     = excluded.one_per_user,
  is_active        = excluded.is_active,
  notes            = excluded.notes;

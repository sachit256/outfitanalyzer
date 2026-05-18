-- Premium discount coupons (managed via Supabase SQL / dashboard)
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

-- Track who redeemed which coupon (prevents reuse when one_per_user = true)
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

-- Order columns for coupon audit
alter table public.premium_orders
  add column if not exists original_amount_paise integer,
  add column if not exists discount_percent integer default 0
    check (discount_percent >= 0 and discount_percent <= 100),
  add column if not exists coupon_id uuid references public.premium_coupons (id),
  add column if not exists coupon_code text;

-- No public access — coupons validated only via Edge Functions (service role)
alter table public.premium_coupons enable row level security;
alter table public.premium_coupon_redemptions enable row level security;

-- Example coupon (20% off, 100 uses) — change or delete in production
insert into public.premium_coupons (code, discount_percent, max_uses, notes)
values ('WELCOME20', 20, 100, 'Launch promo — 20% off Premium')
on conflict (code) do nothing;

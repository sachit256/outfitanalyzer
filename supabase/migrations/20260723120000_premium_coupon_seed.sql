-- Seed / refresh StyleSense Premium coupon codes
-- Table already exists from 20260516120000_premium_coupons.sql
--
-- | code      | discount_percent |
-- |-----------|------------------|
-- | WELCOME20 | 20               |
-- | STYLE30   | 30               |
-- | LAUNCH50  | 50               |
-- | EARLYBIRD | 40               |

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

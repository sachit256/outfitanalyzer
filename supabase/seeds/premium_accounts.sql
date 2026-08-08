-- Grant Premium to specific accounts (dev / staging / manual grants).
-- Premium is determined by public.is_premium_active() → paid premium_orders row.
--
-- Safe to re-run: upserts on razorpay_order_id.

do $$
declare
  v_email text;
  v_user_id uuid;
  v_order_id text;
  v_payment_id text;
  v_plan text := 'annual';
  v_amount integer := 109900; -- ₹1,099 annual (see lib/premiumPlans.ts)
begin
  foreach v_email in array array[
    'info.davidaustin1@gmail.com',
    'info.davidaustin2@gmail.com'
  ]
  loop
    select id into v_user_id
    from auth.users
    where lower(email) = lower(v_email);

    if v_user_id is null then
      raise notice 'premium seed: user not found (%), skipping', v_email;
      continue;
    end if;

    v_order_id := 'seed_premium_' || replace(lower(v_email), '@', '_at_');
    v_payment_id := 'seed_payment_' || v_user_id::text;

    insert into public.premium_orders (
      user_id,
      razorpay_order_id,
      razorpay_payment_id,
      plan,
      amount_paise,
      currency,
      status,
      paid_at
    ) values (
      v_user_id,
      v_order_id,
      v_payment_id,
      v_plan,
      v_amount,
      'INR',
      'paid',
      timezone('utc', now())
    )
    on conflict (razorpay_order_id) do update set
      user_id             = excluded.user_id,
      razorpay_payment_id = excluded.razorpay_payment_id,
      plan                = excluded.plan,
      amount_paise        = excluded.amount_paise,
      currency            = excluded.currency,
      status              = 'paid',
      paid_at             = timezone('utc', now());

    raise notice 'premium seed: granted % plan to % (user_id=%)', v_plan, v_email, v_user_id;
  end loop;
end $$;

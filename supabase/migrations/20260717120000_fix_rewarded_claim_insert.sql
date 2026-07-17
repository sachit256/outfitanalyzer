-- Fix rewarded-ad claim creation: missing helpers + RLS on ai_reward_claims.
-- Safe to run even if 20260715150000_entitlements_secure was never applied.

-- ── Premium helpers (required by create_rewarded_ad_claim) ──────────────────

create or replace function public.premium_plan_duration_days(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'monthly' then 30
    when 'annual' then 365
    else null
  end;
$$;

create or replace function public.is_premium_active(p_user_id uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  rec record;
  until_ts timestamptz;
  days integer;
begin
  if p_user_id is null then
    return false;
  end if;

  -- premium_orders may not exist on very old DBs — treat as non-premium.
  if to_regclass('public.premium_orders') is null then
    return false;
  end if;

  for rec in
    select plan, paid_at
    from public.premium_orders
    where user_id = p_user_id
      and status = 'paid'
      and paid_at is not null
    order by paid_at desc
  loop
    days := public.premium_plan_duration_days(rec.plan);
    if days is null then
      continue;
    end if;
    until_ts := rec.paid_at + make_interval(days => days);
    if until_ts > timezone('utc', now()) then
      return true;
    end if;
  end loop;

  return false;
end;
$$;

revoke all on function public.is_premium_active(uuid) from public;
grant execute on function public.is_premium_active(uuid) to authenticated;
grant execute on function public.is_premium_active(uuid) to service_role;

-- ── Credits reset helper (security definer so claim RPC can read/write) ─────

create or replace function public.get_or_reset_ai_credits()
returns public.ai_credits
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  today date := (timezone('utc', now()))::date;
  row public.ai_credits;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.ai_credits (user_id, balance, daily_allowance, period_date, rewarded_granted_today)
  values (uid, 5, 5, today, 0)
  on conflict (user_id) do nothing;

  select * into row
  from public.ai_credits
  where user_id = uid
  for update;

  if row.period_date < today then
    update public.ai_credits
    set
      balance = daily_allowance,
      period_date = today,
      rewarded_granted_today = 0,
      updated_at = now()
    where user_id = uid
    returning * into row;
  end if;

  return row;
end;
$$;

-- ── Claim RPC ───────────────────────────────────────────────────────────────

create or replace function public.create_rewarded_ad_claim(p_credits integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  credits integer := coalesce(p_credits, 5);
  credits_row public.ai_credits;
  claim_id uuid;
  remaining integer;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  if public.is_premium_active(uid) then
    credits_row := public.get_or_reset_ai_credits();
    return jsonb_build_object(
      'ok', false,
      'error', 'premium_unlimited',
      'is_premium', true,
      'balance', credits_row.balance,
      'rewarded_granted_today', coalesce(credits_row.rewarded_granted_today, 0),
      'rewarded_remaining_today', 0
    );
  end if;

  if credits < 1 or credits > 25 then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant_amount');
  end if;

  credits_row := public.get_or_reset_ai_credits();
  remaining := 25 - coalesce(credits_row.rewarded_granted_today, 0);

  if remaining < credits then
    return jsonb_build_object(
      'ok', false,
      'error', 'daily_reward_cap_reached',
      'rewarded_granted_today', credits_row.rewarded_granted_today,
      'rewarded_remaining_today', greatest(remaining, 0),
      'balance', credits_row.balance
    );
  end if;

  update public.ai_reward_claims
  set status = 'expired'
  where user_id = uid
    and status = 'pending'
    and expires_at < now();

  insert into public.ai_reward_claims (user_id, credits_to_grant)
  values (uid, credits)
  returning id into claim_id;

  return jsonb_build_object(
    'ok', true,
    'claim_id', claim_id,
    'credits_to_grant', credits,
    'rewarded_granted_today', credits_row.rewarded_granted_today,
    'rewarded_remaining_today', remaining,
    'balance', credits_row.balance,
    'is_premium', false
  );
end;
$$;

revoke all on function public.create_rewarded_ad_claim(integer) from public;
grant execute on function public.create_rewarded_ad_claim(integer) to authenticated;
grant execute on function public.create_rewarded_ad_claim(integer) to service_role;

-- ── RLS fallback for claim rows ─────────────────────────────────────────────

drop policy if exists "Users insert own reward claims" on public.ai_reward_claims;
create policy "Users insert own reward claims"
  on public.ai_reward_claims for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own reward claims" on public.ai_reward_claims;
create policy "Users update own reward claims"
  on public.ai_reward_claims for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── SSV / test-finalize columns ─────────────────────────────────────────────

alter table public.ai_reward_claims
  add column if not exists admob_transaction_id text;

alter table public.ai_reward_claims
  add column if not exists ssv_verified_at timestamptz;

create unique index if not exists ai_reward_claims_admob_tx_uidx
  on public.ai_reward_claims (admob_transaction_id)
  where admob_transaction_id is not null;

-- ── Poll claim status (client waits for grant) ──────────────────────────────

create or replace function public.get_reward_claim_status(p_claim_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  claim public.ai_reward_claims;
  credits_row public.ai_credits;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into claim
  from public.ai_reward_claims
  where id = p_claim_id and user_id = uid;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'claim_not_found');
  end if;

  if claim.status = 'pending' and claim.expires_at < now() then
    update public.ai_reward_claims
    set status = 'expired'
    where id = claim.id and status = 'pending';
    claim.status := 'expired';
  end if;

  credits_row := public.get_or_reset_ai_credits();

  return jsonb_build_object(
    'ok', true,
    'claim_id', claim.id,
    'status', claim.status,
    'credits_to_grant', claim.credits_to_grant,
    'ssv_verified', claim.ssv_verified_at is not null,
    'balance', credits_row.balance,
    'daily_allowance', credits_row.daily_allowance,
    'period_date', credits_row.period_date,
    'rewarded_granted_today', coalesce(credits_row.rewarded_granted_today, 0),
    'rewarded_remaining_today', greatest(25 - coalesce(credits_row.rewarded_granted_today, 0), 0)
  );
end;
$$;

revoke all on function public.get_reward_claim_status(uuid) from public;
grant execute on function public.get_reward_claim_status(uuid) to authenticated;

-- ── Grant credits after SSV or test finalize (service_role only) ────────────

create or replace function public.grant_rewarded_from_ssv(
  p_claim_id uuid,
  p_user_id uuid,
  p_transaction_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  claim public.ai_reward_claims;
  credits_row public.ai_credits;
  remaining integer;
  today date := (timezone('utc', now()))::date;
begin
  if p_claim_id is null or p_user_id is null
     or p_transaction_id is null or length(trim(p_transaction_id)) = 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid_args');
  end if;

  if exists (
    select 1 from public.ai_reward_claims
    where admob_transaction_id = p_transaction_id and status = 'claimed'
  ) then
    select * into credits_row from public.ai_credits where user_id = p_user_id;
    return jsonb_build_object(
      'ok', true,
      'already_granted', true,
      'balance', coalesce(credits_row.balance, 0),
      'error', 'transaction_already_processed'
    );
  end if;

  select * into claim
  from public.ai_reward_claims
  where id = p_claim_id and user_id = p_user_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'claim_not_found');
  end if;

  if claim.status = 'claimed' then
    select * into credits_row from public.ai_credits where user_id = p_user_id;
    return jsonb_build_object(
      'ok', true,
      'already_granted', true,
      'balance', coalesce(credits_row.balance, 0)
    );
  end if;

  if claim.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'claim_not_pending', 'status', claim.status);
  end if;

  if claim.expires_at < now() then
    update public.ai_reward_claims set status = 'expired' where id = claim.id;
    return jsonb_build_object('ok', false, 'error', 'claim_expired');
  end if;

  insert into public.ai_credits (user_id, balance, daily_allowance, period_date, rewarded_granted_today)
  values (p_user_id, 5, 5, today, 0)
  on conflict (user_id) do nothing;

  select * into credits_row from public.ai_credits where user_id = p_user_id for update;

  if credits_row.period_date < today then
    update public.ai_credits
    set balance = daily_allowance, period_date = today,
        rewarded_granted_today = 0, updated_at = now()
    where user_id = p_user_id
    returning * into credits_row;
  end if;

  remaining := 25 - coalesce(credits_row.rewarded_granted_today, 0);
  if remaining < claim.credits_to_grant then
    update public.ai_reward_claims set status = 'cancelled' where id = claim.id;
    return jsonb_build_object('ok', false, 'error', 'daily_reward_cap_reached', 'balance', credits_row.balance);
  end if;

  update public.ai_credits
  set
    balance = balance + claim.credits_to_grant,
    rewarded_granted_today = rewarded_granted_today + claim.credits_to_grant,
    updated_at = now()
  where user_id = p_user_id
  returning * into credits_row;

  update public.ai_reward_claims
  set
    status = 'claimed',
    claimed_at = now(),
    ssv_verified_at = now(),
    admob_transaction_id = p_transaction_id
  where id = claim.id;

  return jsonb_build_object(
    'ok', true,
    'already_granted', false,
    'credits_granted', claim.credits_to_grant,
    'balance', credits_row.balance,
    'daily_allowance', credits_row.daily_allowance,
    'period_date', credits_row.period_date,
    'rewarded_granted_today', credits_row.rewarded_granted_today,
    'rewarded_remaining_today', 25 - credits_row.rewarded_granted_today
  );
end;
$$;

revoke all on function public.grant_rewarded_from_ssv(uuid, uuid, text) from public;
revoke all on function public.grant_rewarded_from_ssv(uuid, uuid, text) from authenticated;
grant execute on function public.grant_rewarded_from_ssv(uuid, uuid, text) to service_role;

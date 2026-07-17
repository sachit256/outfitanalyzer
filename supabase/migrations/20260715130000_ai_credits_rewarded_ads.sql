-- Rewarded-ad credit grants: +5 per successful ad, max 25 rewarded credits per UTC day.
-- Grants are validated via one-time claim rows before balance updates.

alter table public.ai_credits
  add column if not exists rewarded_granted_today integer not null default 0
    check (rewarded_granted_today >= 0 and rewarded_granted_today <= 100);

create table if not exists public.ai_reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'claimed', 'expired', 'cancelled')),
  credits_to_grant integer not null default 5
    check (credits_to_grant > 0 and credits_to_grant <= 25),
  client_reward_type text,
  client_reward_amount integer,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '15 minutes')
);

create index if not exists ai_reward_claims_user_id_idx
  on public.ai_reward_claims (user_id);

create index if not exists ai_reward_claims_status_idx
  on public.ai_reward_claims (status);

alter table public.ai_reward_claims enable row level security;

create policy "Users read own reward claims"
  on public.ai_reward_claims for select
  to authenticated
  using (auth.uid() = user_id);

-- Daily reset also clears rewarded_granted_today.
create or replace function public.get_or_reset_ai_credits()
returns public.ai_credits
language plpgsql
security invoker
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

-- Create a short-lived claim that must be confirmed after a rewarded ad.
create or replace function public.create_rewarded_ad_claim(
  p_credits integer default 5
)
returns jsonb
language plpgsql
security invoker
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

  if credits < 1 or credits > 25 then
    return jsonb_build_object('ok', false, 'error', 'invalid_grant_amount');
  end if;

  credits_row := public.get_or_reset_ai_credits();
  remaining := 25 - credits_row.rewarded_granted_today;

  if remaining < credits then
    return jsonb_build_object(
      'ok', false,
      'error', 'daily_reward_cap_reached',
      'rewarded_granted_today', credits_row.rewarded_granted_today,
      'rewarded_remaining_today', greatest(remaining, 0),
      'balance', credits_row.balance
    );
  end if;

  insert into public.ai_reward_claims (user_id, credits_to_grant)
  values (uid, credits)
  returning id into claim_id;

  return jsonb_build_object(
    'ok', true,
    'claim_id', claim_id,
    'credits_to_grant', credits,
    'rewarded_granted_today', credits_row.rewarded_granted_today,
    'rewarded_remaining_today', remaining,
    'balance', credits_row.balance
  );
end;
$$;

-- Validate claim + grant credits. Client cannot update balances directly for rewards.
create or replace function public.claim_rewarded_ad_credits(
  p_claim_id uuid,
  p_reward_type text default null,
  p_reward_amount integer default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  claim public.ai_reward_claims;
  credits_row public.ai_credits;
  remaining integer;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_claim_id is null then
    return jsonb_build_object('ok', false, 'error', 'missing_claim_id');
  end if;

  select * into claim
  from public.ai_reward_claims
  where id = p_claim_id
    and user_id = uid
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'claim_not_found');
  end if;

  if claim.status = 'claimed' then
    credits_row := public.get_or_reset_ai_credits();
    return jsonb_build_object(
      'ok', false,
      'error', 'claim_already_used',
      'balance', credits_row.balance,
      'rewarded_granted_today', credits_row.rewarded_granted_today
    );
  end if;

  if claim.status <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'claim_not_pending');
  end if;

  if claim.expires_at < now() then
    update public.ai_reward_claims
    set status = 'expired'
    where id = claim.id;

    return jsonb_build_object('ok', false, 'error', 'claim_expired');
  end if;

  credits_row := public.get_or_reset_ai_credits();
  remaining := 25 - credits_row.rewarded_granted_today;

  if remaining < claim.credits_to_grant then
    update public.ai_reward_claims
    set status = 'cancelled'
    where id = claim.id;

    return jsonb_build_object(
      'ok', false,
      'error', 'daily_reward_cap_reached',
      'rewarded_granted_today', credits_row.rewarded_granted_today,
      'rewarded_remaining_today', greatest(remaining, 0),
      'balance', credits_row.balance
    );
  end if;

  update public.ai_credits
  set
    balance = balance + claim.credits_to_grant,
    rewarded_granted_today = rewarded_granted_today + claim.credits_to_grant,
    updated_at = now()
  where user_id = uid
  returning * into credits_row;

  update public.ai_reward_claims
  set
    status = 'claimed',
    claimed_at = now(),
    client_reward_type = p_reward_type,
    client_reward_amount = p_reward_amount
  where id = claim.id;

  return jsonb_build_object(
    'ok', true,
    'credits_granted', claim.credits_to_grant,
    'balance', credits_row.balance,
    'daily_allowance', credits_row.daily_allowance,
    'period_date', credits_row.period_date,
    'rewarded_granted_today', credits_row.rewarded_granted_today,
    'rewarded_remaining_today', 25 - credits_row.rewarded_granted_today
  );
end;
$$;

grant execute on function public.create_rewarded_ad_claim(integer) to authenticated;
grant execute on function public.claim_rewarded_ad_credits(uuid, text, integer) to authenticated;

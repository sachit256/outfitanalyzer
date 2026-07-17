-- AI daily credits — 5 free generations per UTC day for free users.
-- Premium bypass is enforced in the app (CreditsProvider); this table meters free users only.

create table if not exists public.ai_credits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance integer not null default 5
    check (balance >= 0 and balance <= 1000),
  daily_allowance integer not null default 5
    check (daily_allowance > 0 and daily_allowance <= 100),
  period_date date not null default ((timezone('utc', now()))::date),
  updated_at timestamptz not null default now()
);

create index if not exists ai_credits_period_date_idx
  on public.ai_credits (period_date);

alter table public.ai_credits enable row level security;

create policy "Users read own ai credits"
  on public.ai_credits for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own ai credits"
  on public.ai_credits for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users update own ai credits"
  on public.ai_credits for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Ensure a row exists and reset balance when the UTC day rolls over.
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

  insert into public.ai_credits (user_id, balance, daily_allowance, period_date)
  values (uid, 5, 5, today)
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
      updated_at = now()
    where user_id = uid
    returning * into row;
  end if;

  return row;
end;
$$;

-- Atomically consume 1 credit after applying any due daily reset.
create or replace function public.consume_ai_credit()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.ai_credits;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  row := public.get_or_reset_ai_credits();

  if row.balance < 1 then
    return jsonb_build_object(
      'ok', false,
      'error', 'insufficient_credits',
      'balance', row.balance,
      'daily_allowance', row.daily_allowance,
      'period_date', row.period_date
    );
  end if;

  update public.ai_credits
  set
    balance = balance - 1,
    updated_at = now()
  where user_id = uid
    and balance >= 1
  returning * into row;

  if not found then
    row := public.get_or_reset_ai_credits();
    return jsonb_build_object(
      'ok', false,
      'error', 'insufficient_credits',
      'balance', row.balance,
      'daily_allowance', row.daily_allowance,
      'period_date', row.period_date
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'balance', row.balance,
    'daily_allowance', row.daily_allowance,
    'period_date', row.period_date
  );
end;
$$;

grant execute on function public.get_or_reset_ai_credits() to authenticated;
grant execute on function public.consume_ai_credit() to authenticated;

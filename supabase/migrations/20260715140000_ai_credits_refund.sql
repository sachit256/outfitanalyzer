-- Refund 1 AI credit when a generation fails after consume.
-- Caps at daily_allowance + rewarded daily cap so abuse can't inflate forever.

create or replace function public.refund_ai_credit()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.ai_credits;
  max_balance integer;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  row := public.get_or_reset_ai_credits();
  max_balance := row.daily_allowance + 25; -- matches REWARDED_AD_DAILY_CAP

  if row.balance >= max_balance then
    return jsonb_build_object(
      'ok', true,
      'balance', row.balance,
      'daily_allowance', row.daily_allowance,
      'period_date', row.period_date,
      'rewarded_granted_today', coalesce(row.rewarded_granted_today, 0),
      'refunded', false
    );
  end if;

  update public.ai_credits
  set
    balance = least(balance + 1, max_balance),
    updated_at = now()
  where user_id = uid
  returning * into row;

  return jsonb_build_object(
    'ok', true,
    'balance', row.balance,
    'daily_allowance', row.daily_allowance,
    'period_date', row.period_date,
    'rewarded_granted_today', coalesce(row.rewarded_granted_today, 0),
    'refunded', true
  );
end;
$$;

grant execute on function public.refund_ai_credit() to authenticated;

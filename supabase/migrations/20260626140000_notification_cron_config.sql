-- Fix: Supabase hosted projects cannot ALTER DATABASE SET app.settings.*
-- Use a single-row config table instead (populate via SQL Editor after deploy).

CREATE TABLE IF NOT EXISTS public.notification_cron_config (
  id                 INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  supabase_url       TEXT NOT NULL,
  service_role_key   TEXT NOT NULL,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_cron_config ENABLE ROW LEVEL SECURITY;
-- No SELECT policies for authenticated — only postgres / service_role can read.

COMMENT ON TABLE public.notification_cron_config IS
  'Single-row config for pg_cron → edge function HTTP calls. Populate via SQL Editor (postgres role).';

-- Helper: read config (returns NULL if not populated yet)
CREATE OR REPLACE FUNCTION public.notification_cron_http(
  function_name TEXT,
  body JSONB DEFAULT '{}'::jsonb
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cfg RECORD;
BEGIN
  SELECT supabase_url, service_role_key
  INTO cfg
  FROM public.notification_cron_config
  WHERE id = 1;

  IF cfg IS NULL THEN
    RAISE WARNING 'notification_cron_config is empty — run the setup INSERT in SQL Editor';
    RETURN NULL;
  END IF;

  RETURN net.http_post(
    url := rtrim(cfg.supabase_url, '/') || '/functions/v1/' || function_name,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || cfg.service_role_key
    ),
    body := body
  );
END;
$$;

REVOKE ALL ON FUNCTION public.notification_cron_http(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notification_cron_http(TEXT, JSONB) TO postgres;

-- Reschedule jobs (idempotent: unschedule if names exist)
SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname IN (
  'notification-context-refresh',
  'notification-daily-stylist',
  'notification-wardrobe-scan',
  'notification-weekly-report',
  'notification-re-engagement'
);

SELECT cron.schedule(
  'notification-context-refresh',
  '0 5 * * *',
  $$SELECT public.notification_cron_http('notification-engine', '{"action":"refresh_context"}'::jsonb);$$
);

SELECT cron.schedule(
  'notification-daily-stylist',
  '0 * * * *',
  $$SELECT public.notification_cron_http('notification-daily-stylist');$$
);

SELECT cron.schedule(
  'notification-wardrobe-scan',
  '0 6 * * 1',
  $$SELECT public.notification_cron_http('notification-wardrobe-scan');$$
);

SELECT cron.schedule(
  'notification-weekly-report',
  '0 9 * * 0',
  $$SELECT public.notification_cron_http('notification-weekly-report');$$
);

SELECT cron.schedule(
  'notification-re-engagement',
  '0 10 * * *',
  $$SELECT public.notification_cron_http('notification-engine', '{"action":"re_engagement"}'::jsonb);$$
);

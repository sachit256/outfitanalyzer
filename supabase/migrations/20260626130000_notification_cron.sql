-- pg_cron jobs for notification system
-- Requires pg_cron and pg_net extensions (enable in Supabase dashboard for hosted projects)
--
-- SETUP (run once in SQL Editor after deploy — see migration 20260626140000):
--   INSERT INTO notification_cron_config (supabase_url, service_role_key) VALUES (...);
--
-- NOTE: ALTER DATABASE SET app.settings.* is NOT allowed on hosted Supabase (42501).
--       Use notification_cron_config table instead (migration 20260626140000).

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Jobs are created in 20260626140000_notification_cron_config.sql

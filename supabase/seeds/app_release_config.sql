-- Local seed / idempotent upsert for app update prompts.
INSERT INTO public.app_release_config (
  id,
  latest_version,
  min_supported_version,
  title,
  message
) VALUES (
  1,
  '1.0.1',
  '1.0.0',
  'Update available',
  'A newer version of StyleSense AI is on the Play Store with fixes and improvements.'
)
ON CONFLICT (id) DO UPDATE SET
  latest_version = EXCLUDED.latest_version,
  min_supported_version = EXCLUDED.min_supported_version,
  title = EXCLUDED.title,
  message = EXCLUDED.message,
  updated_at = now();

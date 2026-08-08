-- Public single-row release config for in-app update prompts.
-- Update latest_version when you ship to Play Store; raise min_supported_version to force-update.

CREATE TABLE IF NOT EXISTS public.app_release_config (
  id                      INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  latest_version          TEXT NOT NULL DEFAULT '1.0.1',
  min_supported_version   TEXT NOT NULL DEFAULT '1.0.0',
  title                   TEXT,
  message                 TEXT,
  android_store_url       TEXT,
  ios_store_url           TEXT,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_release_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read app release config" ON public.app_release_config;
CREATE POLICY "Anyone can read app release config"
  ON public.app_release_config
  FOR SELECT
  TO anon, authenticated
  USING (true);

COMMENT ON TABLE public.app_release_config IS
  'Remote app version gates. Clients compare nativeAppVersion to latest (soft) and min_supported (force).';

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
ON CONFLICT (id) DO NOTHING;

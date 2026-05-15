-- Saved outfit analyses: image in storage + metadata & full JSON for re-view without re-running AI.

CREATE TABLE IF NOT EXISTS public.saved_analyses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_path   TEXT NOT NULL,
  overall_rating NUMERIC(3,1),
  style_category TEXT,
  analysis_json  JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS saved_analyses_user_created_idx
  ON public.saved_analyses (user_id, created_at DESC);

ALTER TABLE public.saved_analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own saved analyses"
  ON public.saved_analyses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own saved analyses"
  ON public.saved_analyses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own saved analyses"
  ON public.saved_analyses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Storage bucket for analysis photos (per-user folder)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'analysis-images',
  'analysis-images',
  false,
  8388608,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Owner can upload analysis image"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'analysis-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owner can view analysis images"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'analysis-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owner can update analysis image"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'analysis-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Owner can delete analysis image"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'analysis-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

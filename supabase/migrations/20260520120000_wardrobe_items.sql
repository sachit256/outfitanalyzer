-- Wardrobe item metadata (images live in wardrobe-images storage bucket).

CREATE TABLE IF NOT EXISTS public.wardrobe_items (
  id             TEXT PRIMARY KEY,
  user_id        UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  category       TEXT NOT NULL,
  color          TEXT NOT NULL,
  style          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  storage_path   TEXT,
  scan_group_id  TEXT,
  added_at       TIMESTAMPTZ NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wardrobe_items_user_added_idx
  ON public.wardrobe_items (user_id, added_at DESC);

ALTER TABLE public.wardrobe_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own wardrobe items"
  ON public.wardrobe_items FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own wardrobe items"
  ON public.wardrobe_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own wardrobe items"
  ON public.wardrobe_items FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own wardrobe items"
  ON public.wardrobe_items FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

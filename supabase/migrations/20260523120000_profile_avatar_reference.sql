-- Split profile identity photo (avatar) from AI reference photo.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS avatar_path TEXT,
  ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reference_photo_url TEXT,
  ADD COLUMN IF NOT EXISTS reference_photo_path TEXT,
  ADD COLUMN IF NOT EXISTS reference_photo_updated_at TIMESTAMPTZ;

-- Existing profile_photo_* was used as the AI reference — copy into reference_*.
UPDATE public.profiles
SET
  reference_photo_url        = profile_photo_url,
  reference_photo_path       = profile_photo_path,
  reference_photo_updated_at = profile_photo_updated_at
WHERE reference_photo_path IS NULL
  AND profile_photo_path IS NOT NULL;

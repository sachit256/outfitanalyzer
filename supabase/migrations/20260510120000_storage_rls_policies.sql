-- ================================================================
-- Migration: Storage RLS Policies for Profile Photos
-- Created:   2026-05-10
-- ================================================================
-- Run in Supabase Dashboard → SQL Editor, or apply automatically
-- with the Supabase CLI: `supabase db push`
-- ================================================================

-- 1. Create a PRIVATE bucket (max 5 MB, encrypted text payload)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-photos',
  'profile-photos',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 2. Only the authenticated owner can UPLOAD their own photo
CREATE POLICY "Owner can upload profile photo"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 3. Only the authenticated owner can READ their own photo
CREATE POLICY "Owner can view profile photo"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 4. Only the authenticated owner can REPLACE their own photo
CREATE POLICY "Owner can update profile photo"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 5. Only the authenticated owner can DELETE their own photo
CREATE POLICY "Owner can delete profile photo"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'profile-photos'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

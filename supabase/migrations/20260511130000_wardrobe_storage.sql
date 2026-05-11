-- ================================================================
-- Migration: Storage RLS Policies for Wardrobe Images
-- Created:   2026-05-11
-- ================================================================
-- Run in Supabase Dashboard → SQL Editor, or apply automatically
-- with the Supabase CLI: `supabase db push`
-- ================================================================

-- 1. Create a PRIVATE bucket (max 10 MB, JPEG/PNG/WebP images)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'wardrobe-images',
  'wardrobe-images',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- 2. Only the authenticated owner can UPLOAD their own images
CREATE POLICY "Owner can upload wardrobe image"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'wardrobe-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 3. Only the authenticated owner can READ their own images
CREATE POLICY "Owner can view wardrobe images"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'wardrobe-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 4. Only the authenticated owner can REPLACE their own images
CREATE POLICY "Owner can update wardrobe image"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'wardrobe-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 5. Only the authenticated owner can DELETE their own images
CREATE POLICY "Owner can delete wardrobe image"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'wardrobe-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

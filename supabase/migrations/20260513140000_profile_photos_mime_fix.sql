-- Profile photos bucket was created with allowed_mime_types = text/plain only,
-- which rejects image/jpeg uploads from the app. Allow standard image types.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp']::text[]
WHERE id = 'profile-photos';

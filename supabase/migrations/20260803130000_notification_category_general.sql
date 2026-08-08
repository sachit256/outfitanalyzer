-- Add general category for app updates, announcements, and engagement nudges.
-- Always-on when master notifications are enabled (no separate pref gate).
-- NOTE: new enum values cannot be used in the same transaction — templates are in the next migration.

ALTER TYPE notification_category ADD VALUE IF NOT EXISTS 'general';

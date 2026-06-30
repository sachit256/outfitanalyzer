-- AI Notification System — full schema (Phase 1)

-- ── Enums ─────────────────────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE notification_category AS ENUM (
    'daily_stylist', 'weather', 'calendar', 'wardrobe',
    'closet_insights', 'price_drop', 'shopping', 'travel',
    'laundry', 'weekly_report', 'monthly_wrapped', 'style_challenge',
    'celebrity', 'confidence', 'premium', 'trend',
    'muse', 'milestone', 're_engagement', 'festival',
  -- legacy compat
    'system', 'style_tip', 'promo', 'ai_update', 'feature'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_priority AS ENUM ('low', 'normal', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_event_type AS ENUM (
    'delivered', 'opened', 'dismissed', 'ignored', 'cta_clicked', 'converted'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_frequency AS ENUM ('minimal', 'normal', 'engaged');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE notification_schedule_status AS ENUM (
    'pending', 'processing', 'done', 'skipped'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ── profiles: style_preferences for server AI context ───────────────────────

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS style_preferences JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS timezone TEXT DEFAULT 'Asia/Kolkata';

-- ── notifications ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  category        notification_category NOT NULL DEFAULT 'system',
  priority        notification_priority NOT NULL DEFAULT 'normal',
  title           TEXT NOT NULL,
  subtitle        TEXT,
  body            TEXT NOT NULL DEFAULT '',
  ai_explanation  TEXT,
  image_url       TEXT,
  hero_gradient   JSONB,
  cta_primary     JSONB,
  cta_secondary   JSONB,
  deep_link       JSONB,
  metadata        JSONB DEFAULT '{}'::jsonb,
  fingerprint     TEXT,
  is_read         BOOLEAN NOT NULL DEFAULT false,
  is_dismissed    BOOLEAN NOT NULL DEFAULT false,
  scheduled_for   TIMESTAMPTZ,
  delivered_at    TIMESTAMPTZ,
  expires_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- legacy columns kept for backward compat
  type            TEXT,
  data            JSONB
);

-- Migrate legacy shape if table existed with old columns only
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS category notification_category DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS priority notification_priority DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS subtitle TEXT,
  ADD COLUMN IF NOT EXISTS ai_explanation TEXT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS hero_gradient JSONB,
  ADD COLUMN IF NOT EXISTS cta_primary JSONB,
  ADD COLUMN IF NOT EXISTS cta_secondary JSONB,
  ADD COLUMN IF NOT EXISTS deep_link JSONB,
  ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS is_dismissed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC)
  WHERE is_dismissed = false;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_fingerprint_idx
  ON public.notifications (user_id, fingerprint)
  WHERE fingerprint IS NOT NULL AND is_dismissed = false;

-- ── notification_preferences ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  master_enabled       BOOLEAN NOT NULL DEFAULT true,
  quiet_hours_start    TIME NOT NULL DEFAULT '22:00',
  quiet_hours_end      TIME NOT NULL DEFAULT '08:00',
  timezone             TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  frequency            notification_frequency NOT NULL DEFAULT 'normal',
  daily_outfit         BOOLEAN NOT NULL DEFAULT true,
  shopping             BOOLEAN NOT NULL DEFAULT true,
  weather              BOOLEAN NOT NULL DEFAULT true,
  laundry              BOOLEAN NOT NULL DEFAULT true,
  travel               BOOLEAN NOT NULL DEFAULT true,
  celebrity            BOOLEAN NOT NULL DEFAULT true,
  muse                 BOOLEAN NOT NULL DEFAULT true,
  reports              BOOLEAN NOT NULL DEFAULT true,
  premium_notifs       BOOLEAN NOT NULL DEFAULT true,
  festival             BOOLEAN NOT NULL DEFAULT true,
  marketing            BOOLEAN NOT NULL DEFAULT false,
  wardrobe             BOOLEAN NOT NULL DEFAULT true,
  closet_insights      BOOLEAN NOT NULL DEFAULT true,
  milestones           BOOLEAN NOT NULL DEFAULT true,
  re_engagement        BOOLEAN NOT NULL DEFAULT true,
  confidence           BOOLEAN NOT NULL DEFAULT true,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── notification_events ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notification_id   UUID REFERENCES public.notifications(id) ON DELETE SET NULL,
  event_type        notification_event_type NOT NULL,
  metadata          JSONB DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_events_user_created_idx
  ON public.notification_events (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notification_events_notif_idx
  ON public.notification_events (notification_id, event_type);

-- ── notification_templates ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_templates (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category    notification_category NOT NULL,
  template_key TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  metadata    JSONB DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── notification_ai_context ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_ai_context (
  user_id       UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  context_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  refreshed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── notification_schedule ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_schedule (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category      notification_category NOT NULL,
  run_at        TIMESTAMPTZ NOT NULL,
  status        notification_schedule_status NOT NULL DEFAULT 'pending',
  skip_reason   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_schedule_pending_idx
  ON public.notification_schedule (run_at)
  WHERE status = 'pending';

-- ── notification_statistics ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.notification_statistics (
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category          notification_category NOT NULL,
  sent_count        INT NOT NULL DEFAULT 0,
  opened_count      INT NOT NULL DEFAULT 0,
  dismissed_count   INT NOT NULL DEFAULT 0,
  cta_clicked_count INT NOT NULL DEFAULT 0,
  ctr               NUMERIC(5,4) NOT NULL DEFAULT 0,
  last_sent_at      TIMESTAMPTZ,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category)
);

-- ── Seed templates ────────────────────────────────────────────────────────────

INSERT INTO public.notification_templates (category, template_key, title, body, metadata)
VALUES
  ('re_engagement', 'inactive_3d', 'Your wardrobe misses you', 'I found outfit combinations you haven''t tried yet. Open StyleSense to explore.', '{"days_inactive":3}'::jsonb),
  ('re_engagement', 'inactive_7d', '12 new looks waiting', 'Your closet has untapped potential. Let Muse help you style something fresh.', '{"days_inactive":7}'::jsonb),
  ('re_engagement', 'inactive_14d', 'Style streak at risk', 'You were building great momentum. One quick analysis can restart your streak.', '{"days_inactive":14}'::jsonb),
  ('re_engagement', 'inactive_30d', 'Welcome back, stylist', 'A lot has changed in your wardrobe. Let''s rediscover your best looks together.', '{"days_inactive":30}'::jsonb),
  ('milestone', 'first_analysis', 'First look analysed!', 'You''ve taken the first step on your style journey. Keep going!', '{"threshold":1}'::jsonb),
  ('milestone', 'analyses_10', '10 analyses milestone', 'You''re building a real style profile. Your DNA is getting sharper.', '{"threshold":10}'::jsonb),
  ('milestone', 'analyses_50', '50 outfit analyses', 'You''re a style pro. Check your Style DNA for insights.', '{"threshold":50}'::jsonb),
  ('milestone', 'wardrobe_100', '100 wardrobe items', 'That''s a serious collection. Muse can unlock even more combinations.', '{"threshold":100}'::jsonb)
ON CONFLICT (template_key) DO NOTHING;

-- ── RLS ───────────────────────────────────────────────────────────────────────

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_ai_context ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_statistics ENABLE ROW LEVEL SECURITY;

-- notifications: users read/update own; broadcast (user_id null) readable by all authenticated
DROP POLICY IF EXISTS "Users read notifications" ON public.notifications;
CREATE POLICY "Users read notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Service role inserts notifications" ON public.notifications;
CREATE POLICY "Service role inserts notifications"
  ON public.notifications FOR INSERT TO service_role
  WITH CHECK (true);

-- preferences
DROP POLICY IF EXISTS "Users manage own notification prefs" ON public.notification_preferences;
CREATE POLICY "Users manage own notification prefs"
  ON public.notification_preferences FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- events
DROP POLICY IF EXISTS "Users read own notification events" ON public.notification_events;
CREATE POLICY "Users read own notification events"
  ON public.notification_events FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users insert own notification events" ON public.notification_events;
CREATE POLICY "Users insert own notification events"
  ON public.notification_events FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- templates: read-only for authenticated
DROP POLICY IF EXISTS "Authenticated read templates" ON public.notification_templates;
CREATE POLICY "Authenticated read templates"
  ON public.notification_templates FOR SELECT TO authenticated
  USING (true);

-- ai context
DROP POLICY IF EXISTS "Users read own ai context" ON public.notification_ai_context;
CREATE POLICY "Users read own ai context"
  ON public.notification_ai_context FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- schedule: users read own
DROP POLICY IF EXISTS "Users read own schedule" ON public.notification_schedule;
CREATE POLICY "Users read own schedule"
  ON public.notification_schedule FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- statistics
DROP POLICY IF EXISTS "Users read own notification stats" ON public.notification_statistics;
CREATE POLICY "Users read own notification stats"
  ON public.notification_statistics FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Realtime for notifications (idempotent)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

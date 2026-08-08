-- Templates for the `general` notification category (requires enum value from prior migration).

INSERT INTO public.notification_templates (category, template_key, title, body, metadata)
VALUES
  (
    'general',
    'app_update',
    'Update StyleSense AI',
    'A newer version is available on the store with fixes and improvements.',
    '{"cta_label":"Update App","cta_route":"store","cta_action":"external"}'::jsonb
  ),
  (
    'general',
    'welcome_tip',
    'Quick tip from StyleSense',
    'Set your Profile photo once — it powers Celebrity try-on, Studio looks, and hair previews.',
    '{"cta_label":"Open Profile","cta_route":"/(tabs)/profile"}'::jsonb
  )
ON CONFLICT (template_key) DO NOTHING;

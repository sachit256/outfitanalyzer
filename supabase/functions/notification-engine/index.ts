import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { buildUserContext, refreshAllAiContexts } from "../_shared/buildUserContext.ts";
import {
  generateReEngagement,
  generateMilestone,
  generateConfidence,
  generateMuseMessage,
} from "../_shared/notificationPrompts.ts";
import { insertNotification, shouldDeliver } from "../_shared/notificationPriority.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return jsonResponse({ error: "Service role not configured" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
  const body = await req.json().catch(() => ({}));
  const { action, userId } = body as { action?: string; userId?: string };

  if (action === "refresh_context") {
    if (userId) {
      const { refreshAiContext } = await import("../_shared/buildUserContext.ts");
      await refreshAiContext(admin, userId);
      return jsonResponse({ ok: true, userId });
    }
    const count = await refreshAllAiContexts(admin);
    return jsonResponse({ ok: true, refreshed: count });
  }

  if (action === "re_engagement") {
    const { data: users } = userId
      ? { data: [{ id: userId }] }
      : await admin.from("profiles").select("id").limit(200);

    let sent = 0;
    for (const u of users ?? []) {
      const ctx = await buildUserContext(admin, u.id);
      const notif = generateReEngagement(ctx);
      if (!notif) continue;

      const { data: prefs } = await admin.from("notification_preferences").select("*").eq("user_id", u.id).maybeSingle();
      const check = await shouldDeliver(admin, u.id, notif, prefs ?? { master_enabled: true });
      if (!check.ok) continue;

      const ok = await insertNotification(admin, u.id, notif);
      if (ok) sent++;
    }
    return jsonResponse({ ok: true, sent });
  }

  if (action === "milestones" && userId) {
    const ctx = await buildUserContext(admin, userId);
    const { data: prefs } = await admin.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle();
    const thresholds = [
      { t: 1, type: "analyses" as const },
      { t: 10, type: "analyses" as const },
      { t: 50, type: "analyses" as const },
      { t: 100, type: "wardrobe" as const },
    ];
    let sent = 0;
    for (const { t, type } of thresholds) {
      const notif = generateMilestone(ctx, t, type);
      if (!notif) continue;
      const check = await shouldDeliver(admin, userId, notif, prefs ?? {});
      if (!check.ok) continue;
      if (await insertNotification(admin, userId, notif)) sent++;
    }
    return jsonResponse({ ok: true, sent });
  }

  if (action === "run_user" && userId) {
    const ctx = await buildUserContext(admin, userId);
    const { data: prefs } = await admin.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle();
    const weekKey = new Date().toISOString().slice(0, 10);
    const candidates = [
      generateMuseMessage(ctx, weekKey),
      generateConfidence(ctx),
      generateReEngagement(ctx),
    ].filter(Boolean);

    let sent = 0;
    for (const notif of candidates) {
      if (!notif) continue;
      const check = await shouldDeliver(admin, userId, notif, prefs ?? {});
      if (!check.ok) continue;
      if (await insertNotification(admin, userId, notif)) sent++;
    }
    return jsonResponse({ ok: true, sent });
  }

  return jsonResponse({ error: "Unknown action" }, 400);
});

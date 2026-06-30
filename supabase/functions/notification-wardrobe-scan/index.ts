import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { buildUserContext } from "../_shared/buildUserContext.ts";
import { generateWardrobeInsight, generateClosetInsights } from "../_shared/notificationPrompts.ts";
import { insertNotification, shouldDeliver } from "../_shared/notificationPriority.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return jsonResponse({ error: "Service role not configured" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
  const body = await req.json().catch(() => ({}));
  const { userId } = body as { userId?: string };

  const weekKey = new Date().toISOString().slice(0, 7);
  const { data: users } = userId
    ? { data: [{ id: userId }] }
    : await admin.from("profiles").select("id").limit(300);

  let sent = 0;
  for (const u of users ?? []) {
    const ctx = await buildUserContext(admin, u.id);
    const { data: prefs } = await admin.from("notification_preferences").select("*").eq("user_id", u.id).maybeSingle();

    const candidates = [
      generateWardrobeInsight(ctx, weekKey),
      generateClosetInsights(ctx, weekKey),
    ].filter(Boolean);

    for (const notif of candidates) {
      if (!notif) continue;
      const check = await shouldDeliver(admin, u.id, notif, prefs ?? {});
      if (!check.ok) continue;
      if (await insertNotification(admin, u.id, notif)) sent++;
    }
  }

  return jsonResponse({ ok: true, sent });
});

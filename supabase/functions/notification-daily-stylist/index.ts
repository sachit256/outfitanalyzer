import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { buildUserContext } from "../_shared/buildUserContext.ts";
import { generateDailyStylist } from "../_shared/notificationPrompts.ts";
import { insertNotification, shouldDeliver } from "../_shared/notificationPriority.ts";

function isTargetHour(timezone: string, targetHour: number): boolean {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", hour12: false,
  });
  const hour = Number(formatter.formatToParts(new Date()).find(p => p.type === "hour")?.value ?? -1);
  return hour === targetHour;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return jsonResponse({ error: "Service role not configured" }, 503);

  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey);
  const body = await req.json().catch(() => ({}));
  const { userId, targetHour = 7 } = body as { userId?: string; targetHour?: number };

  const { data: users } = userId
    ? { data: [{ id: userId }] }
    : await admin.from("profiles").select("id, timezone").limit(300);

  let sent = 0;
  const dateKey = new Date().toISOString().slice(0, 10);

  for (const u of users ?? []) {
    const { data: prefs } = await admin
      .from("notification_preferences")
      .select("*")
      .eq("user_id", u.id)
      .maybeSingle();

    const tz = prefs?.timezone ?? "Asia/Kolkata";
    if (!userId && !isTargetHour(tz, targetHour)) continue;

    const ctx = await buildUserContext(admin, u.id);
    const notif = generateDailyStylist(ctx, dateKey);
    if (!notif) continue;

    const check = await shouldDeliver(admin, u.id, notif, prefs ?? { master_enabled: true, daily_outfit: true });
    if (!check.ok) continue;

    if (await insertNotification(admin, u.id, notif)) sent++;
  }

  return jsonResponse({ ok: true, sent });
});

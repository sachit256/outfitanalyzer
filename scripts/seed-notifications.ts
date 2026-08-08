/**
 * Dev seed script — inserts sample smart notifications for the current user.
 * Run: bun run scripts/seed-notifications.ts
 *
 * Requires SUPABASE_URL and SUPABASE_ANON_KEY (or service role) in env.
 * Sign in via app first, or set SEED_USER_ID + SUPABASE_SERVICE_ROLE_KEY.
 */

import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const userId = process.env.SEED_USER_ID;

if (!url || !serviceKey || !userId) {
  console.error("Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SEED_USER_ID");
  process.exit(1);
}

const admin = createClient(url, serviceKey);
const weekKey = new Date().toISOString().slice(0, 7);
const dateKey = new Date().toISOString().slice(0, 10);

const samples = [
  {
    user_id: userId,
    category: "daily_stylist",
    priority: "normal",
    title: "Muse picked today's outfit",
    subtitle: "Based on today's weather and your wardrobe",
    body: "A linen shirt and beige chinos are your best match today.",
    ai_explanation: "Matched to your wardrobe balance and favourite neutral tones.",
    hero_gradient: { colors: ["#C9A84C44", "#080808"] },
    cta_primary: { label: "View Outfit", route: "/(tabs)/wardrobe" },
    deep_link: { label: "View Outfit", route: "/(tabs)/wardrobe" },
    fingerprint: `${userId}:daily_stylist:${dateKey}:seed`,
    delivered_at: new Date().toISOString(),
  },
  {
    user_id: userId,
    category: "wardrobe",
    priority: "normal",
    title: "You haven't worn this blazer for 97 days",
    subtitle: "Closet intelligence",
    body: "Muse can restyle it with pieces you wear every week.",
    ai_explanation: "I track item age and pairing potential in your wardrobe.",
    hero_gradient: { colors: ["#34D39933", "#080808"] },
    cta_primary: { label: "Open Wardrobe", route: "/(tabs)/wardrobe" },
    deep_link: { label: "Open Wardrobe", route: "/(tabs)/wardrobe" },
    fingerprint: `${userId}:wardrobe:${weekKey}:seed`,
    delivered_at: new Date().toISOString(),
  },
  {
    user_id: userId,
    category: "muse",
    priority: "normal",
    title: "I found 5 new outfit combinations",
    subtitle: "Muse recommendation",
    body: "Need help planning tomorrow's outfit? I noticed you rarely wear your leather jacket.",
    ai_explanation: "Proactive scan of underused items and untapped combos.",
    hero_gradient: { colors: ["#C9A84C33", "#080808"] },
    cta_primary: { label: "Open Muse", route: "/(tabs)/", action: "open_muse" },
    deep_link: { label: "Open Muse", route: "/(tabs)/", action: "open_muse" },
    fingerprint: `${userId}:muse:${weekKey}:seed`,
    delivered_at: new Date().toISOString(),
  },
  {
    user_id: userId,
    category: "weekly_report",
    priority: "normal",
    title: "Your weekly style report",
    subtitle: "Avg score: 7.8",
    body: "Best outfit: casual Friday look. Most worn colour: navy. Style streak: 4 days.",
    ai_explanation: "Sunday summary of scores, colours, and wardrobe activity.",
    hero_gradient: { colors: ["#C9A84C44", "#1a1a1a"] },
    cta_primary: { label: "View Report", route: "/(tabs)/dna" },
    deep_link: { label: "View Report", route: "/(tabs)/dna" },
    fingerprint: `${userId}:weekly_report:${weekKey}:seed`,
    delivered_at: new Date().toISOString(),
  },
  {
    user_id: userId,
    category: "confidence",
    priority: "high",
    title: "Blue outfits score highest for you",
    subtitle: "Confidence boost",
    body: "Wear navy today — your analysed blue looks average 8.4/10.",
    ai_explanation: "Based on your highest-rated colour analysis history.",
    hero_gradient: { colors: ["#4ADE8033", "#080808"] },
    cta_primary: { label: "Analyze Outfit", route: "/(tabs)/" },
    deep_link: { label: "Analyze Outfit", route: "/(tabs)/" },
    fingerprint: `${userId}:confidence:seed`,
    delivered_at: new Date().toISOString(),
  },
  {
    user_id: userId,
    category: "general",
    priority: "high",
    title: "Update StyleSense AI",
    subtitle: "New version on Play Store",
    body: "Get the latest Celebrity try-on fixes, Profile photo improvements, and in-app update prompts.",
    ai_explanation: "General announcement — app update available.",
    hero_gradient: { colors: ["#94A3B844", "#080808"] },
    cta_primary: { label: "Update App", route: "store", action: "external" },
    deep_link: { label: "Update App", route: "store", action: "external" },
    fingerprint: `${userId}:general:update_app:seed`,
    delivered_at: new Date().toISOString(),
  },
];

const { data, error } = await admin.from("notifications").insert(samples).select("id, title");
if (error) {
  console.error("Seed failed:", error.message);
  process.exit(1);
}

console.log(`Seeded ${data?.length ?? 0} notifications for user ${userId}:`);
data?.forEach(n => console.log(`  - ${n.title}`));

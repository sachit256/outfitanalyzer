/**
 * Lightweight unit tests for notification priority & dedupe.
 * Run: bun run scripts/test-notifications.ts
 */

import {
  computePriorityScore,
  getDailyCap,
  canDeliverToday,
  isInQuietHours,
} from "../lib/notifications/priority";
import {
  buildFingerprint,
  isWithinCooldown,
  dailyStylistFingerprint,
} from "../lib/notifications/dedupe";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); }
  else { failed++; console.error(`  ✗ ${msg}`); }
}

console.log("\nPriority engine");
assert(getDailyCap("normal") === 2, "normal cap is 2");
assert(getDailyCap("minimal") === 1, "minimal cap is 1");
assert(getDailyCap("engaged") === 3, "engaged cap is 3");
assert(canDeliverToday(1, "normal", "normal") === true, "under cap delivers");
assert(canDeliverToday(2, "normal", "normal") === false, "at cap blocks");
assert(canDeliverToday(5, "urgent", "minimal") === true, "urgent bypasses cap");

const highScore = computePriorityScore({
  category: "daily_stylist",
  priority: "high",
  personalizationConfidence: 0.9,
  dismissedRate: 0,
});
const lowScore = computePriorityScore({
  category: "daily_stylist",
  priority: "low",
  personalizationConfidence: 0.2,
  dismissedRate: 0.8,
  recentSameCategory: true,
});
assert(highScore > lowScore, "high priority + personalization scores higher");

console.log("\nQuiet hours");
const night = new Date("2026-06-26T23:30:00+05:30");
assert(
  isInQuietHours(night, "22:00", "08:00", "Asia/Kolkata"),
  "23:30 IST is quiet hours",
);
const morning = new Date("2026-06-26T09:00:00+05:30");
assert(
  !isInQuietHours(morning, "22:00", "08:00", "Asia/Kolkata"),
  "09:00 IST is not quiet hours",
);

console.log("\nDedupe");
const fp = dailyStylistFingerprint("user-1", "2026-06-26");
assert(fp === "user-1:daily_stylist:2026-06-26", "fingerprint format");
assert(buildFingerprint("u", "muse", "w1") === "u:muse:w1", "buildFingerprint");
assert(!isWithinCooldown(null), "null lastSent not in cooldown");
assert(isWithinCooldown(new Date().toISOString()), "just now is in cooldown");

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);

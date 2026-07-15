import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";

/**
 * One-free-generation trials for premium AI tools.
 *
 * Device-local (AsyncStorage) keyed by user id — a reinstall resets it, which
 * costs at most one image generation per tool. Move to Supabase if cross-device
 * integrity ever matters.
 */
export type FreeTrialToolId = "hair-tryon" | "hair-color";

async function trialKey(toolId: FreeTrialToolId): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  return `freeTrial:${user?.id ?? "anon"}:${toolId}`;
}

export async function hasUsedFreeTrial(toolId: FreeTrialToolId): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(await trialKey(toolId))) === "1";
  } catch {
    return false;
  }
}

export async function markFreeTrialUsed(toolId: FreeTrialToolId): Promise<void> {
  try {
    await AsyncStorage.setItem(await trialKey(toolId), "1");
  } catch {
    // Non-fatal: worst case the user gets another free try.
  }
}

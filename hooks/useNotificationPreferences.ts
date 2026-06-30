import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
  type NotificationFrequency,
} from "@/lib/notifications/types";

const PREFS_CACHE_KEY = "notification_preferences_v1";

export function useNotificationPreferences() {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setPreferences(null);
        return;
      }

      const { data } = await supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data) {
        setPreferences(data as NotificationPreferences);
        await AsyncStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(data));
      } else {
        const defaults = {
          user_id: user.id,
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          updated_at: new Date().toISOString(),
        };
        const { data: inserted } = await supabase
          .from("notification_preferences")
          .insert(defaults)
          .select()
          .single();
        const prefs = (inserted ?? defaults) as NotificationPreferences;
        setPreferences(prefs);
        await AsyncStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(prefs));
      }
    } catch {
      const cached = await AsyncStorage.getItem(PREFS_CACHE_KEY);
      if (cached) setPreferences(JSON.parse(cached));
    } finally {
      setLoading(false);
    }
  }, []);

  const updatePreferences = useCallback(async (
    patch: Partial<Omit<NotificationPreferences, "user_id" | "updated_at">>,
  ) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const updated = {
      ...preferences,
      ...patch,
      user_id: user.id,
      updated_at: new Date().toISOString(),
    } as NotificationPreferences;

    setPreferences(updated);
    await AsyncStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(updated));

    await supabase
      .from("notification_preferences")
      .upsert(updated, { onConflict: "user_id" });
  }, [preferences]);

  const setFrequency = useCallback((frequency: NotificationFrequency) => {
    return updatePreferences({ frequency });
  }, [updatePreferences]);

  const setCategoryEnabled = useCallback((
    key: keyof NotificationPreferences,
    enabled: boolean,
  ) => {
    if (typeof enabled === "boolean") {
      return updatePreferences({ [key]: enabled } as Partial<NotificationPreferences>);
    }
  }, [updatePreferences]);

  useEffect(() => { void load(); }, [load]);

  return {
    preferences,
    loading,
    refresh: load,
    updatePreferences,
    setFrequency,
    setCategoryEnabled,
  };
}

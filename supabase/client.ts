import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const SUPABASE_URL  = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// On native, persist the session via AsyncStorage so it survives app restarts.
// On web, the SDK uses localStorage automatically — no override needed.
const storage = Platform.OS === "web" ? undefined : {
  getItem:    (key: string) => AsyncStorage.getItem(key),
  setItem:    (key: string, value: string) => AsyncStorage.setItem(key, value),
  removeItem: (key: string) => AsyncStorage.removeItem(key),
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    storage: storage as any,
    autoRefreshToken:  true,
    persistSession:    true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});

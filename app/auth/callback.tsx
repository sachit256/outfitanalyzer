import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useGlobalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { createSessionFromUrl } from "@/lib/googleAuth";
import { clearUserSessionData, AUTH_USER_KEY } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import { AUTH_REMEMBERED_EMAIL_KEY } from "./index";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

/**
 * Handles rork-app://auth/callback after Google OAuth.
 * Covers cold-start / deep-link opens when openAuthSessionAsync alone is not enough.
 */
export default function AuthCallbackScreen() {
  const styles = useThemedStyles(createstylesStyles);
  const { colors } = useTheme();
  const params = useGlobalSearchParams();
  const [message, setMessage] = useState("Finishing Google sign-in…");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const initial = await Linking.getInitialURL();
        const href =
          initial && (initial.includes("auth/callback") || initial.includes("code=") || initial.includes("access_token"))
            ? initial
            : (() => {
                const q = new URLSearchParams();
                for (const [k, v] of Object.entries(params)) {
                  if (typeof v === "string") q.set(k, v);
                  else if (Array.isArray(v) && typeof v[0] === "string") q.set(k, v[0]);
                }
                const qs = q.toString();
                return qs ? `rork-app://auth/callback?${qs}` : "";
              })();

        // Warm returns are usually handled by signInWithGoogle; if we already have
        // a session, only persist profile data and let AuthGuard navigate once.
        const { data: existing } = await supabase.auth.getSession();
        let user = existing.session?.user ?? null;

        if (!user) {
          if (!href) {
            setMessage("Missing sign-in data. Please try again.");
            setTimeout(() => router.replace("/auth"), 1200);
            return;
          }

          const result = await createSessionFromUrl(href);
          if (cancelled) return;
          if (!result) {
            setMessage("Google sign-in failed. Please try again.");
            setTimeout(() => router.replace("/auth"), 1200);
            return;
          }

          const { data } = await supabase.auth.getUser();
          user = data.user;
        }

        if (!user) {
          setMessage("Google sign-in failed. Please try again.");
          setTimeout(() => router.replace("/auth"), 1200);
          return;
        }

        const displayEmail = (user.email ?? "").trim().toLowerCase();
        const displayName =
          (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
          (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
          displayEmail ||
          "User";

        await clearUserSessionData();
        queryClient.clear();
        await AsyncStorage.setItem(
          AUTH_USER_KEY,
          JSON.stringify({
            name: displayName,
            email: displayEmail,
            joinedAt: user.created_at ?? new Date().toISOString(),
            id: user.id,
          }),
        );
        if (displayEmail.includes("@")) {
          await AsyncStorage.setItem(AUTH_REMEMBERED_EMAIL_KEY, displayEmail);
        }

        // AuthGuard navigates to /(tabs) when the session is set — avoid a second replace.
      } catch (e) {
        if (cancelled) return;
        setMessage(e instanceof Error ? e.message : "Google sign-in failed.");
        setTimeout(() => router.replace("/auth"), 1600);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [params]);

  return (
    <View style={styles.wrap}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

function createstylesStyles(colors: AppColors) {
  return StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  text: {
    color: colors.textSecondary,
    fontSize: 15,
    textAlign: "center",
  },
});
}
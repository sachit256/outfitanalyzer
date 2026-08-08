import React, { useCallback, useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  fetchAppReleaseConfig,
  resolveUpdatePrompt,
  softDismissStorageKey,
  type UpdatePrompt,
} from "@/lib/appUpdate";
import { openStoreListing, PLAY_STORE_URL } from "@/lib/rateApp";
import { PROFILE_SINGLE_PHOTO_NOTICE_KEY } from "@/supabase/profilePhotosStorage";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Mode = "force" | "soft" | "legacy" | null;

/**
 * Update / migration gate:
 * - force: installed < remote min_supported_version (blocking)
 * - soft: installed < remote latest_version (dismissible “Later”)
 * - legacy: one-time notice after dual-photo → single Profile photo migration
 *
 * Remote config lives in Supabase `app_release_config` (and site `/app-version.json` fallback).
 * Bump those when you ship to Play Store — no new binary needed to change the prompt.
 */
export default function AppUpdateGate() {
  const st = useThemedStyles(createstStyles);
  const [mode, setMode] = useState<Mode>(null);
  const [prompt, setPrompt] = useState<UpdatePrompt>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const config = await fetchAppReleaseConfig();
        const next = resolveUpdatePrompt(config);
        if (cancelled) return;

        if (next?.kind === "force") {
          setPrompt(next);
          setMode("force");
          return;
        }

        if (next?.kind === "soft") {
          const dismissed = await AsyncStorage.getItem(
            softDismissStorageKey(next.config.latestVersion),
          );
          if (!cancelled && dismissed !== "1") {
            setPrompt(next);
            setMode("soft");
            return;
          }
        }

        const notice = await AsyncStorage.getItem(PROFILE_SINGLE_PHOTO_NOTICE_KEY);
        if (!cancelled && notice === "pending") setMode("legacy");
      } catch (e) {
        if (__DEV__) console.warn("[AppUpdateGate]", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dismissSoft = useCallback(async () => {
    if (prompt?.kind === "soft") {
      await AsyncStorage.setItem(softDismissStorageKey(prompt.config.latestVersion), "1");
    }
    setMode(null);
    setPrompt(null);
  }, [prompt]);

  const dismissLegacy = useCallback(async () => {
    await AsyncStorage.setItem(PROFILE_SINGLE_PHOTO_NOTICE_KEY, "shown");
    setMode(null);
  }, []);

  const onUpdate = useCallback(async () => {
    await openStoreListing();
    if (mode === "soft") await dismissSoft();
    if (mode === "legacy") await dismissLegacy();
  }, [mode, dismissSoft, dismissLegacy]);

  if (!mode) return null;

  const blocking = mode === "force";
  const storeLabel = Platform.OS === "ios" ? "App Store" : "Play Store";

  let title = "Update available";
  let body = "A newer version of StyleSense AI is available.";
  let kicker = storeLabel.toUpperCase();

  if (mode === "force" && prompt) {
    title = prompt.config.title?.trim() || "Update required";
    body =
      prompt.config.message?.trim() ||
      `This version (${prompt.installed}) is no longer supported. Please update to ${prompt.config.minSupportedVersion}+ from the ${storeLabel}.`;
  } else if (mode === "soft" && prompt) {
    title = prompt.config.title?.trim() || "Update available";
    body =
      prompt.config.message?.trim() ||
      `Version ${prompt.config.latestVersion} is on the ${storeLabel}. You're on ${prompt.installed}.`;
  } else if (mode === "legacy") {
    kicker = "WHAT'S NEW";
    title = "One Profile photo now";
    body =
      "Avatar and AI Reference are now a single Profile photo. If you still have an older install on another phone, update StyleSense AI from the Play Store so try-ons keep working.";
  }

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={st.overlay}>
        <View style={st.card}>
          <Text style={st.kicker}>{kicker}</Text>
          <Text style={st.title}>{title}</Text>
          <Text style={st.body}>{body}</Text>
          <TouchableOpacity style={st.primary} onPress={onUpdate} activeOpacity={0.85}>
            <Text style={st.primaryTxt}>
              {Platform.OS === "ios" ? "Open App Store" : "Update on Play Store"}
            </Text>
          </TouchableOpacity>
          {!blocking ? (
            <TouchableOpacity
              style={st.secondary}
              onPress={mode === "legacy" ? dismissLegacy : dismissSoft}
              activeOpacity={0.7}
            >
              <Text style={st.secondaryTxt}>{mode === "legacy" ? "Got it" : "Later"}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={st.storeHint} numberOfLines={2}>
              {PLAY_STORE_URL.replace(/^https?:\/\//, "")}
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 22,
    gap: 12,
  },
  kicker: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.primary,
    letterSpacing: 1.4,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.textPrimary,
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  primary: {
    marginTop: 6,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 13,
    alignItems: "center",
  },
  primaryTxt: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.black,
  },
  secondary: {
    alignItems: "center",
    paddingVertical: 10,
  },
  secondaryTxt: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textMuted,
  },
  storeHint: {
    fontSize: 11,
    color: colors.textMuted,
    textAlign: "center",
  },
});
}
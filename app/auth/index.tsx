import React, { useEffect, useRef, useState } from "react";
import {
  View, Text, StyleSheet,
  ScrollView, ActivityIndicator, Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import { Sparkles, Shirt, Wand2, ShieldCheck } from "lucide-react-native";
import { Image } from "expo-image";
import { supabase } from "@/supabase";
import { clearUserSessionData, AUTH_USER_KEY } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import { FadeSlideIn } from "@/components/StudioMotion";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import AppIcon from "@/components/AppIcon";
import { createSessionFromUrl, signInWithGoogle } from "@/lib/googleAuth";
import { LegalInlineLink, PRIVACY_URL, TERMS_URL } from "@/components/LegalWebLinks";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

export { AUTH_USER_KEY };

/** Official Google-hosted "G" logo (per brand guidelines). */
const GOOGLE_G_LOGO = "https://developers.google.com/identity/images/g-logo.png";

/** Survives logout — kept for the OAuth callback screen + returning users. */
export const AUTH_REMEMBERED_EMAIL_KEY = "auth_remembered_email";

const FEATURES = [
  {
    icon: Sparkles,
    title: "Outfit analysis & scores",
    text: "Snap a photo and get instant AI feedback on fit, color, and occasion.",
  },
  {
    icon: Wand2,
    title: "Try new looks on you",
    text: "Preview hairstyles, hair colors, and outfits on your own photo.",
  },
  {
    icon: Shirt,
    title: "Your digital wardrobe",
    text: "Scan your clothes once get combinations and styling ideas anytime.",
  },
] as const;

async function persistSessionUser(opts: {
  id: string;
  email: string;
  name: string;
  joinedAt?: string;
}) {
  await clearUserSessionData();
  queryClient.clear();
  await AsyncStorage.setItem(
    AUTH_USER_KEY,
    JSON.stringify({
      name: opts.name,
      email: opts.email,
      joinedAt: opts.joinedAt ?? new Date().toISOString(),
      id: opts.id,
    }),
  );
}

function GoogleButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [
        s.googleBtn,
        pressed && s.googleBtnPressed,
        loading && { opacity: 0.8 },
      ]}
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel="Sign in with Google"
      accessibilityState={{ disabled: loading, busy: loading }}
    >
      {loading ? (
        <View style={s.googleContent}>
          <ActivityIndicator color={colors.bg} size="small" />
          <Text style={s.googleTxt}>Connecting…</Text>
        </View>
      ) : (
        <View style={s.googleContent}>
          <View style={s.googleMark}>
            <Image
              source={{ uri: GOOGLE_G_LOGO }}
              style={s.googleMarkImg}
              contentFit="contain"
              transition={100}
            />
          </View>
          <Text style={s.googleTxt}>Continue with Google</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function AuthScreen() {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  /** Prevents double-handling between the deep-link listener and signInWithGoogle. */
  const completingRef = useRef(false);

  useEffect(() => {
    interstitialAdService.setBlocked("login", true);
    return () => interstitialAdService.setBlocked("login", false);
  }, []);

  const finishAndEnter = async (user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
    created_at?: string;
  }) => {
    const displayEmail = (user.email ?? "").trim().toLowerCase();
    const displayName =
      (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
      (typeof user.user_metadata?.name === "string" && user.user_metadata.name) ||
      displayEmail ||
      "User";
    if (displayEmail.includes("@")) {
      await AsyncStorage.setItem(AUTH_REMEMBERED_EMAIL_KEY, displayEmail);
    }
    await persistSessionUser({
      id: user.id,
      email: displayEmail,
      name: displayName,
      joinedAt: user.created_at,
    });
    // Do NOT router.replace here — AuthGuard already navigates to /(tabs)
    // when the Supabase session is set. A second replace caused home to flash twice.
  };

  // Cold-start / late deep-link safety net only (skipped while button flow is active).
  useEffect(() => {
    const handleDeepLink = async ({ url }: { url: string }) => {
      if (completingRef.current || googleLoading) return;
      const hasPayload =
        /[?&#]code=/.test(url) ||
        url.includes("access_token=") ||
        url.includes("refresh_token=") ||
        /[?&#]error=/.test(url);
      if (!hasPayload) return;

      completingRef.current = true;
      try {
        const result = await createSessionFromUrl(url);
        if (!result) return;
        const { data: { user } } = await supabase.auth.getUser();
        if (user) await finishAndEnter(user);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Google sign-in failed.");
      } finally {
        completingRef.current = false;
        setGoogleLoading(false);
      }
    };

    const sub = Linking.addEventListener("url", (event) => {
      void handleDeepLink(event);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleLoading]);

  const handleGoogle = async () => {
    setError("");
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result) return;
      if (completingRef.current) return;
      completingRef.current = true;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          setError("Google sign-in failed. Please try again.");
          return;
        }
        await finishAndEnter(user);
      } finally {
        completingRef.current = false;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Google sign-in failed.";
      setError(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        <FadeSlideIn style={s.brand}>
          <View style={s.logoWrap}>
            <View style={s.logoGlow} />
            <AppIcon size={64} borderRadius={18} />
          </View>
          <Text style={s.brandName}>StyleSense AI</Text>
          <Text style={s.tagline}>Your AI personal stylist</Text>
        </FadeSlideIn>

        <View style={s.features}>
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <View key={title} style={s.featureRow}>
              <View style={s.featureIcon}>
                <Icon size={18} color={colors.primary} strokeWidth={1.8} />
              </View>
              <View style={s.featureBody}>
                <Text style={s.featureTitle}>{title}</Text>
                <Text style={s.featureText}>{text}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={s.form}>
          <GoogleButton onPress={() => void handleGoogle()} loading={googleLoading} />

          <View style={s.assurance}>
            <Text style={s.legal}>
          By continuing, you agree to our{" "}
          <LegalInlineLink href={TERMS_URL}>Terms of Use</LegalInlineLink> and{" "}
          <LegalInlineLink href={PRIVACY_URL}>Privacy Policy</LegalInlineLink>.
        </Text>
          </View>

          {!!error && (
            <View style={s.errBox}>
              <Text style={s.errTxt}>{error}</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 20,
    paddingBottom: 36,
    justifyContent: "center",
  },

  brand: { alignItems: "center", gap: 6, marginBottom: 30 },
  logoWrap: { width: 64, height: 64, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  logoGlow: {
    position: "absolute",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    opacity: 0.22,
    transform: [{ scale: 1.55 }],
  },
  brandName: {
    fontSize: 24,
    fontWeight: "800" as const,
    color: colors.textPrimary,
    letterSpacing: -0.5,
    marginTop: 14,
  },
  tagline: {
    fontSize: 14,
    color: colors.textSecondary,
    fontWeight: "500" as const,
  },

  features: { gap: 14, marginBottom: 30 },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 14,
    padding: 14,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primary + "16",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  featureBody: { flex: 1, gap: 3 },
  featureTitle: {
    fontSize: 14,
    fontWeight: "700" as const,
    color: colors.textPrimary,
  },
  featureText: {
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 18,
  },

  form: { gap: 12 },

  googleBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  googleBtnPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  googleContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleMark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  googleMarkImg: {
    width: 15,
    height: 15,
  },
  googleTxt: {
    fontSize: 16,
    fontWeight: "800" as const,
    color: colors.bg,
  },

  assurance: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  assuranceTxt: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
  },

  errBox: {
    backgroundColor: colors.accent + "18",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.accent + "40",
  },
  errTxt: { fontSize: 13, color: colors.accent, textAlign: "center" },

  legal: {
    marginTop: 2,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 18,
  },
});
}
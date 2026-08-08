import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Stack, useRouter, useSegments } from "expo-router";
import React, { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import type { Session } from "@supabase/supabase-js";
import { NotificationsProvider } from "@/context/NotificationsContext";
import { MuseProvider } from "@/context/MuseContext";
import NotificationTapHandler from "@/components/NotificationTapHandler";
import { PremiumProvider } from "@/context/PremiumContext";
import { ProfileProvider } from "@/context/ProfileContext";
import { CreditsProvider } from "@/context/CreditsContext";
import { AdProvider } from "@/context/AdProvider";
import { ThemeProvider } from "@/context/ThemeContext";
import ThemedStatusBar from "@/components/ThemedStatusBar";
import { hideSplashScreen, keepSplashVisible } from "@/lib/splashScreen";
import AppUpdateGate from "@/components/AppUpdateGate";

void keepSplashVisible();

const AUTH_USER_KEY  = "auth_user";
const ONBOARDING_KEY = "onboarding_seen";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const segments = useSegments();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  /** Dedupes AuthGuard → tabs while still on /auth during the same sign-in. */
  const navigatingToTabsRef = React.useRef(false);

  // Bootstrap Supabase session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Route guard — wait until session is resolved (undefined = loading)
  useEffect(() => {
    if (session === undefined) return;

    if (!session) {
      navigatingToTabsRef.current = false;
    }

    let cancelled = false;
    AsyncStorage.getItem(ONBOARDING_KEY).then((seen) => {
      if (cancelled) return;

      const inTabs       = segments[0] === "(tabs)";
      const inAuth       = segments[0] === "auth";
      const inOnboarding = segments[0] === "onboarding";
      // Stack routes outside (tabs) — must not redirect to tabs or we unmount /results, /notifications, etc.
      const stackOutsideTabs = new Set([
        "results",
        "enhancements",
        "analyze",
        "notifications",
        "notification-settings",
        "account",
        "profile",
        "facial-report",
        "premium",
        "skin-analysis",
        "studio",
        "celebrity",
        "saved-analyses",
        "help-faq",
        "privacy-policy",
        "terms-of-use",
      ]);
      const inStackFlow = segments[0] != null && stackOutsideTabs.has(String(segments[0]));

      if (session) {
        if (inTabs) {
          navigatingToTabsRef.current = false;
          return;
        }
        if (inAuth || (!inOnboarding && !inStackFlow)) {
          if (navigatingToTabsRef.current) return;
          navigatingToTabsRef.current = true;
          router.replace("/(tabs)");
        }
      } else {
        if (inTabs || (!inAuth && !inOnboarding)) {
          router.replace(seen ? "/auth" : "/onboarding");
        }
      }
    });
    return () => { cancelled = true; };
  }, [session, segments]);

  return <>{children}</>;
}

function RootLayoutNav() {
  return (
    <AuthGuard>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)"      />
        <Stack.Screen name="auth/index"  />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="onboarding"  />
        <Stack.Screen name="analyze"     />
        <Stack.Screen name="results"     />
        <Stack.Screen name="enhancements"/>
        <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="notification-settings" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="account"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="profile"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="facial-report"  options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="premium"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="skin-analysis"  options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="studio/hair"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="studio/hair-color"  options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="celebrity"      options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="saved-analyses" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="help-faq"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="privacy-policy" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="terms-of-use"   options={{ animation: "slide_from_right" }} />
      </Stack>
    </AuthGuard>
  );
}

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await supabase.auth.getSession();
      } finally {
        if (mounted) setAppReady(true);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!appReady) return;
    void hideSplashScreen();
  }, [appReady]);

  if (!appReady) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SafeAreaProvider>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <ThemedStatusBar />
            <NotificationsProvider>
            <MuseProvider>
            <NotificationTapHandler />
            <ProfileProvider>
              <PremiumProvider>
                <AdProvider>
                  <CreditsProvider>
                    <RootLayoutNav />
                    <AppUpdateGate />
                  </CreditsProvider>
                </AdProvider>
              </PremiumProvider>
            </ProfileProvider>
            </MuseProvider>
          </NotificationsProvider>
        </GestureHandlerRootView>
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

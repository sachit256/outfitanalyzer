import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import type { Session } from "@supabase/supabase-js";
import { NotificationsProvider } from "@/context/NotificationsContext";

SplashScreen.preventAutoHideAsync();

const queryClient    = new QueryClient();
const AUTH_USER_KEY  = "auth_user";
const ONBOARDING_KEY = "onboarding_seen";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const segments = useSegments();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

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
        "facial-report", 
        "premium",
        "skin-analysis"
      ]);
      const inStackFlow = segments[0] != null && stackOutsideTabs.has(String(segments[0]));

      if (session) {
        if (inAuth) router.replace("/(tabs)");
        else if (!inTabs && !inOnboarding && !inStackFlow) router.replace("/(tabs)");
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
        <Stack.Screen name="auth"        />
        <Stack.Screen name="onboarding"  />
        <Stack.Screen name="analyze"     />
        <Stack.Screen name="results"     />
        <Stack.Screen name="enhancements"/>
        <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="facial-report"  options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="premium"        options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="skin-analysis"  options={{ animation: "slide_from_right" }} />
      </Stack>
    </AuthGuard>
  );
}

export default function RootLayout() {
  useEffect(() => { SplashScreen.hideAsync(); }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <NotificationsProvider>
            <RootLayoutNav />
          </NotificationsProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

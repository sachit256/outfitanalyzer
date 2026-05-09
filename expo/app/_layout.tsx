import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import AsyncStorage from "@react-native-async-storage/async-storage";

SplashScreen.preventAutoHideAsync();

const queryClient    = new QueryClient();
const AUTH_USER_KEY  = "auth_user";
const ONBOARDING_KEY = "onboarding_seen";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const segments = useSegments();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      AsyncStorage.getItem(AUTH_USER_KEY),
      AsyncStorage.getItem(ONBOARDING_KEY),
    ]).then(([user, seen]) => {
      if (cancelled) return;

      const inTabs       = segments[0] === "(tabs)";
      const inAuth       = segments[0] === "auth";
      const inOnboarding = segments[0] === "onboarding";

      if (user) {
        // Logged in — bounce away from auth; allow onboarding (Show Walkthrough from Profile)
        if (inAuth) router.replace("/(tabs)");
      } else {
        // Not logged in — keep out of tabs
        if (inTabs || (!inAuth && !inOnboarding)) {
          router.replace(seen ? "/auth" : "/onboarding");
        }
      }
    });
    return () => { cancelled = true; };
  }, [segments]);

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
      </Stack>
    </AuthGuard>
  );
}

export default function RootLayout() {
  useEffect(() => { SplashScreen.hideAsync(); }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <RootLayoutNav />
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}

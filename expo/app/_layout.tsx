import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import AsyncStorage from "@react-native-async-storage/async-storage";

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

const AUTH_USER_KEY = "auth_user";

function AuthGuard({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const segments = useSegments();
  const [authUser, setAuthUser] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(AUTH_USER_KEY).then(setAuthUser);
  }, []);

  useEffect(() => {
    if (authUser === undefined) return;
    const inAuth = segments[0] === "auth";
    if (!authUser && !inAuth) {
      router.replace("/auth");
    } else if (authUser && inAuth) {
      router.replace("/(tabs)");
    }
  }, [authUser, segments]);

  return <>{children}</>;
}

function RootLayoutNav() {
  return (
    <AuthGuard>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)"      />
        <Stack.Screen name="auth"        />
        <Stack.Screen name="analyze"     />
        <Stack.Screen name="onboarding"  />
        <Stack.Screen name="results"     />
        <Stack.Screen name="enhancements"/>
      </Stack>
    </AuthGuard>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <RootLayoutNav />
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
}

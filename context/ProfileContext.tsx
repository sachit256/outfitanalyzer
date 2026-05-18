import React, {
  createContext, useCallback, useContext, useEffect, useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { loadProfilePhoto } from "@/supabase/photoStorage";

export const AUTH_USER_KEY = "auth_user";

export type ProfileUser = {
  name: string;
  email: string;
  joinedAt: string;
  id?: string;
};

type ProfileCtx = {
  user: ProfileUser | null;
  profilePhoto: string | null;
  photoSyncing: boolean;
  profileReady: boolean;
  initials: string;
  refreshProfile: () => Promise<void>;
  setProfilePhoto: (uri: string | null) => void;
  setUser: (user: ProfileUser | null) => void;
};

function initialsFromName(name: string | undefined): string {
  if (!name?.trim()) return "?";
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

const ProfileContext = createContext<ProfileCtx>({
  user: null,
  profilePhoto: null,
  photoSyncing: false,
  profileReady: false,
  initials: "?",
  refreshProfile: async () => {},
  setProfilePhoto: () => {},
  setUser: () => {},
});

export function useProfile() {
  return useContext(ProfileContext);
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [profilePhoto, setProfilePhotoState] = useState<string | null>(null);
  const [photoSyncing, setPhotoSyncing] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const refreshProfile = useCallback(async () => {
    setPhotoSyncing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setUser(null);
        setProfilePhotoState(null);
        return;
      }

      const [userData, photo] = await Promise.all([
        AsyncStorage.getItem(AUTH_USER_KEY),
        loadProfilePhoto(
          (cloudUri) => setProfilePhotoState(cloudUri),
          () => setPhotoSyncing(false),
        ),
      ]);

      if (userData) {
        setUser(JSON.parse(userData) as ProfileUser);
      } else {
        const sbUser = session.user;
        const fallback: ProfileUser = {
          name: sbUser.user_metadata?.full_name ?? sbUser.email?.split("@")[0] ?? "User",
          email: sbUser.email ?? "",
          joinedAt: sbUser.created_at ?? new Date().toISOString(),
          id: sbUser.id,
        };
        setUser(fallback);
        await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(fallback));
      }

      if (photo) {
        setProfilePhotoState(photo);
      } else {
        setPhotoSyncing(true);
      }
    } catch (e) {
      console.warn("[ProfileContext] refresh:", e);
      setPhotoSyncing(false);
    } finally {
      setProfileReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void refreshProfile();
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfilePhotoState(null);
        setPhotoSyncing(false);
        setProfileReady(true);
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshProfile]);

  const setProfilePhoto = useCallback((uri: string | null) => {
    setProfilePhotoState(uri);
    if (!uri) setPhotoSyncing(false);
  }, []);

  return (
    <ProfileContext.Provider
      value={{
        user,
        profilePhoto,
        photoSyncing,
        profileReady,
        initials: initialsFromName(user?.name),
        refreshProfile,
        setProfilePhoto,
        setUser,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

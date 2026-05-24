import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { clearUserSessionData } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import {
  loadUserPhoto,
  saveUserPhoto,
  subscribeProfileRowChanges,
  applyRemotePhotoUpdate,
  type ProfileRow,
  type PhotoKind,
} from "@/supabase/profilePhotosStorage";

export const AUTH_USER_KEY = "auth_user";

export type ProfileUser = {
  name: string;
  email: string;
  joinedAt: string;
  id?: string;
};

type ProfileCtx = {
  user: ProfileUser | null;
  /** Square identity photo (header, profile avatar). */
  avatarPhoto: string | null;
  /** Portrait used by AI try-ons (hair, outfit, facial, skin). */
  referencePhoto: string | null;
  /** @deprecated Alias for referencePhoto */
  profilePhoto: string | null;
  profilePhotoUrl: string | null;
  photoSyncing: boolean;
  profileReady: boolean;
  initials: string;
  refreshProfile: () => Promise<void>;
  setProfilePhoto: (uri: string | null) => void;
  setAvatarPhoto: (uri: string | null) => void;
  setReferencePhoto: (uri: string | null) => void;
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
  avatarPhoto: null,
  referencePhoto: null,
  profilePhoto: null,
  profilePhotoUrl: null,
  photoSyncing: false,
  profileReady: false,
  initials: "?",
  refreshProfile: async () => {},
  setProfilePhoto: () => {},
  setAvatarPhoto: () => {},
  setReferencePhoto: () => {},
  setUser: () => {},
});

export function useProfile() {
  return useContext(ProfileContext);
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ProfileUser | null>(null);
  const [avatarPhoto, setAvatarPhotoState] = useState<string | null>(null);
  const [referencePhoto, setReferencePhotoState] = useState<string | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [photoSyncing, setPhotoSyncing] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const remoteVersionsRef = useRef<{ avatar: string | null; reference: string | null }>({
    avatar: null,
    reference: null,
  });

  const applyRemoteRow = useCallback(async (row: ProfileRow) => {
    const refVersion = row.reference_photo_updated_at ?? row.profile_photo_updated_at ?? null;
    const avVersion = row.avatar_updated_at ?? null;

    setProfilePhotoUrl(row.reference_photo_url ?? row.profile_photo_url ?? null);

    if (avVersion && remoteVersionsRef.current.avatar !== avVersion) {
      remoteVersionsRef.current.avatar = avVersion;
      if (!row.avatar_path) {
        setAvatarPhotoState(null);
      } else {
        const uri = await applyRemotePhotoUpdate("avatar", row);
        if (uri) setAvatarPhotoState(uri);
      }
    }

    if (refVersion && remoteVersionsRef.current.reference !== refVersion) {
      remoteVersionsRef.current.reference = refVersion;
      if (!row.reference_photo_path && !row.profile_photo_path) {
        setReferencePhotoState(null);
      } else {
        const uri = await applyRemotePhotoUpdate("reference", row);
        if (uri) setReferencePhotoState(uri);
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    setPhotoSyncing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setUser(null);
        setAvatarPhotoState(null);
        setReferencePhotoState(null);
        setProfilePhotoUrl(null);
        return;
      }

      const userId = session.user.id;

      const [userData, avatar, reference, profileRow] = await Promise.all([
        AsyncStorage.getItem(AUTH_USER_KEY),
        loadUserPhoto("avatar"),
        loadUserPhoto("reference"),
        supabase
          .from("profiles")
          .select(
            "reference_photo_url, profile_photo_url, reference_photo_updated_at, profile_photo_updated_at, avatar_updated_at",
          )
          .eq("id", userId)
          .maybeSingle(),
      ]);

      if (profileRow.data) {
        setProfilePhotoUrl(
          profileRow.data.reference_photo_url ?? profileRow.data.profile_photo_url ?? null,
        );
        remoteVersionsRef.current.reference =
          profileRow.data.reference_photo_updated_at ?? profileRow.data.profile_photo_updated_at ?? null;
        remoteVersionsRef.current.avatar = profileRow.data.avatar_updated_at ?? null;
      }

      if (userData) {
        const parsed = JSON.parse(userData) as ProfileUser;
        if (parsed.id === userId) {
          setUser(parsed);
        } else {
          const fallback: ProfileUser = {
            name: session.user.user_metadata?.full_name ?? session.user.email?.split("@")[0] ?? "User",
            email: session.user.email ?? "",
            joinedAt: session.user.created_at ?? new Date().toISOString(),
            id: userId,
          };
          setUser(fallback);
          await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(fallback));
        }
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

      setAvatarPhotoState(avatar ?? null);
      setReferencePhotoState(reference ?? null);
    } catch (e) {
      console.warn("[ProfileContext] refresh:", e);
    } finally {
      setPhotoSyncing(false);
      setProfileReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void refreshProfile();
      if (event === "SIGNED_OUT") {
        void clearUserSessionData();
        queryClient.clear();
        remoteVersionsRef.current = { avatar: null, reference: null };
        setUser(null);
        setAvatarPhotoState(null);
        setReferencePhotoState(null);
        setProfilePhotoUrl(null);
        setPhotoSyncing(false);
        setProfileReady(true);
      }
    });

    return () => subscription.unsubscribe();
  }, [refreshProfile]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    const unsubscribe = subscribeProfileRowChanges(userId, (row) => {
      void applyRemoteRow(row);
    });

    return unsubscribe;
  }, [user?.id, applyRemoteRow]);

  const setReferencePhoto = useCallback((uri: string | null) => {
    setReferencePhotoState(uri);
    if (!uri) setProfilePhotoUrl(null);
  }, []);

  const setAvatarPhoto = useCallback((uri: string | null) => {
    setAvatarPhotoState(uri);
  }, []);

  const setProfilePhoto = setReferencePhoto;

  return (
    <ProfileContext.Provider
      value={{
        user,
        avatarPhoto,
        referencePhoto,
        profilePhoto: referencePhoto,
        profilePhotoUrl,
        photoSyncing,
        profileReady,
        initials: initialsFromName(user?.name),
        refreshProfile,
        setProfilePhoto,
        setAvatarPhoto,
        setReferencePhoto,
        setUser,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export { saveUserPhoto, type PhotoKind };

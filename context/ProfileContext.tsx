import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { clearUserSessionData } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import {
  saveUserPhoto,
  subscribeProfileRowChanges,
  applyRemotePhotoUpdate,
  fetchProfileRowForUser,
  hydrateUnifiedProfilePhoto,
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
  /** Profile photo (identity + AI try-ons). */
  avatarPhoto: string | null;
  /** Alias of avatarPhoto — kept so Studio/wardrobe/celebrity keep working. */
  referencePhoto: string | null;
  /** @deprecated Alias for the single Profile photo */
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
  /** Single Profile photo — exposed as avatar / reference / profile aliases. */
  const [photo, setPhotoState] = useState<string | null>(null);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [photoSyncing, setPhotoSyncing] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const remoteVersionsRef = useRef<{ avatar: string | null; reference: string | null }>({
    avatar: null,
    reference: null,
  });
  /** Prevents sign-out cache clear from wiping a concurrent sign-in hydrate. */
  const sessionEpochRef = useRef(0);
  const clearInFlightRef = useRef<Promise<void> | null>(null);

  const applyRemoteRow = useCallback(async (row: ProfileRow) => {
    const avVersion = row.avatar_updated_at ?? null;
    const refVersion = row.reference_photo_updated_at ?? row.profile_photo_updated_at ?? null;

    setProfilePhotoUrl(
      row.avatar_url ?? row.reference_photo_url ?? row.profile_photo_url ?? null,
    );

    const avatarChanged = !!avVersion && remoteVersionsRef.current.avatar !== avVersion;
    const referenceChanged =
      !!refVersion && remoteVersionsRef.current.reference !== refVersion;

    if (!avatarChanged && !referenceChanged) return;

    if (avatarChanged) remoteVersionsRef.current.avatar = avVersion;
    if (referenceChanged) remoteVersionsRef.current.reference = refVersion;

    if (!row.avatar_path && !row.reference_photo_path && !row.profile_photo_path) {
      setPhotoState(null);
      return;
    }

    // Prefer canonical avatar; fall back to mirrored/legacy reference path.
    let uri: string | null = null;
    if (row.avatar_path) {
      uri = await applyRemotePhotoUpdate("avatar", row);
    }
    if (!uri && (row.reference_photo_path || row.profile_photo_path)) {
      uri = await applyRemotePhotoUpdate("reference", row);
    }
    if (uri) setPhotoState(uri);
  }, []);

  const refreshProfile = useCallback(async () => {
    const epoch = sessionEpochRef.current;
    setPhotoSyncing(true);
    try {
      if (clearInFlightRef.current) {
        await clearInFlightRef.current.catch(() => {});
      }
      if (epoch !== sessionEpochRef.current) return;

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setUser(null);
        setPhotoState(null);
        setProfilePhotoUrl(null);
        return;
      }

      const userId = session.user.id;
      const [userData, profileRow] = await Promise.all([
        AsyncStorage.getItem(AUTH_USER_KEY),
        fetchProfileRowForUser(userId),
      ]);
      if (epoch !== sessionEpochRef.current) return;

      const unified = await hydrateUnifiedProfilePhoto(profileRow, userId);
      if (epoch !== sessionEpochRef.current) return;

      const freshRow = (await fetchProfileRowForUser(userId)) ?? profileRow;

      if (freshRow) {
        setProfilePhotoUrl(
          freshRow.avatar_url ??
            freshRow.reference_photo_url ??
            freshRow.profile_photo_url ??
            null,
        );
        remoteVersionsRef.current = {
          avatar: freshRow.avatar_updated_at ?? null,
          reference:
            freshRow.reference_photo_updated_at ??
            freshRow.profile_photo_updated_at ??
            null,
        };
      } else {
        setProfilePhotoUrl(null);
        remoteVersionsRef.current = { avatar: null, reference: null };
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

      if (epoch !== sessionEpochRef.current) return;
      setPhotoState(unified);
      if (__DEV__) {
        console.log("[ProfileContext] hydrated", {
          photo: !!unified,
          hasRow: !!freshRow,
          avatarPath: freshRow?.avatar_path ?? null,
          referencePath: freshRow?.reference_photo_path ?? freshRow?.profile_photo_path ?? null,
        });
      }
    } catch (e) {
      console.warn("[ProfileContext] refresh:", e);
    } finally {
      if (epoch === sessionEpochRef.current) {
        setPhotoSyncing(false);
        setProfileReady(true);
      }
    }
  }, []);

  useEffect(() => {
    void refreshProfile();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        sessionEpochRef.current += 1;
        remoteVersionsRef.current = { avatar: null, reference: null };
        setProfileReady(false);
        void refreshProfile();
      }
      if (event === "SIGNED_OUT") {
        sessionEpochRef.current += 1;
        remoteVersionsRef.current = { avatar: null, reference: null };
        setUser(null);
        setPhotoState(null);
        setProfilePhotoUrl(null);
        setPhotoSyncing(false);
        setProfileReady(true);
        const clearPromise = clearUserSessionData().then(() => {
          queryClient.clear();
        });
        clearInFlightRef.current = clearPromise.finally(() => {
          if (clearInFlightRef.current === clearPromise) {
            clearInFlightRef.current = null;
          }
        });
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

  const setPhoto = useCallback((uri: string | null) => {
    setPhotoState(uri);
    if (!uri) {
      setProfilePhotoUrl(null);
      remoteVersionsRef.current = { avatar: null, reference: null };
    }
  }, []);

  return (
    <ProfileContext.Provider
      value={{
        user,
        avatarPhoto: photo,
        referencePhoto: photo,
        profilePhoto: photo,
        profilePhotoUrl,
        photoSyncing,
        profileReady,
        initials: initialsFromName(user?.name),
        refreshProfile,
        setProfilePhoto: setPhoto,
        setAvatarPhoto: setPhoto,
        setReferencePhoto: setPhoto,
        setUser,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export { saveUserPhoto, type PhotoKind };

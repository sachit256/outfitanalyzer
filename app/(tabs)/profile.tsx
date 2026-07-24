import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, Image, ActivityIndicator, SafeAreaView, Modal, Alert,
  Pressable,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import {
  LogOut, Edit3, BarChart2, Shirt, Crown, Camera,
  ChevronRight, Bell, Shield, HelpCircle, Star, Check,
  PlayCircle, ImagePlus, ImageOff, X,
  MessageSquare,
  History,
  FileText,
} from "lucide-react-native";
import colors from "@/constants/colors";
import ActionBar from "@/components/ActionBar";
import ProfileAvatar from "@/components/ProfileAvatar";
import ProfilePhotoCropModal from "@/components/ProfilePhotoCropModal";
import ProfilePhotosSection from "@/components/ProfilePhotosSection";
import ProfileDnaPeek from "@/components/ProfileDnaPeek";
import {
  supabase,
  saveUserPhoto,
  deleteUserPhoto,
  listSavedAnalyses,
  type SavedAnalysisRecord,
  type PhotoKind,
} from "@/supabase";
import StylePreferencesModal from "@/components/StylePreferencesModal";
import FeedbackModal from "@/components/FeedbackModal";
import SavedAnalysisViewerModal from "@/components/SavedAnalysisViewerModal";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import NotificationBadge, { NotificationIconBadge } from "@/components/notifications/NotificationBadge";
import BannerAdSlot from "@/components/ads/BannerAdSlot";
import { usePremium } from "@/context/PremiumContext";
import { useNotifications } from "@/context/NotificationsContext";
import { useProfile, AUTH_USER_KEY, type ProfileUser } from "@/context/ProfileContext";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";
import { clearUserSessionData, WARDROBE_KEY } from "@/lib/userSession";
import { loadStyleDnaHistory } from "@/lib/styleDna";
import { queryClient } from "@/lib/queryClient";
import { rateTheApp } from "@/lib/rateApp";

export default function ProfileScreen() {
  const {
    user,
    setUser,
    avatarPhoto,
    referencePhoto,
    setAvatarPhoto,
    setReferencePhoto,
    photoSyncing,
    initials,
    refreshProfile,
  } = useProfile();
  const [wardrobeCount, setWardrobeCount] = useState(0);
  const [analysisCount, setAnalysisCount] = useState(0);
  const [editing,       setEditing]       = useState(false);
  const [editName,      setEditName]      = useState("");
  const [saved,         setSaved]         = useState(false);
  const [photoPickerOpen,  setPhotoPickerOpen]  = useState(false);
  const [photoPickTarget,  setPhotoPickTarget]  = useState<PhotoKind>("reference");
  const [cropSourceUri,    setCropSourceUri]    = useState<string | null>(null);
  const pendingPickerLaunch = useRef<(() => void) | null>(null);
  const latestUserRef = useRef(user);
  latestUserRef.current = user;

  const [showPrefsModal,      setShowPrefsModal]      = useState(false);
  const [showFeedbackModal,   setShowFeedbackModal]   = useState(false);
  const [showPremiumPaywall,  setShowPremiumPaywall]  = useState(false);
  const [swappingPhotos,      setSwappingPhotos]      = useState(false);
  const { isPremium, refresh: refreshPremium } = usePremium();
  const { unreadCount, refresh: refreshNotifications } = useNotifications();
  const [savedAnalyses,     setSavedAnalyses]     = useState<SavedAnalysisRecord[]>([]);
  const [savedLoading,      setSavedLoading]      = useState(false);
  const [selectedSaved,     setSelectedSaved]     = useState<SavedAnalysisRecord | null>(null);

  const displayAvatarUri = avatarPhoto ?? referencePhoto;
  const activePickerUri = photoPickTarget === "avatar" ? avatarPhoto : referencePhoto;

  useEffect(() => {
    if (!editing && user) setEditName(user.name);
  }, [user?.name, editing]);

  useFocusEffect(useCallback(() => {
    void refreshPremium();
    void refreshNotifications();
    (async () => {
      setSavedLoading(true);
      const [wardrobeData, dnaHistory, cloudSaved] = await Promise.all([
        AsyncStorage.getItem(WARDROBE_KEY),
        loadStyleDnaHistory(),
        listSavedAnalyses(),
      ]);
      setSavedAnalyses(cloudSaved);
      setSavedLoading(false);

      const u = latestUserRef.current;
      if (u) setEditName(u.name);
      if (wardrobeData) {
        try { setWardrobeCount(JSON.parse(wardrobeData).length); } catch {}
      }

      const history = dnaHistory;
      setAnalysisCount(cloudSaved.length > 0 ? cloudSaved.length : history.length);
    })();
  }, [refreshPremium, refreshNotifications]));

  const saveEditName = async () => {
    if (!user || !editName.trim()) return;
    const updated: ProfileUser = { ...user, name: editName.trim() };
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
    setUser(updated);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const openPhotoPicker = (kind: PhotoKind) => {
    setPhotoPickTarget(kind);
    setPhotoPickerOpen(true);
  };

  const applyPickedPhoto = async (uri: string) => {
    const kind = photoPickTarget;
    try {
      const localUri = await saveUserPhoto(kind, uri);
      if (kind === "avatar") setAvatarPhoto(localUri);
      else setReferencePhoto(localUri);
    } catch (e) {
      console.warn("[Profile] saveUserPhoto:", e);
      Alert.alert(
        "Could not save photo",
        "Your photo was selected but could not be saved. Please try again.",
      );
    }
  };

  /**
   * Swap (or copy) Avatar ⇄ AI Reference in one tap.
   *
   * • Both set → exchange the two photos.
   * • Only one set → copy it into the empty slot (keep the source).
   *
   * UI is updated optimistically so the action feels instant; the actual
   * disk copies + Supabase uploads happen in the background. On native we
   * stash the original Avatar bytes in a temp file before saving so the two
   * concurrent `saveUserPhoto` calls don't read and overwrite each other.
   */
  const swapPhotos = async () => {
    if (swappingPhotos) return;
    const prevAvatar = avatarPhoto;
    const prevReference = referencePhoto;
    if (!prevAvatar && !prevReference) return;

    // ── Single-photo case → copy into the empty slot, keep the source ─────
    if (!prevAvatar || !prevReference) {
      const source = (prevAvatar ?? prevReference)!;
      const targetKind: PhotoKind = prevAvatar ? "reference" : "avatar";

      if (targetKind === "reference") setReferencePhoto(source);
      else setAvatarPhoto(source);

      setSwappingPhotos(true);
      try {
        const saved = await saveUserPhoto(targetKind, source);
        if (targetKind === "reference") setReferencePhoto(saved);
        else setAvatarPhoto(saved);
      } catch (e) {
        console.warn("[Profile] copyPhoto:", e);
        if (targetKind === "reference") setReferencePhoto(prevReference);
        else setAvatarPhoto(prevAvatar);
        Alert.alert("Could not copy photo", "Please try again.");
      } finally {
        setSwappingPhotos(false);
      }
      return;
    }

    // ── Both set → true swap ──────────────────────────────────────────────
    setAvatarPhoto(prevReference);
    setReferencePhoto(prevAvatar);
    setSwappingPhotos(true);

    try {
      if (Platform.OS === "web") {
        // Web URIs are self-contained (data: URLs) — no read/write race
        const [savedAvatar, savedReference] = await Promise.all([
          saveUserPhoto("avatar", prevReference),
          saveUserPhoto("reference", prevAvatar),
        ]);
        setAvatarPhoto(savedAvatar);
        setReferencePhoto(savedReference);
      } else {
        // Native: stash the original Avatar bytes before we overwrite the slot
        const tmpPath = `${FileSystem.cacheDirectory}swap_avatar_backup.jpg`;
        await FileSystem.copyAsync({ from: prevAvatar, to: tmpPath });
        try {
          const savedAvatar = await saveUserPhoto("avatar", prevReference);
          const savedReference = await saveUserPhoto("reference", tmpPath);
          setAvatarPhoto(savedAvatar);
          setReferencePhoto(savedReference);
        } finally {
          await FileSystem.deleteAsync(tmpPath, { idempotent: true }).catch(() => {});
        }
      }
    } catch (e) {
      console.warn("[Profile] swapPhotos:", e);
      setAvatarPhoto(prevAvatar);
      setReferencePhoto(prevReference);
      Alert.alert("Could not swap photos", "Please try again.");
    } finally {
      setSwappingPhotos(false);
    }
  };

  const openCropForPhoto = (uri: string) => {
    setCropSourceUri(uri);
  };

  const schedulePickerAfterSheetClose = (launch: () => void) => {
    pendingPickerLaunch.current = launch;
    setPhotoPickerOpen(false);
  };

  /** Match Wardrobe: iOS uses Modal onDismiss; short defer only (no InteractionManager). */
  const flushPendingImagePicker = useCallback(() => {
    const launch = pendingPickerLaunch.current;
    if (!launch) return;
    pendingPickerLaunch.current = null;
    requestAnimationFrame(() => {
      setTimeout(() => void launch(), Platform.OS === "ios" ? 32 : 48);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === "ios") return;
    if (photoPickerOpen) return;
    const launch = pendingPickerLaunch.current;
    if (!launch) return;
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      if (pendingPickerLaunch.current !== launch) return;
      pendingPickerLaunch.current = null;
      void launch();
    }, 48);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [photoPickerOpen]);

  const pickFromLibrary = (fromSheet = false) => {
    const launch = async () => {
      if (!(await ensureMediaLibraryPermission())) return;
      try {
        const picked = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          allowsEditing: false,
        });
        const uri = picked.canceled ? null : picked.assets[0]?.uri;
        if (uri) openCropForPhoto(uri);
      } catch (e) {
        console.warn("[Profile] gallery:", e);
        Alert.alert("Gallery unavailable", "Could not open your photo library. Please try again.");
      }
    };
    if (fromSheet) schedulePickerAfterSheetClose(launch);
    else void launch();
  };

  const pickFromCamera = (fromSheet = false) => {
    const launch = async () => {
      if (!(await ensureCameraPermission())) return;
      try {
        const picked = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          allowsEditing: false,
        });
        const uri = picked.canceled ? null : picked.assets[0]?.uri;
        if (uri) openCropForPhoto(uri);
      } catch (e) {
        console.warn("[Profile] camera:", e);
        Alert.alert("Camera unavailable", "Could not open the camera. Please try again.");
      }
    };
    if (fromSheet) schedulePickerAfterSheetClose(launch);
    else void launch();
  };

  const removePhoto = async () => {
    const kind = photoPickTarget;
    pendingPickerLaunch.current = null;
    setPhotoPickerOpen(false);
    await deleteUserPhoto(kind);
    if (kind === "avatar") setAvatarPhoto(null);
    else setReferencePhoto(null);
    await refreshProfile();
  };

  const logout = async () => {
    await clearUserSessionData();
    queryClient.clear();
    await supabase.auth.signOut();
    router.replace("/auth");
  };

  const joinedDate = user?.joinedAt
    ? new Date(user.joinedAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "";

  const openSavedResults = (item: SavedAnalysisRecord) => {
    setSelectedSaved(null);
    router.push({
      pathname: "/results" as any,
      params: {
        imageUri: item.image_url,
        imageBase64: item.image_url,
        analysis: JSON.stringify(item.analysis_json),
      },
    } as any);
  };

  const PREFS: { Icon: any; label: string; hint: string; onPress?: () => void; badge?: number }[] = [
    {
      Icon: Bell,
      label: "Notifications",
      hint: unreadCount > 0
        ? `${unreadCount} new alert${unreadCount === 1 ? "" : "s"} · open inbox`
        : "Alerts & preferences",
      badge: unreadCount,
      onPress: () => router.push("/notification-settings" as any),
    },
    { Icon: Star,   label: "Style Preferences", hint: "Personalise AI results", onPress: () => setShowPrefsModal(true) },
    { Icon: Shield, label: "Privacy Policy",    hint: "How we handle your data", onPress: () => router.push("/privacy-policy") },
    { Icon: FileText, label: "Terms of Use",      hint: "Licence & acceptable use",   onPress: () => router.push("/terms-of-use") },
  ];

  const SUPPORT = [
    { Icon: HelpCircle,     label: "Help & FAQ",       hint: "Quick answers about the app",   onPress: () => router.push("/help-faq") },
    { Icon: MessageSquare,  label: "Send Feedback",    hint: "Suggestions & feature requests", onPress: () => setShowFeedbackModal(true)               },
    {
      Icon: Star,
      label: "Rate the App",
      hint: Platform.OS === "ios" ? "Rate us on the App Store" : "Rate us on Google Play",
      onPress: () => { void rateTheApp(); },
    },
    { Icon: PlayCircle,     label: "Show Walkthrough", hint: "Replay the onboarding tour",     onPress: () => router.push("/onboarding" as any)        },
  ];

  return (
    <SafeAreaView style={s.container}>
      <ActionBar
        title="Profile"
        subtitle="Your style identity"
        rightContent={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity
              onPress={() => router.push("/notifications" as any)}
              hitSlop={10}
              activeOpacity={0.75}
            >
              <NotificationIconBadge count={unreadCount} size="sm">
                <View style={s.notifBellBtn}>
                  <Bell size={16} color={colors.primary} strokeWidth={2} />
                </View>
              </NotificationIconBadge>
            </TouchableOpacity>
            {saved && (
              <View style={s.savedBadge}>
                <Check size={12} color={colors.success} strokeWidth={2.5} />
                <Text style={s.savedTxt}>Saved</Text>
              </View>
            )}
            <TouchableOpacity style={s.logoutIconBtn} onPress={logout}>
              <LogOut size={16} color={colors.accent} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        }
      />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Avatar + name */}
        <View style={s.avatarSection}>
          <View style={s.avatarWrap}>
            <ProfileAvatar
              uri={displayAvatarUri}
              initials={initials}
              size={96}
              syncing={photoSyncing && !displayAvatarUri}
              onPress={() => openPhotoPicker("avatar")}
            />
            {photoSyncing && displayAvatarUri ? (
              <View style={s.syncRing} />
            ) : null}
            <TouchableOpacity style={s.camBadge} onPress={() => openPhotoPicker("avatar")} activeOpacity={0.85}>
              <Camera size={11} color={colors.bg} strokeWidth={2.5} />
            </TouchableOpacity>
          </View>

          {editing ? (
            <View style={s.editRow}>
              <TextInput
                style={s.editInput}
                value={editName}
                onChangeText={setEditName}
                autoFocus
                selectionColor={colors.primary}
                returnKeyType="done"
                onSubmitEditing={saveEditName}
              />
              <TouchableOpacity style={s.saveBadge} onPress={saveEditName}>
                <Text style={s.saveBadgeTxt}>Save</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={s.nameRow} onPress={() => setEditing(true)} activeOpacity={0.7}>
              <Text style={s.nameText}>{user?.name ?? "—"}</Text>
              <Edit3 size={14} color={colors.textMuted} strokeWidth={2} />
            </TouchableOpacity>
          )}

          <Text style={s.emailText}>{user?.email ?? ""}</Text>
          {!!joinedDate && <Text style={s.joinedText}>Member since {joinedDate}</Text>}
        </View>

        {/* Stats */}
        <View style={s.statsCard}>
          <View style={s.statItem}>
            <BarChart2 size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={s.statNum}>{analysisCount || "—"}</Text>
            <Text style={s.statLabel}>Analyses</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statItem}>
            <Shirt size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={s.statNum}>{wardrobeCount || "—"}</Text>
            <Text style={s.statLabel}>Wardrobe</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statItem}>
            <Crown size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={s.statNum}>—</Text>
            <Text style={s.statLabel}>Celeb Looks</Text>
          </View>
        </View>

        <View style={s.section}>
          <ProfilePhotosSection
            avatarUri={avatarPhoto}
            referenceUri={referencePhoto}
            onPickAvatar={() => openPhotoPicker("avatar")}
            onPickReference={() => openPhotoPicker("reference")}
            onSwap={swapPhotos}
            swapping={swappingPhotos}
          />
        </View>

        {/* <View style={s.section}>
          <ProfileDnaPeek />
        </View> */}

        {/* <TouchableOpacity
          style={[s.section, s.studioRow]}
          onPress={() => router.push("/(tabs)/studio" as never)}
          activeOpacity={0.85}
        >
          <View style={s.studioIcon}>
            <Palette size={20} color={colors.primary} strokeWidth={1.7} />
          </View>
          <View style={s.studioBody}>
            <Text style={s.studioKicker}>STUDIO</Text>
            <Text style={s.studioTitle}>Hair, celebrity & skin AI</Text>
            <Text style={s.studioSub}>Try-ons use your reference photo</Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} strokeWidth={2} />
        </TouchableOpacity> */}

        {/* ── Saved analyses (Supabase) ── */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={s.sectionLabel}>SAVED ANALYSES</Text>
            {savedAnalyses.length > 0 && (
              <View style={s.savedCountPill}>
                <History size={11} color={colors.primary} strokeWidth={2} />
                <Text style={s.savedCountTxt}>{savedAnalyses.length}</Text>
              </View>
            )}
          </View>
          <Text style={s.savedHint}>
            Past outfit photos and reports reopen anytime without using AI credits again.
          </Text>
          {savedLoading ? (
            <View style={s.savedLoadingBox}>
              <ActivityIndicator color={colors.primary} />
              <Text style={s.savedLoadingTxt}>Loading your library…</Text>
            </View>
          ) : savedAnalyses.length === 0 ? (
            <View style={s.savedEmpty}>
              <ImageOff size={22} color={colors.primary} strokeWidth={1.5} />
              <Text style={s.savedEmptyTitle}>No saved analyses yet</Text>
              <Text style={s.savedEmptySub}>
                Analyze an outfit on the home tab it will appear here automatically.
              </Text>
            </View>
          ) : (
            <View style={s.savedGrid}>
              {savedAnalyses.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={s.savedThumb}
                  onPress={() => setSelectedSaved(item)}
                  activeOpacity={0.88}
                >
                  <Image source={{ uri: item.image_url }} style={s.savedThumbImg} resizeMode="cover" />
                  <View style={s.savedThumbOverlay}>
                    <Text style={s.savedThumbScore}>{item.overall_rating ?? "—"}/10</Text>
                    <Text style={s.savedThumbCat} numberOfLines={1}>
                      {item.style_category ?? "Outfit"}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* ── Premium ── */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={[s.sectionLabel, { marginBottom: 0 }]}>PREMIUM</Text>
            {isPremium && (
              <View style={s.premiumActiveBadge}>
                <Crown size={9} color={colors.primary} strokeWidth={2.5} />
                <Text style={s.premiumActiveBadgeTxt}>ACTIVE</Text>
              </View>
            )}
          </View>
          <View style={s.menuCard}>
            <TouchableOpacity
              style={s.menuRow}
              activeOpacity={0.7}
              onPress={() => {
                if (isPremium) router.push("/premium" as any);
                else setShowPremiumPaywall(true);
              }}
            >
              <View style={[s.menuIconWrap, { backgroundColor: colors.primary + "20", borderWidth: 0 }]}>
                <Crown size={16} color={colors.primary} strokeWidth={1.8} />
              </View>
              <View style={s.menuText}>
                <Text style={s.menuLabel}>StyleSense Premium</Text>
                <Text style={s.menuHint}>
                  {isPremium ? "All 9 AI tools unlocked" : "Unlock · 9 AI analysis tools"}
                </Text>
              </View>
              {isPremium ? (
                <ChevronRight size={15} color={colors.textMuted} strokeWidth={1.8} />
              ) : (
                <View style={s.premiumUnlockPill}>
                  <Text style={s.premiumUnlockPillTxt}>Unlock</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Preferences */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>PREFERENCES</Text>
          <View style={s.menuCard}>
            {PREFS.map(({ Icon, label, hint, onPress, badge }, i) => (
              <TouchableOpacity key={label} style={[s.menuRow, i > 0 && s.menuBorder]} activeOpacity={0.7} onPress={onPress ?? undefined}>
                <View style={s.menuIconWrap}>
                  <NotificationIconBadge count={badge ?? 0} size="sm">
                    <Icon size={16} color={colors.primary} strokeWidth={1.8} />
                  </NotificationIconBadge>
                </View>
                <View style={s.menuText}>
                  <View style={s.menuLabelRow}>
                    <Text style={s.menuLabel}>{label}</Text>
                    <NotificationBadge count={badge ?? 0} size="sm" />
                  </View>
                  <Text style={[s.menuHint, (badge ?? 0) > 0 && s.menuHintNew]}>{hint}</Text>
                </View>
                <ChevronRight size={15} color={colors.textMuted} strokeWidth={1.8} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Support */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>SUPPORT</Text>
          <View style={s.menuCard}>
            {SUPPORT.map(({ Icon, label, hint, onPress }, i) => (
              <TouchableOpacity
                key={label}
                style={[s.menuRow, i > 0 && s.menuBorder]}
                activeOpacity={0.7}
                onPress={onPress ?? undefined}
              >
                <View style={s.menuIconWrap}><Icon size={16} color={colors.primary} strokeWidth={1.8} /></View>
                <View style={s.menuText}>
                  <Text style={s.menuLabel}>{label}</Text>
                  <Text style={s.menuHint}>{hint}</Text>
                </View>
                <ChevronRight size={15} color={colors.textMuted} strokeWidth={1.8} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Sign out */}
        <TouchableOpacity style={s.signOutBtn} onPress={logout} activeOpacity={0.85}>
          <LogOut size={16} color={colors.accent} strokeWidth={2} />
          <Text style={s.signOutTxt}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={s.versionTxt}>StyleSense AI · v1.0.0</Text>
      </ScrollView>

      <BannerAdSlot placement="profile" />

      <StylePreferencesModal
        visible={showPrefsModal}
        onClose={() => setShowPrefsModal(false)}
      />

      <FeedbackModal
        visible={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
      />

      <PremiumPaywallModal
        visible={showPremiumPaywall}
        onClose={() => setShowPremiumPaywall(false)}
        onSuccess={() => {
          setShowPremiumPaywall(false);
          void refreshPremium();
        }}
      />

      <ProfilePhotoCropModal
        visible={!!cropSourceUri}
        imageUri={cropSourceUri ?? ""}
        onCancel={() => setCropSourceUri(null)}
        onComplete={async (uri) => {
          setCropSourceUri(null);
          await applyPickedPhoto(uri);
        }}
      />

      <Modal
        visible={photoPickerOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onDismiss={Platform.OS === "ios" ? flushPendingImagePicker : undefined}
        onRequestClose={() => {
          pendingPickerLaunch.current = null;
          setPhotoPickerOpen(false);
        }}
      >
        <View style={s.pickerOverlay}>
          <Pressable
            style={s.pickerBackdrop}
            onPress={() => {
              pendingPickerLaunch.current = null;
              setPhotoPickerOpen(false);
            }}
          />
          <View style={s.pickerSheet}>
            <View style={s.pickerHandle} />
            <Text style={s.pickerTitle}>
              {photoPickTarget === "avatar" ? "Update Avatar" : "Update AI Reference"}
            </Text>
            <Text style={s.pickerSub}>
              {photoPickTarget === "avatar"
                ? "Shown on your profile and app header"
                : "Used by Studio try-ons — hair, outfit & face tools"}
            </Text>
            <TouchableOpacity style={s.pickerOpt} onPress={() => pickFromCamera(true)} activeOpacity={0.7}>
              <View style={s.pickerOptIcon}><Camera size={18} color={colors.primary} strokeWidth={1.8} /></View>
              <View style={s.pickerOptText}>
                <Text style={s.pickerOptLabel}>Take a Photo</Text>
                <Text style={s.pickerOptHint}>Use your camera right now</Text>
              </View>
            </TouchableOpacity>
            <View style={s.pickerDivider} />
            <TouchableOpacity style={s.pickerOpt} onPress={() => pickFromLibrary(true)} activeOpacity={0.7}>
              <View style={s.pickerOptIcon}><ImagePlus size={18} color={colors.primary} strokeWidth={1.8} /></View>
              <View style={s.pickerOptText}>
                <Text style={s.pickerOptLabel}>Choose from Library</Text>
                <Text style={s.pickerOptHint}>Pick an existing photo</Text>
              </View>
            </TouchableOpacity>
            {activePickerUri ? (
              <>
                <View style={s.pickerDivider} />
                <TouchableOpacity style={s.pickerOpt} onPress={removePhoto} activeOpacity={0.7}>
                  <View style={[s.pickerOptIcon, s.pickerOptIconRed]}><X size={18} color={colors.accent} strokeWidth={1.8} /></View>
                  <View style={s.pickerOptText}>
                    <Text style={[s.pickerOptLabel, { color: colors.accent }]}>
                      {photoPickTarget === "avatar" ? "Remove Avatar" : "Remove Reference"}
                    </Text>
                    <Text style={s.pickerOptHint}>
                      {photoPickTarget === "avatar" ? "Show initials until you add one" : "Studio tools will ask for a photo"}
                    </Text>
                  </View>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <SavedAnalysisViewerModal
        item={selectedSaved}
        onClose={() => setSelectedSaved(null)}
        onViewResults={openSavedResults}
        onDeleted={(id) => setSavedAnalyses((prev) => {
          const next = prev.filter((x) => x.id !== id);
          setAnalysisCount(next.length);
          return next;
        })}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { paddingBottom: 40 },

  savedBadge:    { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.success + "18", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.success + "40", marginRight: 10 },
  savedTxt:      { fontSize: 12, fontWeight: "700" as const, color: colors.success },
  logoutIconBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.accent + "15", borderWidth: 1, borderColor: colors.accent + "30", alignItems: "center", justifyContent: "center" },

  avatarSection:  { alignItems: "center", paddingVertical: 20, gap: 6 },
  avatarWrap: {
    position: "relative",
    width: 96,
    height: 96,
    marginBottom: 6,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  syncRing: {
    position: "absolute",
    top: -4,
    left: -4,
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 2,
    borderColor: colors.primary + "55",
    borderStyle: "dashed",
  },
  camBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.bg,
  },
  nameRow:     { flexDirection: "row", alignItems: "center", gap: 8 },
  nameText:    { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary },
  editRow:     { flexDirection: "row", alignItems: "center", gap: 10 },
  editInput:   { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, borderBottomWidth: 2, borderBottomColor: colors.primary, paddingVertical: 2, minWidth: 120 },
  saveBadge:   { backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  saveBadgeTxt:{ fontSize: 13, fontWeight: "800" as const, color: colors.bg },
  emailText:   { fontSize: 14, color: colors.textSecondary },
  joinedText:  { fontSize: 12, color: colors.textMuted },

  statsCard:   { flexDirection: "row", marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 15 },
  statItem:    { flex: 1, alignItems: "center", gap: 6 },
  statNum:     { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary },
  statLabel:   { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const, textAlign: "center" },
  statDivider: { width: 1, backgroundColor: colors.separator, marginVertical: 4 },

  // ── Section layout
  section:      { marginTop: 22, paddingHorizontal: 20 },
  sectionRow:   { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  sectionLabel: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2, flex: 1, marginBottom: 10 },

  savedHint:       { fontSize: 12, color: colors.textMuted, lineHeight: 18, marginBottom: 12, marginTop: -4 },
  savedCountPill:  { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary + "16", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.primary + "35" },
  savedCountTxt:   { fontSize: 11, fontWeight: "800", color: colors.primary },
  savedLoadingBox: { alignItems: "center", paddingVertical: 28, gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder },
  savedLoadingTxt: { fontSize: 13, color: colors.textMuted },
  savedEmpty:      { alignItems: "center", paddingVertical: 24, paddingHorizontal: 20, gap: 8, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder },
  savedEmptyTitle: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  savedEmptySub:   { fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 18 },
  savedGrid:       { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  savedThumb:      { width: "31%", aspectRatio: 0.78, borderRadius: 14, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder },
  savedThumbImg:   { width: "100%", height: "100%" },
  savedThumbOverlay: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    paddingHorizontal: 8, paddingVertical: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  savedThumbScore: { fontSize: 12, fontWeight: "800", color: colors.primary },
  savedThumbCat:   { fontSize: 9, fontWeight: "600", color: colors.textSecondary, marginTop: 1 },

  studioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
  },
  studioIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary + "14",
    alignItems: "center",
    justifyContent: "center",
  },
  studioBody: { flex: 1, gap: 2 },
  studioKicker: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.2 },
  studioTitle: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  studioSub: { fontSize: 12, color: colors.textMuted },

  // ── Menu sections
  menuCard:     { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  menuRow:      { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  menuBorder:   { borderTopWidth: 1, borderTopColor: colors.separator },
  menuIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary + "14", alignItems: "center", justifyContent: "center" },
  menuText:     { flex: 1 },
  menuLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  menuLabel:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  menuHint:     { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  menuHintNew:  { color: colors.primary, fontWeight: "600" as const },
  notifBellBtn: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.primary + "18",
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: colors.primary + "33",
  },

  premiumActiveBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: colors.primary + "18", borderRadius: 8,
    paddingHorizontal: 9, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.primary + "40",
  },
  premiumActiveBadgeTxt: {
    fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 0.8,
  },
  premiumUnlockPill: {
    backgroundColor: colors.primary, borderRadius: 9,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  premiumUnlockPillTxt: {
    fontSize: 11, fontWeight: "800" as const, color: colors.bg,
  },

  signOutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginHorizontal: 20, marginTop: 24, backgroundColor: colors.accent + "0F", borderRadius: 14, paddingVertical: 16, borderWidth: 1, borderColor: colors.accent + "30" },
  signOutTxt: { fontSize: 15, fontWeight: "700" as const, color: colors.accent },

  versionTxt: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 20 },

  // ── Photo picker modal
  pickerOverlay:    { flex: 1, justifyContent: "flex-end" },
  pickerBackdrop:   { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.55)" },
  pickerSheet:      {
    backgroundColor: "#0E0E0E",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingBottom: Platform.OS === "ios" ? 40 : 28,
    elevation: 24,
    zIndex: 2,
  },
  pickerHandle:     { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.separator, alignSelf: "center", marginTop: 10, marginBottom: 16 },
  pickerTitle:      { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.3 },
  pickerSub:        { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 4, marginBottom: 16 },
  pickerOpt:        { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 16 },
  pickerOptIcon:    { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  pickerOptIconRed: { backgroundColor: colors.accent + "14", borderColor: colors.accent + "30" },
  pickerOptText:    { flex: 1 },
  pickerOptLabel:   { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  pickerOptHint:    { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  pickerDivider:    { height: 1, backgroundColor: colors.separator, marginHorizontal: 20 },
});

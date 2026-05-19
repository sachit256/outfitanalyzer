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
import {
  LogOut, Edit3, Sparkles, Shirt, Crown, Camera,
  ChevronRight, Bell, Shield, HelpCircle, Star, Check,
  PlayCircle, TrendingUp, User, ImagePlus, X,
  Scissors, Wand2, RotateCcw, MessageSquare,
  History,
  FileText,
} from "lucide-react-native";
import { useMutation } from "@tanstack/react-query";
import colors from "@/constants/colors";
import ActionBar from "@/components/ActionBar";
import ProfileAvatar from "@/components/ProfileAvatar";
import ProfilePhotoCropModal from "@/components/ProfilePhotoCropModal";
import StyleProgressChart, { MonthPoint } from "@/components/StyleProgressChart";
import {
  supabase,
  saveProfilePhoto,
  deleteProfilePhoto,
  listSavedAnalyses,
  type SavedAnalysisRecord,
} from "@/supabase";
import StylePreferencesModal from "@/components/StylePreferencesModal";
import FeedbackModal from "@/components/FeedbackModal";
import SavedAnalysisViewerModal from "@/components/SavedAnalysisViewerModal";
import PremiumPaywallModal from "@/components/PremiumPaywallModal";
import HairResult3DViewerModal from "@/components/HairResult3DViewerModal";
import { usePremium } from "@/context/PremiumContext";
import { useProfile, AUTH_USER_KEY, type ProfileUser } from "@/context/ProfileContext";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";

// ── Hair try-on helpers ──────────────────────────────────────────────────────

type HairStyle = { id: string; label: string; desc: string };
type HairGender = "female" | "male";

const FEMALE_STYLES: HairStyle[] = [
  { id: "lob",      label: "Lob",            desc: "a collarbone-length lob (long bob) with soft ends and face-framing layers" },
  { id: "bob",      label: "Bob Cut",         desc: "a sleek chin-length bob cut with clean blunt ends" },
  { id: "waves",    label: "Beach Waves",     desc: "loose natural beach waves with tousled sun-kissed texture" },
  { id: "curly",    label: "Curly Natural",   desc: "voluminous natural curls with a defined curl pattern and frizz-free finish" },
  { id: "straight", label: "Sleek Straight",  desc: "pin-straight glossy smooth hair falling perfectly sleek" },
  { id: "pixie",    label: "Pixie Cut",       desc: "a chic feminine pixie cut with textured top layers and soft sides" },
  { id: "layers",   label: "Long Layers",     desc: "long hair with soft cascading layers, feathered ends and volume at the crown" },
  { id: "braids",   label: "Box Braids",      desc: "neat protective box braids styled down past the shoulders" },
  { id: "bun",      label: "High Bun",        desc: "an elegant sleek high bun with smooth pulled-back hair and baby hairs" },
  { id: "bangs",    label: "Curtain Bangs",   desc: "trendy curtain bangs parted softly in the middle, framing the face" },
  { id: "updo",     label: "Elegant Updo",    desc: "a sophisticated updo with loose romantic curls and face-framing tendrils" },
  { id: "shag",     label: "Shag Cut",        desc: "a textured shag with choppy layers, curtain bangs and effortless lived-in look" },
];

const MALE_STYLES: HairStyle[] = [
  { id: "crew",     label: "Crew Cut",        desc: "a clean short crew cut with tapered sides and a neat finish" },
  { id: "buzz",     label: "Buzz Cut",        desc: "a uniform close-cropped buzz cut all over the head" },
  { id: "undercut", label: "Undercut",        desc: "a sharp undercut with closely shaved sides and longer textured hair on top" },
  { id: "pompadour",label: "Pompadour",       desc: "a classic men's pompadour swept back with volume at the front and tapered sides" },
  { id: "fade",     label: "Skin Fade",       desc: "a high skin fade with short textured hair on top blending seamlessly" },
  { id: "sidepart", label: "Side Part",       desc: "a clean side part with combed hair, classic and polished" },
  { id: "slicked",  label: "Slicked Back",    desc: "slicked-back hair combed away from the face with a natural sheen" },
  { id: "quiff",    label: "Textured Quiff",  desc: "a textured quiff with lifted volume at the front and tapered sides" },
  { id: "crop",     label: "French Crop",     desc: "a neat French crop with a short textured fringe across the forehead" },
  { id: "manbun",   label: "Man Bun",         desc: "a tidy half-up man bun with loose sides and natural texture" },
  { id: "curly",    label: "Curly Top",       desc: "natural curls on top with close-cropped sides for a modern look" },
  { id: "ivy",      label: "Ivy League",      desc: "an Ivy League cut, slightly longer than a crew cut, neatly combed to the side" },
];

async function toBase64Hair(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const MAX = 1024;
          const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
          canvas.width  = Math.round(img.naturalWidth  * scale);
          canvas.height = Math.round(img.naturalHeight * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) { reject(new Error("No canvas ctx")); return; }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.75));
        } catch (e) { reject(e); }
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = uri;
    });
  }
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = "blob";
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror  = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error("XHR failed"));
    xhr.open("GET", uri);
    xhr.send();
  });
}

const WARDROBE_KEY    = "wardrobe_items";
const DNA_KEY         = "style_dna_history";
const HAIR_GENDER_KEY = "hair_tryon_gender";

export default function ProfileScreen() {
  const {
    user,
    setUser,
    profilePhoto,
    setProfilePhoto,
    photoSyncing,
    initials,
  } = useProfile();
  const [wardrobeCount, setWardrobeCount] = useState(0);
  const [analysisCount, setAnalysisCount] = useState(0);
  const [editing,       setEditing]       = useState(false);
  const [editName,      setEditName]      = useState("");
  const [saved,         setSaved]         = useState(false);
  const [monthlyData,    setMonthlyData]    = useState<MonthPoint[]>([]);
  const [isMonthly,      setIsMonthly]      = useState(false);
  const [chartWidth,     setChartWidth]     = useState(0);
  const [photoPickerOpen,  setPhotoPickerOpen]  = useState(false);
  const [cropSourceUri,    setCropSourceUri]    = useState<string | null>(null);
  const pendingPickerLaunch = useRef<(() => void) | null>(null);
  const latestUserRef = useRef(user);
  latestUserRef.current = user;

  const [showPrefsModal,      setShowPrefsModal]      = useState(false);
  const [showFeedbackModal,   setShowFeedbackModal]   = useState(false);
  const [showPremiumPaywall,  setShowPremiumPaywall]  = useState(false);
  const { isPremium, refresh: refreshPremium } = usePremium();
  const [savedAnalyses,     setSavedAnalyses]     = useState<SavedAnalysisRecord[]>([]);
  const [savedLoading,      setSavedLoading]      = useState(false);
  const [selectedSaved,     setSelectedSaved]     = useState<SavedAnalysisRecord | null>(null);

  // ── Hair try-on state ──
  const [hairGender,  setHairGenderState] = useState<HairGender>("female");
  const [hairStyleId, setHairStyleId]     = useState<string | null>(null);
  const [hairCustom,  setHairCustom]      = useState("");
  const [hairResult,  setHairResult]      = useState<string | null>(null);
  const [hair3dOpen,  setHair3dOpen]      = useState(false);

  useEffect(() => {
    if (!hairResult) setHair3dOpen(false);
  }, [hairResult]);

  const setHairGender = async (g: HairGender) => {
    setHairGenderState(g);
    setHairStyleId(null);
    setHairResult(null);
    setHairCustom("");
    await AsyncStorage.setItem(HAIR_GENDER_KEY, g);
  };

  const activeStyles = hairGender === "female" ? FEMALE_STYLES : MALE_STYLES;

  const hairMutation = useMutation({
    mutationFn: async ({ styleDesc, gender, photoUri }: { styleDesc: string; gender: HairGender; photoUri: string }) => {
      const base64 = await toBase64Hair(photoUri);
      const genderContext = gender === "female"
        ? "a woman's hairstyle — feminine, styled appropriately for a woman"
        : "a man's hairstyle — masculine, styled appropriately for a man";
      const prompt =
        `ABSOLUTE PRIORITY: The person's face must remain 100% IDENTICAL. ` +
        `DO NOT change facial features, skin tone, face structure, or body in ANY way.\n\n` +
        `Transform ONLY the hairstyle to: ${styleDesc}.\n` +
        `This is ${genderContext}.\n\n` +
        `STRICT RULES:\n` +
        `- Face must look exactly the same — same eyes, nose, lips, skin tone\n` +
        `- Keep clothing and background completely unchanged\n` +
        `- ONLY change the hair style, length, cut and texture as described\n` +
        `- Make the hairstyle look photorealistic, natural and gender-appropriate\n` +
        `- Zero facial modifications whatsoever`;
      const res = await fetch("https://toolkit.rork.com/images/edit/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, images: [{ type: "image", image: base64 }], aspectRatio: "3:4" }),
      });
      if (!res.ok) throw new Error("Generation failed");
      const data = await res.json();
      return `data:${data.image.mimeType};base64,${data.image.base64Data}`;
    },
    onSuccess: (uri) => setHairResult(uri),
    onError: () => Alert.alert("Hair Try-On", "Generation failed — please try again."),
  });

  useEffect(() => {
    if (!editing && user) setEditName(user.name);
  }, [user?.name, editing]);

  useFocusEffect(useCallback(() => {
    void refreshPremium();
    (async () => {
      setSavedLoading(true);
      const [wardrobeData, dnaRaw, savedGender, cloudSaved] = await Promise.all([
        AsyncStorage.getItem(WARDROBE_KEY),
        AsyncStorage.getItem(DNA_KEY),
        AsyncStorage.getItem(HAIR_GENDER_KEY),
        listSavedAnalyses(),
      ]);
      setSavedAnalyses(cloudSaved);
      setSavedLoading(false);
      if (savedGender === "male" || savedGender === "female") setHairGenderState(savedGender);

      const u = latestUserRef.current;
      if (u) setEditName(u.name);
      if (wardrobeData) {
        try { setWardrobeCount(JSON.parse(wardrobeData).length); } catch {}
      }

      // Process DNA history into chart points
      const history: Array<{ date: string; rating: number }> = dnaRaw
        ? JSON.parse(dnaRaw)
        : [];
      setAnalysisCount(cloudSaved.length > 0 ? cloudSaved.length : history.length);

      const byMonth: Record<string, { scores: number[]; label: string }> = {};
      for (const entry of history) {
        const d   = new Date(entry.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const lbl = d.toLocaleDateString("en-US", { month: "short" });
        if (!byMonth[key]) byMonth[key] = { scores: [], label: lbl };
        byMonth[key].scores.push(entry.rating);
      }

      const monthKeys = Object.keys(byMonth);
      const useMonthly = monthKeys.length >= 2;
      setIsMonthly(useMonthly);

      let points: MonthPoint[];
      if (useMonthly) {
        // Multi-month: show monthly averages (last 6 months)
        points = Object.entries(byMonth)
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-6)
          .map(([, { scores, label }]) => ({
            label,
            avg: scores.reduce((s, v) => s + v, 0) / scores.length,
            count: scores.length,
          }));
      } else {
        // Single month or less: show individual sessions (last 10), labelled by day number
        const sessions = history.slice(-10);
        points = sessions.map((entry, i) => {
          const d = new Date(entry.date);
          // Only label first, last, and every 2nd point to avoid crowding
          const showLabel = i === 0 || i === sessions.length - 1 || sessions.length <= 5 || i % 2 === 0;
          const label = showLabel ? String(d.getDate()) : "";
          return { label, avg: entry.rating, count: 1 };
        });
      }

      setMonthlyData(points);
    })();
  }, [refreshPremium]));

  const saveEditName = async () => {
    if (!user || !editName.trim()) return;
    const updated: ProfileUser = { ...user, name: editName.trim() };
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
    setUser(updated);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const pickProfilePhoto = () => setPhotoPickerOpen(true);

  const applyPickedPhoto = async (uri: string) => {
    setProfilePhoto(uri);
    try {
      await saveProfilePhoto(uri);
    } catch (e) {
      console.warn("[Profile] saveProfilePhoto:", e);
      Alert.alert(
        "Could not save photo",
        "Your photo was selected but could not be saved. Please try again.",
      );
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
    pendingPickerLaunch.current = null;
    setPhotoPickerOpen(false);
    await deleteProfilePhoto();
    setProfilePhoto(null);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    await AsyncStorage.removeItem(AUTH_USER_KEY);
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

  const trend = monthlyData.length >= 2
    ? monthlyData[monthlyData.length - 1].avg - monthlyData[monthlyData.length - 2].avg
    : null;
  const trendUp = trend !== null && trend >= 0;

  const PREFS: { Icon: any; label: string; hint: string; onPress?: () => void }[] = [
    { Icon: Bell,   label: "Notifications",     hint: "Manage your alerts",    onPress: () => router.push("/notifications") },
    { Icon: Star,   label: "Style Preferences", hint: "Personalise AI results", onPress: () => setShowPrefsModal(true) },
    { Icon: Shield, label: "Privacy Policy",    hint: "How we handle your data", onPress: () => router.push("/privacy-policy") },
    { Icon: FileText, label: "Terms of Use",      hint: "Licence & acceptable use",   onPress: () => router.push("/terms-of-use") },
  ];

  const SUPPORT = [
    { Icon: HelpCircle,     label: "Help & FAQ",       hint: "Quick answers about the app",   onPress: () => router.push("/help-faq") },
    { Icon: MessageSquare,  label: "Send Feedback",    hint: "Suggestions & feature requests", onPress: () => setShowFeedbackModal(true)               },
    { Icon: Star,           label: "Rate the App",     hint: "Share your experience",          onPress: undefined                                      },
    { Icon: PlayCircle,     label: "Show Walkthrough", hint: "Replay the onboarding tour",     onPress: () => router.push("/onboarding" as any)        },
  ];

  return (
    <SafeAreaView style={s.container}>
      <ActionBar
        title="Profile"
        subtitle="Your style identity"
        rightContent={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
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
              uri={profilePhoto}
              initials={initials}
              size={96}
              syncing={photoSyncing && !profilePhoto}
              onPress={pickProfilePhoto}
            />
            {photoSyncing && profilePhoto ? (
              <View style={s.syncRing} />
            ) : null}
            <TouchableOpacity style={s.camBadge} onPress={pickProfilePhoto} activeOpacity={0.85}>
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
            <Sparkles size={18} color={colors.primary} strokeWidth={1.8} />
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
            Past outfit photos and reports — reopen anytime without using AI credits again.
          </Text>
          {savedLoading ? (
            <View style={s.savedLoadingBox}>
              <ActivityIndicator color={colors.primary} />
              <Text style={s.savedLoadingTxt}>Loading your library…</Text>
            </View>
          ) : savedAnalyses.length === 0 ? (
            <View style={s.savedEmpty}>
              <Sparkles size={22} color={colors.primary} strokeWidth={1.5} />
              <Text style={s.savedEmptyTitle}>No saved analyses yet</Text>
              <Text style={s.savedEmptySub}>
                Analyze an outfit on the home tab — it will appear here automatically.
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

        {/* ── My Photo / Add Me ── */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>MY PHOTO</Text>
          <View style={s.photoCard}>
            <TouchableOpacity style={s.photoPreviewWrap} onPress={pickProfilePhoto} activeOpacity={0.85}>
              {profilePhoto ? (
                <Image source={{ uri: profilePhoto }} style={s.photoPreview} resizeMode="cover" />
              ) : (
                <View style={s.photoEmpty}>
                  <View style={s.photoEmptyIcon}>
                    <User size={32} color={colors.primary} strokeWidth={1.5} />
                  </View>
                  <Text style={s.photoEmptyTitle}>Add your photo</Text>
                  <Text style={s.photoEmptyHint}>Used by Muse, Celebrity Try-On, and AI outfit analysis</Text>
                </View>
              )}
            </TouchableOpacity>
            {profilePhoto && (
              <View style={s.photoMeta}>
                <View style={s.photoMetaLeft}>
                  <View style={s.photoActiveDot} />
                  <Text style={s.photoActiveText}>Active across all AI features</Text>
                </View>
                <View style={s.photoActions}>
                  <TouchableOpacity style={s.photoBtn} onPress={pickProfilePhoto} activeOpacity={0.7}>
                    <Camera size={14} color={colors.primary} strokeWidth={2} />
                    <Text style={s.photoBtnTxt}>Change</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {!profilePhoto && (
              <View style={s.photoAddRow}>
                <TouchableOpacity style={s.photoAddBtn} onPress={() => pickFromCamera(false)} activeOpacity={0.8}>
                  <Camera size={15} color={colors.bg} strokeWidth={2} />
                  <Text style={s.photoAddBtnTxt}>Take Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.photoAddBtn, s.photoAddBtnOutline]} onPress={() => pickFromLibrary(false)} activeOpacity={0.8}>
                  <ImagePlus size={15} color={colors.primary} strokeWidth={2} />
                  <Text style={[s.photoAddBtnTxt, { color: colors.primary }]}>Upload</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* ── Hair Try-On ── */}
        {profilePhoto ? (
          <View style={s.section}>
            <View style={s.sectionRow}>
              <Text style={s.sectionLabel}>HAIR TRY-ON</Text>
              <View style={h.badge}>
                <Scissors size={10} color={colors.primary} strokeWidth={2.5} />
                <Text style={h.badgeTxt}>AI Powered</Text>
              </View>
            </View>

            <View style={h.card}>
              <Text style={h.cardHint}>Pick a style preset or describe your own — AI will apply it to your photo</Text>

              {/* Gender toggle */}
              <View style={h.genderRow}>
                <TouchableOpacity
                  style={[h.genderBtn, hairGender === "female" && h.genderBtnActive]}
                  onPress={() => setHairGender("female")}
                  activeOpacity={0.8}
                >
                  <Text style={[h.genderBtnTxt, hairGender === "female" && h.genderBtnTxtActive]}>Female</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[h.genderBtn, hairGender === "male" && h.genderBtnActive]}
                  onPress={() => setHairGender("male")}
                  activeOpacity={0.8}
                >
                  <Text style={[h.genderBtnTxt, hairGender === "male" && h.genderBtnTxtActive]}>Male</Text>
                </TouchableOpacity>
              </View>

              {/* Style chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={h.chipsRow}>
                {activeStyles.map(style => {
                  const active = hairStyleId === style.id;
                  return (
                    <TouchableOpacity
                      key={style.id}
                      style={[h.chip, active && h.chipActive]}
                      onPress={() => { setHairStyleId(active ? null : style.id); setHairCustom(""); setHairResult(null); }}
                      activeOpacity={0.75}
                    >
                      <Text style={[h.chipTxt, active && h.chipTxtActive]}>{style.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Custom input */}
              <View style={h.inputRow}>
                <Scissors size={14} color={colors.textMuted} strokeWidth={2} />
                <TextInput
                  style={h.input}
                  placeholder="Or describe a custom style…"
                  placeholderTextColor={colors.textMuted}
                  value={hairCustom}
                  onChangeText={v => { setHairCustom(v); setHairStyleId(null); setHairResult(null); }}
                />
              </View>

              {/* Generate button */}
              <TouchableOpacity
                style={[h.genBtn, (!hairStyleId && !hairCustom.trim()) && h.genBtnOff]}
                onPress={() => {
                  const found = activeStyles.find(st => st.id === hairStyleId);
                  const desc  = found ? found.desc : hairCustom.trim();
                  if (!desc || !profilePhoto) return;
                  setHairResult(null);
                  hairMutation.mutate({ styleDesc: desc, gender: hairGender, photoUri: profilePhoto });
                }}
                disabled={(!hairStyleId && !hairCustom.trim()) || hairMutation.isPending}
                activeOpacity={0.85}
              >
                {hairMutation.isPending ? (
                  <ActivityIndicator size="small" color={colors.bg} />
                ) : (
                  <>
                    <Wand2 size={15} color={colors.bg} strokeWidth={2.2} />
                    <Text style={h.genBtnTxt}>Try This Style</Text>
                  </>
                )}
              </TouchableOpacity>

              {hairMutation.isPending && (
                <Text style={h.loadingHint}>Styling your hair… this takes about 20 seconds</Text>
              )}

              {/* Before / After result */}
              {hairResult && (
                <View style={h.resultWrap}>
                  <View style={h.resultRow}>
                    <View style={h.resultPane}>
                      <Text style={h.resultLabel}>BEFORE</Text>
                      <Image source={{ uri: profilePhoto }} style={h.resultImg} resizeMode="cover" />
                    </View>
                    <View style={h.resultDivider} />
                    <View style={h.resultPane}>
                      <Text style={[h.resultLabel, { color: colors.primary }]}>AFTER</Text>
                      <TouchableOpacity
                        activeOpacity={0.92}
                        onPress={() => setHair3dOpen(true)}
                        style={h.resultAfterTap}
                      >
                        <Image source={{ uri: hairResult }} style={h.resultImg} resizeMode="cover" />
                        <View style={h.result3dHint} pointerEvents="none">
                          <Sparkles size={12} color={colors.primary} strokeWidth={2.2} />
                          <Text style={h.result3dHintTxt}>Tap · 3D look</Text>
                        </View>
                      </TouchableOpacity>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={h.retryBtn}
                    onPress={() => { setHairResult(null); setHairStyleId(null); setHairCustom(""); }}
                    activeOpacity={0.7}
                  >
                    <RotateCcw size={12} color={colors.textMuted} strokeWidth={2} />
                    <Text style={h.retryTxt}>Try another style</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        ) : (
          <View style={s.section}>
            <View style={s.sectionRow}>
              <Text style={s.sectionLabel}>HAIR TRY-ON</Text>
            </View>
            <View style={h.lockedCard}>
              <View style={h.lockedIcon}>
                <Scissors size={22} color={colors.primary} strokeWidth={1.5} />
              </View>
              <Text style={h.lockedTitle}>Add Your Photo First</Text>
              <Text style={h.lockedHint}>Upload a photo above to try on different hairstyles with AI</Text>
            </View>
          </View>
        )}

        {/* ── Style Progress ── */}
        <View style={s.section}>
          <View style={s.sectionRow}>
            <Text style={s.sectionLabel}>STYLE PROGRESS</Text>
            {trend !== null && (
              <View style={[s.trendBadge, trendUp ? s.trendBadgeUp : s.trendBadgeDown]}>
                <Text style={[s.trendTxt, { color: trendUp ? colors.success : colors.accent }]}>
                  {trendUp ? "↑" : "↓"} {Math.abs(trend).toFixed(1)} pts this month
                </Text>
              </View>
            )}
          </View>

          <View
            style={s.chartCard}
            onLayout={e => setChartWidth(e.nativeEvent.layout.width)}
          >
            {monthlyData.length >= 1 && chartWidth > 0 ? (
              <>
                <StyleProgressChart
                  data={monthlyData}
                  width={chartWidth - 32}
                />
                <View style={s.chartFooter}>
                  <TrendingUp size={12} color={colors.textMuted} strokeWidth={1.8} />
                  <Text style={s.chartFooterTxt}>
                    {isMonthly
                      ? `Monthly averages · ${analysisCount} outfit${analysisCount !== 1 ? "s" : ""} total`
                      : `Last ${monthlyData.length} session${monthlyData.length !== 1 ? "s" : ""} · avg ${(monthlyData.reduce((sum, m) => sum + m.avg, 0) / monthlyData.length).toFixed(1)}/10`}
                  </Text>
                </View>
              </>
            ) : (
              <View style={s.emptyChart}>
                <View style={s.emptyChartIcon}>
                  <TrendingUp size={26} color={colors.primary} strokeWidth={1.5} />
                </View>
                <Text style={s.emptyChartTitle}>Start building your history</Text>
                <Text style={s.emptyChartSub}>
                  Analyse outfits to see your month-over-month style score graph here.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Preferences */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>PREFERENCES</Text>
          <View style={s.menuCard}>
            {PREFS.map(({ Icon, label, hint, onPress }, i) => (
              <TouchableOpacity key={label} style={[s.menuRow, i > 0 && s.menuBorder]} activeOpacity={0.7} onPress={onPress ?? undefined}>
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

      <HairResult3DViewerModal
        visible={hair3dOpen && !!hairResult}
        imageUri={hairResult ?? ""}
        onClose={() => setHair3dOpen(false)}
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
            <Text style={s.pickerTitle}>Update Your Photo</Text>
            <Text style={s.pickerSub}>This photo powers all your AI features</Text>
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
            {profilePhoto ? (
              <>
                <View style={s.pickerDivider} />
                <TouchableOpacity style={s.pickerOpt} onPress={removePhoto} activeOpacity={0.7}>
                  <View style={[s.pickerOptIcon, s.pickerOptIconRed]}><X size={18} color={colors.accent} strokeWidth={1.8} /></View>
                  <View style={s.pickerOptText}>
                    <Text style={[s.pickerOptLabel, { color: colors.accent }]}>Remove Photo</Text>
                    <Text style={s.pickerOptHint}>Go back to initials</Text>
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

  statsCard:   { flexDirection: "row", marginHorizontal: 20, marginTop: 8, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 20 },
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

  // ── Trend badge
  trendBadge:     { flexDirection: "row", alignItems: "center", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1 },
  trendBadgeUp:   { backgroundColor: colors.success + "12", borderColor: colors.success + "35" },
  trendBadgeDown: { backgroundColor: colors.accent   + "12", borderColor: colors.accent   + "35" },
  trendTxt:       { fontSize: 11, fontWeight: "700" as const },

  // ── Chart card
  chartCard:      { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  chartFooter:    { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4, paddingHorizontal: 4 },
  chartFooterTxt: { fontSize: 11, color: colors.textMuted },

  // ── Empty chart state
  emptyChart:      { alignItems: "center", paddingVertical: 28, gap: 10 },
  emptyChartIcon:  { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primary + "12", borderWidth: 1, borderColor: colors.primary + "25", alignItems: "center", justifyContent: "center" },
  emptyChartTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  emptyChartSub:   { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20, paddingHorizontal: 12 },

  // ── Menu sections
  menuCard:     { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  menuRow:      { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  menuBorder:   { borderTopWidth: 1, borderTopColor: colors.separator },
  menuIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary + "14", alignItems: "center", justifyContent: "center" },
  menuText:     { flex: 1 },
  menuLabel:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  menuHint:     { fontSize: 12, color: colors.textMuted, marginTop: 1 },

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

  // ── My Photo card
  photoCard:         { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  photoPreviewWrap:  { width: "100%", height: 230, backgroundColor: "#0a0a0a" },
  photoPreview:      { width: "100%", height: 230 },
  photoEmpty:        { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 28 },
  photoEmptyIcon:    { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary + "14", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center" },
  photoEmptyTitle:   { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  photoEmptyHint:    { fontSize: 12, color: colors.textMuted, textAlign: "center", paddingHorizontal: 32, lineHeight: 18 },
  photoMeta:         { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.separator },
  photoMetaLeft:     { flexDirection: "row", alignItems: "center", gap: 7 },
  photoActiveDot:    { width: 7, height: 7, borderRadius: 4, backgroundColor: "#4CAF50" },
  photoActiveText:   { fontSize: 12, color: colors.textSecondary, fontWeight: "600" as const },
  photoActions:      { flexDirection: "row", gap: 8 },
  photoBtn:          { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.primary + "14", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.primary + "30" },
  photoBtnTxt:       { fontSize: 12, fontWeight: "700" as const, color: colors.primary },
  photoAddRow:       { flexDirection: "row", gap: 10, padding: 14 },
  photoAddBtn:       { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 12 },
  photoAddBtnOutline:{ backgroundColor: "transparent", borderWidth: 1, borderColor: colors.primary + "50" },
  photoAddBtnTxt:    { fontSize: 13, fontWeight: "700" as const, color: colors.bg },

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

// ── Hair try-on styles ────────────────────────────────────────────────────────
const h = StyleSheet.create({
  badge:       { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.primary + "15", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: colors.primary + "30" },
  badgeTxt:    { fontSize: 10, fontWeight: "700" as const, color: colors.primary, letterSpacing: 0.5 },

  card:        { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 16, gap: 14 },
  cardHint:    { fontSize: 12, color: colors.textMuted, lineHeight: 18 },

  genderRow:       { flexDirection: "row", gap: 8 },
  genderBtn:       { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.cardBorder },
  genderBtnActive: { backgroundColor: colors.primary + "22", borderColor: colors.primary },
  genderBtnTxt:    { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  genderBtnTxtActive: { color: colors.primary, fontWeight: "700" as const },

  chipsRow:    { flexDirection: "row", gap: 8, paddingVertical: 2 },
  chip:        { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.cardBorder },
  chipActive:  { backgroundColor: colors.primary + "20", borderColor: colors.primary },
  chipTxt:     { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  chipTxtActive:{ color: colors.primary, fontWeight: "700" as const },

  inputRow:    { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 12, paddingVertical: 10 },
  input:       { flex: 1, fontSize: 14, color: colors.textPrimary },

  genBtn:      { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 14 },
  genBtnOff:   { opacity: 0.4 },
  genBtnTxt:   { fontSize: 15, fontWeight: "800" as const, color: colors.bg, letterSpacing: 0.2 },

  loadingHint: { fontSize: 12, color: colors.textMuted, textAlign: "center" },

  resultWrap:  { gap: 12 },
  resultRow:   { flexDirection: "row", borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder },
  resultPane:  { flex: 1 },
  resultDivider:{ width: 1, backgroundColor: colors.cardBorder },
  resultLabel: { fontSize: 10, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.5, textAlign: "center", paddingVertical: 7, backgroundColor: colors.bg + "CC" },
  resultImg:   { width: "100%", aspectRatio: 3 / 4 },
  resultAfterTap: { position: "relative" as const },
  result3dHint: {
    position: "absolute" as const,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 6,
    paddingVertical: 8,
    backgroundColor: "rgba(0,0,0,0.72)",
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  result3dHintTxt: { fontSize: 11, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: 0.2 },

  retryBtn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  retryTxt:    { fontSize: 13, color: colors.textMuted, fontWeight: "600" as const },

  lockedCard:  { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", paddingVertical: 28, paddingHorizontal: 20, gap: 10 },
  lockedIcon:  { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primary + "12", borderWidth: 1, borderColor: colors.primary + "25", alignItems: "center", justifyContent: "center" },
  lockedTitle: { fontSize: 15, fontWeight: "700" as const, color: colors.textPrimary },
  lockedHint:  { fontSize: 13, color: colors.textMuted, textAlign: "center", lineHeight: 20 },
});

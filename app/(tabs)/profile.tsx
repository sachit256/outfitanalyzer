import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Platform, Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  LogOut, Edit3, Sparkles, Shirt, Crown, Camera,
  ChevronRight, Bell, Shield, HelpCircle, Star, Check, PlayCircle,
} from "lucide-react-native";
import colors from "@/constants/colors";

const AUTH_USER_KEY  = "auth_user";
const WARDROBE_KEY   = "wardrobe_items";
const MY_PHOTO_KEY   = "my_profile_photo";
const ND = Platform.OS !== "web";

type AuthUser = { name: string; email: string; joinedAt: string };

export default function ProfileScreen() {
  const [user,          setUser]         = useState<AuthUser | null>(null);
  const [wardrobeCount, setWardrobeCount]= useState(0);
  const [profilePhoto,  setProfilePhoto] = useState<string | null>(null);
  const [editing,       setEditing]      = useState(false);
  const [editName,      setEditName]     = useState("");
  const [saved,         setSaved]        = useState(false);

  useFocusEffect(useCallback(() => {
    (async () => {
      const [userData, wardrobeData, photo] = await Promise.all([
        AsyncStorage.getItem(AUTH_USER_KEY),
        AsyncStorage.getItem(WARDROBE_KEY),
        AsyncStorage.getItem(MY_PHOTO_KEY),
      ]);
      if (userData) {
        const u: AuthUser = JSON.parse(userData);
        setUser(u);
        setEditName(u.name);
      }
      if (wardrobeData) {
        try { setWardrobeCount(JSON.parse(wardrobeData).length); } catch {}
      }
      if (photo) setProfilePhoto(photo);
    })();
  }, []));

  const saveEditName = async () => {
    if (!user || !editName.trim()) return;
    const updated = { ...user, name: editName.trim() };
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(updated));
    setUser(updated);
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const pickProfilePhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") { alert("Permission required"); return; }
    const picked = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (!picked.canceled) {
      const uri = picked.assets[0].uri;
      setProfilePhoto(uri);
      await AsyncStorage.setItem(MY_PHOTO_KEY, uri);
    }
  };

  const logout = async () => {
    await AsyncStorage.removeItem(AUTH_USER_KEY);
    router.replace("/auth");
  };

  const initials = user?.name
    ? user.name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2)
    : "?";

  const joinedDate = user?.joinedAt
    ? new Date(user.joinedAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "";

  const PREFS = [
    { Icon: Bell,       label: "Notifications",     hint: "Manage your alerts" },
    { Icon: Star,       label: "Style Preferences", hint: "Customise your taste" },
    { Icon: Shield,     label: "Privacy",           hint: "Data & permissions" },
  ];

  const SUPPORT = [
    { Icon: HelpCircle,   label: "Help & FAQ",        hint: "Get answers quickly",          onPress: undefined },
    { Icon: Star,         label: "Rate the App",       hint: "Share your feedback",           onPress: undefined },
    { Icon: PlayCircle,   label: "Show Walkthrough",   hint: "Replay the onboarding tour",    onPress: () => router.push("/onboarding" as any) },
  ];

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <Text style={s.headerTitle}>Profile</Text>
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

        {/* Avatar + name */}
        <View style={s.avatarSection}>
          <TouchableOpacity style={s.avatarWrap} onPress={pickProfilePhoto} activeOpacity={0.85}>
            {profilePhoto ? (
              <Image source={{ uri: profilePhoto }} style={s.avatarImg} resizeMode="cover" />
            ) : (
              <View style={s.avatarCircle}>
                <Text style={s.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={s.camBadge}>
              <Camera size={11} color={colors.bg} strokeWidth={2.5} />
            </View>
          </TouchableOpacity>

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
            <Text style={s.statNum}>—</Text>
            <Text style={s.statLabel}>Analyses</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statItem}>
            <Shirt size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={s.statNum}>{wardrobeCount}</Text>
            <Text style={s.statLabel}>Wardrobe</Text>
          </View>
          <View style={s.statDivider} />
          <View style={s.statItem}>
            <Crown size={18} color={colors.primary} strokeWidth={1.8} />
            <Text style={s.statNum}>—</Text>
            <Text style={s.statLabel}>Celeb Looks</Text>
          </View>
        </View>

        {/* Preferences */}
        <View style={s.section}>
          <Text style={s.sectionLabel}>PREFERENCES</Text>
          <View style={s.menuCard}>
            {PREFS.map(({ Icon, label, hint }, i) => (
              <TouchableOpacity key={label} style={[s.menuRow, i > 0 && s.menuBorder]} activeOpacity={0.7}>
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

        {/* Sign out */}
        <TouchableOpacity style={s.signOutBtn} onPress={logout} activeOpacity={0.85}>
          <LogOut size={16} color={colors.accent} strokeWidth={2} />
          <Text style={s.signOutTxt}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={s.versionTxt}>StyleSense AI · v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { paddingBottom: 40 },

  header:       { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  headerTitle:  { fontSize: 28, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5, flex: 1 },
  savedBadge:   { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.success + "18", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.success + "40", marginRight: 10 },
  savedTxt:     { fontSize: 12, fontWeight: "700" as const, color: colors.success },
  logoutIconBtn:{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.accent + "15", borderWidth: 1, borderColor: colors.accent + "30", alignItems: "center", justifyContent: "center" },

  avatarSection: { alignItems: "center", paddingVertical: 20, gap: 6 },
  avatarWrap:   { position: "relative", marginBottom: 6 },
  avatarImg:    { width: 90, height: 90, borderRadius: 45, borderWidth: 2.5, borderColor: colors.primary + "80" },
  avatarCircle: { width: 90, height: 90, borderRadius: 45, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", borderWidth: 2.5, borderColor: colors.primary + "44" },
  avatarInitials:{ fontSize: 32, fontWeight: "800" as const, color: colors.bg },
  camBadge:     { position: "absolute", bottom: 2, right: 2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.bg },

  nameRow:   { flexDirection: "row", alignItems: "center", gap: 8 },
  nameText:  { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary },
  editRow:   { flexDirection: "row", alignItems: "center", gap: 10 },
  editInput: { fontSize: 20, fontWeight: "800" as const, color: colors.textPrimary, borderBottomWidth: 2, borderBottomColor: colors.primary, paddingVertical: 2, minWidth: 120 },
  saveBadge: { backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  saveBadgeTxt:{ fontSize: 13, fontWeight: "800" as const, color: colors.bg },
  emailText: { fontSize: 14, color: colors.textSecondary },
  joinedText:{ fontSize: 12, color: colors.textMuted },

  statsCard:   { flexDirection: "row", marginHorizontal: 20, marginTop: 8, backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, padding: 20 },
  statItem:    { flex: 1, alignItems: "center", gap: 6 },
  statNum:     { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary },
  statLabel:   { fontSize: 11, color: colors.textMuted, fontWeight: "600" as const, textAlign: "center" },
  statDivider: { width: 1, backgroundColor: colors.separator, marginVertical: 4 },

  section:      { marginTop: 22, paddingHorizontal: 20 },
  sectionLabel: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 2, marginBottom: 10 },
  menuCard:     { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  menuRow:      { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  menuBorder:   { borderTopWidth: 1, borderTopColor: colors.separator },
  menuIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.primary + "14", alignItems: "center", justifyContent: "center" },
  menuText:     { flex: 1 },
  menuLabel:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  menuHint:     { fontSize: 12, color: colors.textMuted, marginTop: 1 },

  signOutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginHorizontal: 20, marginTop: 24, backgroundColor: colors.accent + "0F", borderRadius: 14, paddingVertical: 16, borderWidth: 1, borderColor: colors.accent + "30" },
  signOutTxt: { fontSize: 15, fontWeight: "700" as const, color: colors.accent },

  versionTxt: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 20 },
});

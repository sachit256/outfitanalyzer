import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Sparkles, Mail, Lock, User, Eye, EyeOff, ArrowRight } from "lucide-react-native";
import colors from "@/constants/colors";

export const AUTH_USER_KEY = "auth_user";

export default function AuthScreen() {
  const [mode, setMode]               = useState<"login" | "signup">("login");
  const [name, setName]               = useState("");
  const [email, setEmail]             = useState("");
  const [password, setPassword]       = useState("");
  const [showPass, setShowPass]       = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState("");

  const switchMode = (m: "login" | "signup") => { setMode(m); setError(""); };

  const validate = () => {
    if (mode === "signup" && !name.trim())     return "Please enter your name.";
    if (!email.includes("@"))                  return "Please enter a valid email.";
    if (password.length < 6)                   return "Password must be at least 6 characters.";
    return "";
  };

  const handleSubmit = async () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const user = { name: name.trim(), email: email.trim().toLowerCase(), joinedAt: new Date().toISOString() };
        await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
        router.replace("/(tabs)");
      } else {
        const stored = await AsyncStorage.getItem(AUTH_USER_KEY);
        if (!stored) { setError("No account found. Please create one first."); setLoading(false); return; }
        const user = JSON.parse(stored);
        if (user.email !== email.trim().toLowerCase()) {
          setError("Email not recognised. Check it or sign up.");
          setLoading(false);
          return;
        }
        router.replace("/(tabs)");
      }
    } catch {
      setError("Something went wrong — please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          {/* Brand */}
          <View style={s.brand}>
            <View style={s.logoWrap}>
              <View style={s.logoGlow} />
              <Sparkles size={30} color={colors.bg} strokeWidth={1.8} />
            </View>
            <Text style={s.brandName}>StyleSense AI</Text>
            <Text style={s.brandTag}>Your AI-powered personal stylist</Text>
          </View>

          {/* Mode toggle */}
          <View style={s.toggle}>
            {(["login", "signup"] as const).map((m) => (
              <TouchableOpacity key={m} style={[s.toggleBtn, mode === m && s.toggleBtnOn]} onPress={() => switchMode(m)}>
                <Text style={[s.toggleTxt, mode === m && s.toggleTxtOn]}>
                  {m === "login" ? "Sign In" : "Create Account"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Form card */}
          <View style={s.card}>
            <Text style={s.cardTitle}>{mode === "login" ? "Welcome back" : "Join StyleSense"}</Text>
            <Text style={s.cardSub}>{mode === "login" ? "Sign in to your style profile" : "Start your style journey today"}</Text>

            {mode === "signup" && (
              <View style={s.field}>
                <View style={s.fieldIcon}><User size={16} color={colors.textMuted} strokeWidth={1.8} /></View>
                <TextInput style={s.input} placeholder="Full name" placeholderTextColor={colors.textMuted}
                  value={name} onChangeText={setName} autoCapitalize="words" />
              </View>
            )}

            <View style={s.field}>
              <View style={s.fieldIcon}><Mail size={16} color={colors.textMuted} strokeWidth={1.8} /></View>
              <TextInput style={s.input} placeholder="Email address" placeholderTextColor={colors.textMuted}
                value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
            </View>

            <View style={s.field}>
              <View style={s.fieldIcon}><Lock size={16} color={colors.textMuted} strokeWidth={1.8} /></View>
              <TextInput style={[s.input, { flex: 1 }]} placeholder="Password (min 6 chars)" placeholderTextColor={colors.textMuted}
                value={password} onChangeText={setPassword} secureTextEntry={!showPass} />
              <TouchableOpacity onPress={() => setShowPass(!showPass)} style={s.eyeBtn}>
                {showPass
                  ? <EyeOff size={16} color={colors.textMuted} strokeWidth={1.8} />
                  : <Eye    size={16} color={colors.textMuted} strokeWidth={1.8} />}
              </TouchableOpacity>
            </View>

            {!!error && (
              <View style={s.errBox}>
                <Text style={s.errTxt}>{error}</Text>
              </View>
            )}

            <TouchableOpacity style={[s.submitBtn, loading && { opacity: 0.7 }]} onPress={handleSubmit} disabled={loading} activeOpacity={0.85}>
              {loading
                ? <ActivityIndicator color={colors.bg} />
                : <>
                    <Text style={s.submitTxt}>{mode === "login" ? "Sign In" : "Create Account"}</Text>
                    <ArrowRight size={18} color={colors.bg} strokeWidth={2.5} />
                  </>}
            </TouchableOpacity>

            <TouchableOpacity style={s.switchLink} onPress={() => switchMode(mode === "login" ? "signup" : "login")}>
              <Text style={s.switchTxt}>
                {mode === "login" ? "Don't have an account? " : "Already have an account? "}
                <Text style={s.switchHL}>{mode === "login" ? "Sign up free" : "Sign in"}</Text>
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={s.footer}>✦ Your data stays on your device · No tracking</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { flexGrow: 1, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 },

  brand:     { alignItems: "center", gap: 10, marginTop: 24, marginBottom: 32 },
  logoWrap:  { width: 76, height: 76, borderRadius: 24, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  logoGlow:  { position: "absolute", width: 76, height: 76, borderRadius: 38, backgroundColor: colors.primary, opacity: 0.25, transform: [{ scale: 1.55 }] },
  brandName: { fontSize: 30, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5 },
  brandTag:  { fontSize: 14, color: colors.textSecondary, textAlign: "center" },

  toggle:       { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 14, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: colors.cardBorder },
  toggleBtn:    { flex: 1, paddingVertical: 12, borderRadius: 11, alignItems: "center" },
  toggleBtnOn:  { backgroundColor: colors.primary },
  toggleTxt:    { fontSize: 14, fontWeight: "600" as const, color: colors.textMuted },
  toggleTxtOn:  { color: colors.bg, fontWeight: "800" as const },

  card:      { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder, padding: 22, gap: 14 },
  cardTitle: { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.3 },
  cardSub:   { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },

  field:     { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 14, height: 54 },
  fieldIcon: { marginRight: 10 },
  input:     { flex: 1, fontSize: 15, color: colors.textPrimary, height: 54 },
  eyeBtn:    { padding: 6 },

  errBox:    { backgroundColor: colors.accent + "18", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: colors.accent + "40" },
  errTxt:    { fontSize: 13, color: colors.accent, textAlign: "center" },

  submitBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 17, marginTop: 4 },
  submitTxt: { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  switchLink: { alignItems: "center", paddingVertical: 4 },
  switchTxt:  { fontSize: 13, color: colors.textSecondary },
  switchHL:   { color: colors.primary, fontWeight: "700" as const },

  footer: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 28 },
});

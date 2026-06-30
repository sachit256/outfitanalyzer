import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Shirt, Mail, Lock, User, Eye, EyeOff } from "lucide-react-native";
import colors from "@/constants/colors";
import { supabase } from "@/supabase";
import { clearUserSessionData, AUTH_USER_KEY } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";

export { AUTH_USER_KEY };

export default function AuthScreen() {
  const [mode, setMode]         = useState<"login" | "signup">("login");
  const [name, setName]         = useState("");
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");

  const switchMode = (m: "login" | "signup") => { setMode(m); setError(""); };

  const validate = () => {
    if (mode === "signup" && !name.trim())  return "Please enter your name.";
    if (!email.includes("@"))              return "Please enter a valid email.";
    if (password.length < 6)               return "Password must be at least 6 characters.";
    return "";
  };

  const handleSubmit = async () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error: sbErr } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (sbErr) { setError(sbErr.message); return; }
        if (data.user) {
          await clearUserSessionData();
          queryClient.clear();
          const user = {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            joinedAt: new Date().toISOString(),
            id: data.user.id,
          };
          await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
          router.replace("/(tabs)");
        } else {
          setError("Check your email to confirm your account, then sign in.");
        }
      } else {
        const { data, error: sbErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (sbErr) { setError(sbErr.message); return; }
        if (data.user) {
          await clearUserSessionData();
          queryClient.clear();
          const displayName = data.user.user_metadata?.full_name ?? data.user.email ?? "User";
          const user = {
            name: displayName,
            email: data.user.email ?? email.trim().toLowerCase(),
            joinedAt: data.user.created_at ?? new Date().toISOString(),
            id: data.user.id,
          };
          await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
          router.replace("/(tabs)");
        }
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
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Brand */}
          <View style={s.brand}>
            <View style={s.logoWrap}>
              <View style={s.logoGlow} />
              <Shirt size={28} color={colors.bg} strokeWidth={1.8} />
            </View>
            <Text style={s.brandName}>StyleSense AI</Text>
            <Text style={s.brandTag}>Your AI-powered personal stylist</Text>
          </View>

          {/* Mode toggle */}
          <View style={s.toggle}>
            {(["login", "signup"] as const).map((m) => (
              <TouchableOpacity
                key={m}
                style={[s.toggleBtn, mode === m && s.toggleBtnOn]}
                onPress={() => switchMode(m)}
                activeOpacity={0.8}
              >
                <Text style={[s.toggleTxt, mode === m && s.toggleTxtOn]}>
                  {m === "login" ? "Sign In" : "Create Account"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Form */}
          <View style={s.form}>
            {mode === "signup" && (
              <View style={s.field}>
                <View style={s.fieldIcon}>
                  <User size={16} color={colors.textMuted} strokeWidth={1.8} />
                </View>
                <TextInput
                  style={s.input}
                  placeholder="Full name"
                  placeholderTextColor={colors.textMuted}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={s.field}>
              <View style={s.fieldIcon}>
                <Mail size={16} color={colors.textMuted} strokeWidth={1.8} />
              </View>
              <TextInput
                style={s.input}
                placeholder="Email address"
                placeholderTextColor={colors.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={s.field}>
              <View style={s.fieldIcon}>
                <Lock size={16} color={colors.textMuted} strokeWidth={1.8} />
              </View>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="Password (min 6 chars)"
                placeholderTextColor={colors.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPass}
              />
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

            <TouchableOpacity
              style={[s.submitBtn, loading && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading
                ? <ActivityIndicator color={colors.bg} />
                : <Text style={s.submitTxt}>{mode === "login" ? "Sign In" : "Create Account"}</Text>}
            </TouchableOpacity>
          </View>

          {/* Switch mode */}
          <TouchableOpacity style={s.switchRow} onPress={() => switchMode(mode === "login" ? "signup" : "login")}>
            <Text style={s.switchTxt}>
              {mode === "login" ? "New here? " : "Already have an account? "}
              <Text style={s.switchHL}>{mode === "login" ? "Create an account" : "Sign in"}</Text>
            </Text>
          </TouchableOpacity>

          <Text style={s.footer}>Secured by Supabase · End-to-end encrypted</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { flexGrow: 1, paddingHorizontal: 28, paddingTop: 24, paddingBottom: 40, justifyContent: "center" },

  brand:     { alignItems: "center", gap: 12, marginBottom: 44 },
  logoWrap:  { width: 72, height: 72, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center"},
  logoGlow:  { position: "absolute", width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, opacity: 0.22, transform: [{ scale: 1.6 }]},
  brandName: { fontSize: 28, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5, marginTop: 20 },
  brandTag:  { fontSize: 14, color: colors.textSecondary, marginTop: -5 },

  toggle:      { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 14, padding: 4, marginBottom: 28, borderWidth: 1, borderColor: colors.cardBorder },
  toggleBtn:   { flex: 1, paddingVertical: 13, borderRadius: 11, alignItems: "center" },
  toggleBtnOn: { backgroundColor: colors.primary },
  toggleTxt:   { fontSize: 14, fontWeight: "600" as const, color: colors.textMuted },
  toggleTxtOn: { color: colors.bg, fontWeight: "800" as const },

  form:      { gap: 14, marginBottom: 28 },
  field:     { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 16, height: 56 },
  fieldIcon: { marginRight: 12 },
  input:     { flex: 1, fontSize: 15, color: colors.textPrimary },
  eyeBtn:    { padding: 8 },

  errBox:    { backgroundColor: colors.accent + "18", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: colors.accent + "40" },
  errTxt:    { fontSize: 13, color: colors.accent, textAlign: "center" },

  submitBtn: { height: 56, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 14 },
  submitTxt: { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  switchRow: { alignItems: "center", paddingVertical: 4, marginBottom: 32 },
  switchTxt: { fontSize: 14, color: colors.textSecondary },
  switchHL:  { color: colors.primary, fontWeight: "700" as const },

  footer:    { fontSize: 12, color: colors.textMuted, textAlign: "center" },
});

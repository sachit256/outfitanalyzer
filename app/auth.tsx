import React, { useRef, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Shirt, Mail, Lock, User, Eye, EyeOff, ChevronLeft } from "lucide-react-native";
import colors from "@/constants/colors";
import { supabase } from "@/supabase";
import { clearUserSessionData, AUTH_USER_KEY } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import { FadeSlideIn, HeroSwap, PressScale, ButtonShimmer, selectionHaptic } from "@/components/StudioMotion";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";

export { AUTH_USER_KEY };

type Mode = "login" | "signup";
const SIGNUP_STEPS = ["name", "email", "password"] as const;
type SignupStep = typeof SIGNUP_STEPS[number];

const STEP_COPY: Record<SignupStep, { title: string; subtitle: string }> = {
  name: {
    title: "What should we call you?",
    subtitle: "This is how we'll greet you across the app.",
  },
  email: {
    title: "What's your email?",
    subtitle: "We'll use this to sign you back in — no spam, ever.",
  },
  password: {
    title: "Create a password",
    subtitle: "At least 6 characters. Make it memorable.",
  },
};

export default function AuthScreen() {
  const [mode, setMode]           = useState<Mode>("login");
  const [modeDir, setModeDir]     = useState<1 | -1>(1);
  const [stepIdx, setStepIdx]     = useState(0);
  const [stepDir, setStepDir]     = useState<1 | -1>(1);
  const [name, setName]           = useState("");
  const [email, setEmail]         = useState("");
  const [password, setPassword]   = useState("");
  const [showPass, setShowPass]   = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState("");

  const passwordRef = useRef<TextInput>(null);

  React.useEffect(() => {
    interstitialAdService.setBlocked("login", true);
    return () => interstitialAdService.setBlocked("login", false);
  }, []);

  const step = SIGNUP_STEPS[stepIdx];

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    selectionHaptic();
    setModeDir(m === "signup" ? 1 : -1);
    setMode(m);
    setStepIdx(0);
    setStepDir(1);
    setError("");
  };

  const goToStep = (next: number, dir: 1 | -1) => {
    selectionHaptic();
    setStepDir(dir);
    setStepIdx(next);
    setError("");
  };

  const validate = () => {
    if (mode === "signup" && !name.trim())  return "Please enter your name.";
    if (!email.includes("@"))              return "Please enter a valid email.";
    if (password.length < 6)               return "Password must be at least 6 characters.";
    return "";
  };

  const handleContinue = () => {
    if (mode === "login") {
      handleSubmit();
      return;
    }
    if (step === "name") {
      if (!name.trim()) { setError("Please enter your name."); return; }
      goToStep(1, 1);
      return;
    }
    if (step === "email") {
      if (!email.includes("@")) { setError("Please enter a valid email."); return; }
      goToStep(2, 1);
      return;
    }
    handleSubmit();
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

  const submitLabel =
    mode === "login" ? "Sign In" : step === "name" ? "Continue" : step === "email" ? "Continue" : "Create Account";

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Persistent brand header — never remounts across steps/modes ── */}
          <FadeSlideIn style={s.brand}>
            <View style={s.logoWrap}>
              <View style={s.logoGlow} />
              <Shirt size={26} color={colors.bg} strokeWidth={1.8} />
            </View>
            <Text style={s.brandName}>StyleSense AI</Text>
            <Text style={s.brandTag}>Your AI-powered personal stylist</Text>
          </FadeSlideIn>

          {/* ── Persistent mode toggle ── */}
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

          {/* ── Signup progress bar + back button (login has neither) ── */}
          {mode === "signup" ? (
            <View style={s.progressRow}>
              {stepIdx > 0 ? (
                <TouchableOpacity
                  style={s.backBtn}
                  onPress={() => goToStep(stepIdx - 1, -1)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <ChevronLeft size={16} color={colors.textSecondary} strokeWidth={2.2} />
                </TouchableOpacity>
              ) : (
                <View style={s.backBtnGhost} />
              )}
              <View style={s.progressTrack}>
                {SIGNUP_STEPS.map((sKey, i) => (
                  <View
                    key={sKey}
                    style={[s.progressSeg, i <= stepIdx && s.progressSegOn]}
                  />
                ))}
              </View>
              <Text style={s.progressLabel}>{stepIdx + 1}/{SIGNUP_STEPS.length}</Text>
            </View>
          ) : null}

          {/* ── Sliding question card ── */}
          <HeroSwap
            swapKey={mode === "login" ? "login" : `signup-${step}`}
            direction={mode === "signup" ? stepDir : modeDir}
            style={s.form}
          >
            {mode === "login" ? (
              <>
                <Text style={s.stepTitle}>Welcome back</Text>
                <Text style={s.stepSubtitle}>Sign in to continue your style journey.</Text>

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
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>

                <View style={s.field}>
                  <View style={s.fieldIcon}>
                    <Lock size={16} color={colors.textMuted} strokeWidth={1.8} />
                  </View>
                  <TextInput
                    ref={passwordRef}
                    style={[s.input, { flex: 1 }]}
                    placeholder="Password"
                    placeholderTextColor={colors.textMuted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPass}
                    returnKeyType="go"
                    onSubmitEditing={handleSubmit}
                  />
                  <TouchableOpacity onPress={() => setShowPass(!showPass)} style={s.eyeBtn}>
                    {showPass
                      ? <EyeOff size={16} color={colors.textMuted} strokeWidth={1.8} />
                      : <Eye    size={16} color={colors.textMuted} strokeWidth={1.8} />}
                  </TouchableOpacity>
                </View>
              </>
            ) : step === "name" ? (
              <>
                <Text style={s.stepTitle}>{STEP_COPY.name.title}</Text>
                <Text style={s.stepSubtitle}>{STEP_COPY.name.subtitle}</Text>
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
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={handleContinue}
                  />
                </View>
              </>
            ) : step === "email" ? (
              <>
                <Text style={s.stepTitle}>{STEP_COPY.email.title}</Text>
                <Text style={s.stepSubtitle}>{STEP_COPY.email.subtitle}</Text>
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
                    autoFocus
                    returnKeyType="next"
                    onSubmitEditing={handleContinue}
                  />
                </View>
              </>
            ) : (
              <>
                <Text style={s.stepTitle}>{STEP_COPY.password.title}</Text>
                <Text style={s.stepSubtitle}>{STEP_COPY.password.subtitle}</Text>
                <View style={s.field}>
                  <View style={s.fieldIcon}>
                    <Lock size={16} color={colors.textMuted} strokeWidth={1.8} />
                  </View>
                  <TextInput
                    ref={passwordRef}
                    style={[s.input, { flex: 1 }]}
                    placeholder="Password (min 6 chars)"
                    placeholderTextColor={colors.textMuted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPass}
                    autoFocus
                    returnKeyType="go"
                    onSubmitEditing={handleContinue}
                  />
                  <TouchableOpacity onPress={() => setShowPass(!showPass)} style={s.eyeBtn}>
                    {showPass
                      ? <EyeOff size={16} color={colors.textMuted} strokeWidth={1.8} />
                      : <Eye    size={16} color={colors.textMuted} strokeWidth={1.8} />}
                  </TouchableOpacity>
                </View>
              </>
            )}

            {!!error && (
              <View style={s.errBox}>
                <Text style={s.errTxt}>{error}</Text>
              </View>
            )}

            <PressScale
              onPress={handleContinue}
              disabled={loading}
              containerStyle={{ marginTop: 4 }}
              style={[s.submitBtn, loading && { opacity: 0.7 }]}
            >
              <>
                <ButtonShimmer />
                {loading
                  ? <ActivityIndicator color={colors.bg} />
                  : <Text style={s.submitTxt}>{submitLabel}</Text>}
              </>
            </PressScale>
          </HeroSwap>

          {/* ── Switch mode ── */}
          {mode === "login" || step === "name" ? (
            <TouchableOpacity style={s.switchRow} onPress={() => switchMode(mode === "login" ? "signup" : "login")}>
              <Text style={s.switchTxt}>
                {mode === "login" ? "New here? " : "Already have an account? "}
                <Text style={s.switchHL}>{mode === "login" ? "Create an account" : "Sign in"}</Text>
              </Text>
            </TouchableOpacity>
          ) : null}

          <Text style={s.footer}>Secured by Supabase · End-to-end encrypted</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll:    { flexGrow: 1, paddingHorizontal: 28, paddingTop: 24, paddingBottom: 40, justifyContent: "center" },

  brand:     { alignItems: "center", gap: 10, marginBottom: 28 },
  logoWrap:  { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center"},
  logoGlow:  { position: "absolute", width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, opacity: 0.22, transform: [{ scale: 1.6 }]},
  brandName: { fontSize: 24, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5, marginTop: 20 },
  brandTag:  { fontSize: 13, color: colors.textSecondary, marginTop: -4 },

  toggle:      { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 14, padding: 4, marginBottom: 18, borderWidth: 1, borderColor: colors.cardBorder },
  toggleBtn:   { flex: 1, paddingVertical: 13, borderRadius: 11, alignItems: "center" },
  toggleBtnOn: { backgroundColor: colors.primary },
  toggleTxt:   { fontSize: 14, fontWeight: "600" as const, color: colors.textMuted },
  toggleTxtOn: { color: colors.bg, fontWeight: "800" as const },

  progressRow:    { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 22 },
  backBtn:        { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  backBtnGhost:   { width: 30, height: 30 },
  progressTrack:  { flex: 1, flexDirection: "row", gap: 6 },
  progressSeg:    { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.cardBorder },
  progressSegOn:  { backgroundColor: colors.primary, borderColor: colors.primary },
  progressLabel:  { fontSize: 11, fontWeight: "700" as const, color: colors.textMuted, width: 28, textAlign: "right" },

  form:      { gap: 14, marginBottom: 22 },
  stepTitle:    { fontSize: 21, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.4, marginBottom: 2 },
  stepSubtitle: { fontSize: 13, color: colors.textSecondary, marginBottom: 6, lineHeight: 18 },
  field:     { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 16, height: 56 },
  fieldIcon: { marginRight: 12 },
  input:     { flex: 1, fontSize: 15, color: colors.textPrimary },
  eyeBtn:    { padding: 8 },

  errBox:    { backgroundColor: colors.accent + "18", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: colors.accent + "40" },
  errTxt:    { fontSize: 13, color: colors.accent, textAlign: "center" },

  submitBtn: { height: 56, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 14, overflow: "hidden" },
  submitTxt: { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  switchRow: { alignItems: "center", paddingVertical: 4, marginBottom: 24 },
  switchTxt: { fontSize: 14, color: colors.textSecondary },
  switchHL:  { color: colors.primary, fontWeight: "700" as const },

  footer:    { fontSize: 12, color: colors.textMuted, textAlign: "center" },
});

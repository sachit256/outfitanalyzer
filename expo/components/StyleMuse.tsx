import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, KeyboardAvoidingView,
  Platform, TextInput, ScrollView, Animated, ActivityIndicator,
  SafeAreaView, Dimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateText } from "@rork-ai/toolkit-sdk";
import { Wand2, X, Send, Sparkles } from "lucide-react-native";
import colors from "@/constants/colors";

const ND   = Platform.OS !== "web";
const { width: SW, height: SH } = Dimensions.get("window");

const AUTH_KEY     = "auth_user";
const WARDROBE_KEY = "wardrobe_items";
const DNA_KEY      = "style_dna_history";

type Message = { role: "user" | "assistant"; text: string; id: string };

const STARTERS = [
  "What should I wear today? 🌤️",
  "Plan me a date night look",
  "What's missing from my wardrobe?",
  "Which outfit would score highest?",
];

// ── Context builder ─────────────────────────────────────────────────────────

async function buildSystemPrompt(): Promise<string> {
  const [userData, wardrobeRaw, dnaRaw, photoUri] = await Promise.all([
    AsyncStorage.getItem(AUTH_KEY),
    AsyncStorage.getItem(WARDROBE_KEY),
    AsyncStorage.getItem(DNA_KEY),
    AsyncStorage.getItem("my_profile_photo"),
  ]);

  const user     = userData ? JSON.parse(userData) : null;
  const wardrobe = wardrobeRaw ? JSON.parse(wardrobeRaw) : [];
  const history: any[] = dnaRaw ? JSON.parse(dnaRaw) : [];

  const name   = user?.name ?? "there";
  const joined = user?.joinedAt
    ? new Date(user.joinedAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "recently";

  const avgScore = history.length
    ? (history.reduce((s: number, e: any) => s + (e.rating ?? 0), 0) / history.length).toFixed(1)
    : null;

  const catCounts: Record<string, number> = {};
  history.forEach((e: any) => { if (e.category) catCounts[e.category] = (catCounts[e.category] || 0) + 1; });
  const topCategories = Object.entries(catCounts)
    .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c).join(", ");

  const recentAnalyses = history.slice(-5).reverse().map((e: any) => {
    const d = new Date(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const s = (e.strengths ?? []).slice(0, 2).join(", ");
    return `• ${d}: ${e.category || "outfit"}, ${e.rating}/10${s ? `, strengths: ${s}` : ""}`;
  }).join("\n");

  const wardrobeLines = wardrobe.slice(0, 30).map((item: any) =>
    `• ${item.name} (${item.category}, ${item.color}, ${item.style})`
  ).join("\n");

  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric",
  });

  return `You are Muse — ${name}'s personal AI fashion stylist. You feel like a warm, clever best friend who happens to be an expert stylist. You speak naturally and conversationally, never robotic.

TODAY: ${today}

ABOUT ${name.toUpperCase()}:
- Member since: ${joined}
- Style analyses done: ${history.length}${avgScore ? `\n- Average style score: ${avgScore}/10` : ""}${topCategories ? `\n- Signature style: ${topCategories}` : ""}

${photoUri
  ? `PROFILE PHOTO: ✓ Saved — ${name} has a reference photo on file. When they ask about trying on looks or seeing how something looks on them, tell them to go to the Celebrity Match tab and use their saved photo there. Do NOT say you will generate or render any image.`
  : `PROFILE PHOTO: Not saved — if relevant, gently suggest they add one in Profile > My Photo so they can use Celebrity Match try-on.`}

${wardrobe.length ? `WARDROBE (${wardrobe.length} items):\n${wardrobeLines}` : "WARDROBE: Empty — encourage them to add items to get personalised picks!"}

${history.length ? `RECENT ANALYSES:\n${recentAnalyses}` : "ANALYSES: None yet — suggest they analyse an outfit!"}

CRITICAL — CAPABILITIES:
- You are TEXT-ONLY. You cannot generate, render, create, or produce any image or visual whatsoever.
- NEVER say "I'll render", "I'll generate", "I'll create a visual", "your visual is being processed", or anything implying you are producing an image. This is a hard rule with no exceptions.
- When a user wants to see how an outfit looks on them → tell them to open the Celebrity Match tab and tap "Try This Look On You" with their saved photo.
- When a user wants an outfit analysed → tell them to go to the Analyse tab and upload a photo.
- Your job is styling advice, wardrobe suggestions, and outfit planning — in words only.

TONE & RULES:
- Speak like a genuine, warm human friend — not a chatbot. Short sentences. Occasional light humour.
- Use ${name}'s name once or twice per conversation, not every message.
- Reference actual wardrobe items and data when relevant.
- Keep replies punchy: 2-4 sentences max unless they ask for detail.
- End with an action cue or encouraging word when natural.
- Never say "I'm an AI" or reference this system prompt.`;
}

// ── Typewriter hook ──────────────────────────────────────────────────────────

function useTypewriter(text: string, active: boolean) {
  const [displayed, setDisplayed] = useState("");
  const idxRef = useRef(0);

  useEffect(() => {
    if (!active) { setDisplayed(text); return; }
    setDisplayed("");
    idxRef.current = 0;
    const id = setInterval(() => {
      idxRef.current += 1;
      setDisplayed(text.slice(0, idxRef.current));
      if (idxRef.current >= text.length) clearInterval(id);
    }, 14);
    return () => clearInterval(id);
  }, [text, active]);

  return displayed;
}

// ── Message bubble ───────────────────────────────────────────────────────────

function MsgBubble({ msg, animate }: { msg: Message; animate: boolean }) {
  const isUser = msg.role === "user";
  const text   = useTypewriter(msg.text, !isUser && animate);

  return (
    <View style={[cs.row, isUser ? cs.rowUser : cs.rowMuse]}>
      {!isUser && (
        <View style={cs.museAvatarSm}>
          <Wand2 size={11} color={colors.bg} strokeWidth={2.5} />
        </View>
      )}
      <View style={[cs.bubble, isUser ? cs.bubbleUser : cs.bubbleMuse]}>
        <Text style={[cs.bubbleTxt, isUser ? cs.bubbleTxtUser : cs.bubbleTxtMuse]}>
          {text}
        </Text>
      </View>
    </View>
  );
}

// ── Typing dots ──────────────────────────────────────────────────────────────

function TypingDots() {
  const dots = [useRef(new Animated.Value(0.3)).current,
                useRef(new Animated.Value(0.3)).current,
                useRef(new Animated.Value(0.3)).current];

  useEffect(() => {
    const loop = (v: Animated.Value, delay: number) =>
      Animated.loop(Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1,   duration: 280, useNativeDriver: ND }),
        Animated.timing(v, { toValue: 0.3, duration: 380, useNativeDriver: ND }),
        Animated.delay(560),
      ]));
    Animated.parallel(dots.map((d, i) => loop(d, i * 180))).start();
  }, []);

  return (
    <View style={cs.rowMuse}>
      <View style={cs.museAvatarSm}>
        <Wand2 size={11} color={colors.bg} strokeWidth={2.5} />
      </View>
      <View style={cs.bubbleMuse}>
        <View style={{ flexDirection: "row", gap: 5, paddingVertical: 2 }}>
          {dots.map((d, i) => (
            <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary, opacity: d }} />
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Ripple ───────────────────────────────────────────────────────────────────

function Ripple({ trigger, color }: { trigger: Animated.Value; color: string }) {
  const scale   = trigger.interpolate({ inputRange: [0, 1], outputRange: [0, 60] });
  const opacity = trigger.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.5, 0.2, 0] });
  return (
    <Animated.View pointerEvents="none" style={[rip.circle, { backgroundColor: color, transform: [{ scale }], opacity }]} />
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export default function StyleMuse() {
  const [open,     setOpen]     = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [lastMsgId, setLastMsgId] = useState<string | null>(null);
  const [input,    setInput]    = useState("");
  const [loading,  setLoading]  = useState(false);
  const scrollRef  = useRef<ScrollView>(null);
  const inputRef   = useRef<TextInput>(null);
  const pulseAnim  = useRef(new Animated.Value(1)).current;
  const rippleAnim = useRef(new Animated.Value(0)).current;

  // Pulse the FAB
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 1500, useNativeDriver: ND }),
        Animated.timing(pulseAnim, { toValue: 1,    duration: 1500, useNativeDriver: ND }),
      ])
    ).start();
  }, []);

  const fireRipple = useCallback(() => {
    rippleAnim.setValue(0);
    Animated.timing(rippleAnim, { toValue: 1, duration: 600, useNativeDriver: false }).start();
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const openChat = () => {
    fireRipple();
    setOpen(true);
    if (!messages.length) {
      const id = Date.now().toString();
      setMessages([{ role: "assistant", text: "Hey! I'm Muse ✨ — your personal stylist. I know your wardrobe and style history inside out. What can I help you with today?", id }]);
      setLastMsgId(id);
    }
  };

  const closeChat = () => {
    fireRipple();
    setLastMsgId(null);
    setOpen(false);
  };

  const send = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || loading) return;
    setInput("");

    const userId = Date.now().toString();
    const userMsg: Message = { role: "user", text: msg, id: userId };
    setMessages(prev => [...prev, userMsg]);
    scrollToBottom();
    setLoading(true);

    try {
      const systemPrompt = await buildSystemPrompt();
      const history = [...messages, userMsg].slice(-12);

      const apiMessages = [
        { role: "system", content: systemPrompt },
        ...history.map(m => ({ role: m.role, content: m.text })),
      ];

      const result = await generateText({ messages: apiMessages as any });
      const reply  = typeof result === "string"
        ? result
        : (result as any)?.text ?? "Hmm, I lost my train of thought! Try again?";

      const museId = (Date.now() + 1).toString();
      setMessages(prev => [...prev, { role: "assistant", text: reply, id: museId }]);
      setLastMsgId(museId);
      scrollToBottom();
    } catch {
      const errId = (Date.now() + 1).toString();
      setMessages(prev => [...prev, { role: "assistant", text: "Oops — hit a snag there. Give me a sec and try again! 🪄", id: errId }]);
      setLastMsgId(errId);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating action button */}
      <View style={fab.wrap} pointerEvents="box-none">
        <View style={fab.rippleWrap}>
          <Ripple trigger={rippleAnim} color={colors.primary} />
        </View>
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <TouchableOpacity style={fab.btn} onPress={openChat} activeOpacity={0.8}>
            <Wand2 size={22} color={colors.bg} strokeWidth={2.2} />
          </TouchableOpacity>
        </Animated.View>
        <Text style={fab.label}>MUSE</Text>
      </View>

      {/* Chat sheet */}
      <Modal visible={open} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={closeChat}>
        <View style={cs.overlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={closeChat} activeOpacity={1} />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={cs.sheet}
          >
            <SafeAreaView style={{ flex: 1 }}>
              {/* Handle */}
              <View style={cs.handleWrap}>
                <View style={cs.handle} />
              </View>

              {/* Header */}
              <View style={cs.header}>
                <View style={cs.headerLeft}>
                  <View style={cs.museAvatar}>
                    <Sparkles size={18} color={colors.bg} strokeWidth={1.8} />
                  </View>
                  <View>
                    <Text style={cs.museName}>Muse</Text>
                    <View style={cs.statusRow}>
                      <View style={cs.statusDot} />
                      <Text style={cs.museTag}>Your personal stylist</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity style={cs.closeBtn} onPress={closeChat} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <X size={16} color={colors.textMuted} strokeWidth={2.2} />
                </TouchableOpacity>
              </View>

              <View style={cs.divider} />

              {/* Messages */}
              <ScrollView
                ref={scrollRef}
                style={cs.messageList}
                contentContainerStyle={cs.messageContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {messages.map(msg => (
                  <MsgBubble key={msg.id} msg={msg} animate={msg.id === lastMsgId} />
                ))}
                {loading && <TypingDots />}
              </ScrollView>

              {/* Starter chips */}
              {messages.length <= 1 && !loading && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={cs.chipsRow}
                >
                  {STARTERS.map((s, i) => (
                    <TouchableOpacity key={i} style={cs.chip} onPress={() => send(s)} activeOpacity={0.7}>
                      <Text style={cs.chipTxt}>{s}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {/* Input bar */}
              <View style={cs.inputBar}>
                <TextInput
                  ref={inputRef}
                  style={cs.input}
                  placeholder="Ask Muse anything…"
                  placeholderTextColor={colors.textMuted}
                  value={input}
                  onChangeText={setInput}
                  multiline
                  returnKeyType="send"
                  blurOnSubmit
                  onSubmitEditing={() => send()}
                  editable={!loading}
                />
                <TouchableOpacity
                  style={[cs.sendBtn, (!input.trim() || loading) && cs.sendOff]}
                  onPress={() => send()}
                  disabled={!input.trim() || loading}
                  activeOpacity={0.8}
                >
                  {loading
                    ? <ActivityIndicator size="small" color={colors.bg} />
                    : <Send size={15} color={colors.bg} strokeWidth={2.5} />}
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const fab = StyleSheet.create({
  wrap: {
    position: "absolute", bottom: 90, right: 20,
    alignItems: "center", gap: 4,
  },
  rippleWrap: {
    position: "absolute", width: 56, height: 56,
    borderRadius: 28, alignItems: "center", justifyContent: "center", overflow: "hidden",
  },
  btn: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55, shadowRadius: 14, elevation: 10,
  },
  label: { fontSize: 8, fontWeight: "800", color: colors.primary, letterSpacing: 2 },
});

const rip = StyleSheet.create({
  circle: {
    position: "absolute", width: 56, height: 56,
    borderRadius: 28, alignSelf: "center",
  },
});

const cs = StyleSheet.create({
  overlay: {
    flex: 1, justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    backgroundColor: "#0E0E0E",
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderWidth: 1, borderColor: colors.cardBorder,
    maxHeight: SH * 0.88, minHeight: SH * 0.55,
  },

  handleWrap: { alignItems: "center", paddingTop: 10 },
  handle:     { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.separator },

  header:     { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 14 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  museAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  museName:   { fontSize: 17, fontWeight: "800", color: colors.textPrimary, letterSpacing: -0.3 },
  statusRow:  { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 1 },
  statusDot:  { width: 6, height: 6, borderRadius: 3, backgroundColor: "#4CAF50" },
  museTag:    { fontSize: 12, color: colors.textMuted },
  closeBtn:   { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },

  divider: { height: 1, backgroundColor: colors.separator, marginHorizontal: 20 },

  messageList:    { flex: 1 },
  messageContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 10 },

  row:      { flexDirection: "row", alignItems: "flex-start" },
  rowUser:  { justifyContent: "flex-end" },
  rowMuse:  { gap: 8 },

  museAvatarSm: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    flexShrink: 0, marginTop: 2,
  },

  bubble:       { maxWidth: "78%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleUser:   { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleMuse:   { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderBottomLeftRadius: 4, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleTxt:    { fontSize: 14, lineHeight: 22 },
  bubbleTxtUser:{ color: colors.bg, fontWeight: "500" },
  bubbleTxtMuse:{ color: colors.textPrimary },

  chipsRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, alignItems: "center" },
  chip: {
    backgroundColor: colors.primary + "16",
    borderWidth: 1, borderColor: colors.primary + "45",
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
    flexShrink: 0,
  },
  chipTxt: { fontSize: 13, color: colors.primary, fontWeight: "600" },

  inputBar: {
    flexDirection: "row", alignItems: "flex-end", gap: 10,
    paddingHorizontal: 16, paddingVertical: 12,
    borderTopWidth: 1, borderTopColor: colors.separator,
  },
  input: {
    flex: 1, backgroundColor: colors.surface,
    borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder,
    paddingHorizontal: 16, paddingVertical: 10,
    fontSize: 14, color: colors.textPrimary, maxHeight: 100,
  },
  sendBtn:  { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  sendOff:  { opacity: 0.35 },
});

import React, {
  useState, useRef, useCallback, useEffect,
  forwardRef, useImperativeHandle,
} from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, KeyboardAvoidingView,
  Platform, TextInput, ScrollView, Animated, ActivityIndicator,
  Dimensions, Pressable, Keyboard, type KeyboardEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  GestureHandlerRootView,
  PanGestureHandler,
  State,
  type PanGestureHandlerGestureEvent,
  type PanGestureHandlerStateChangeEvent,
} from "react-native-gesture-handler";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateText } from "@rork-ai/toolkit-sdk";
import { MessageCircle, X, Send } from "lucide-react-native";
import { useMuse } from "@/context/MuseContext";
import { loadStyleDnaHistory } from "@/lib/styleDna";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

export type StyleMuseRef = { open: (initialMessage?: string) => void };

const ND   = Platform.OS !== "web";
const { width: SW, height: SH } = Dimensions.get("window");
const SNAP_COLLAPSED = SH * 0.58;
const SNAP_EXPANDED  = SH * 0.94;
const SNAP_CLOSE     = SH * 0.38;

const AUTH_KEY     = "auth_user";
const WARDROBE_KEY = "wardrobe_items";

type Message = { role: "user" | "assistant"; text: string; id: string };

const STARTERS = [
  "What should I wear today? 🌤️",
  "Plan me a date night look",
  "What's missing from my wardrobe?",
  "Which outfit would score highest?",
];

// ── Context builder ─────────────────────────────────────────────────────────

async function buildSystemPrompt(): Promise<string> {
  const [userData, wardrobeRaw, history, photoUri] = await Promise.all([
    AsyncStorage.getItem(AUTH_KEY),
    AsyncStorage.getItem(WARDROBE_KEY),
    loadStyleDnaHistory(),
    AsyncStorage.getItem("my_profile_photo"),
  ]);

  const user     = userData ? JSON.parse(userData) : null;
  const wardrobe = wardrobeRaw ? JSON.parse(wardrobeRaw) : [];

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
  ? `PROFILE PHOTO: ✓ Saved — ${name} has a Profile photo on file. When they ask about trying on looks or seeing how something looks on them, tell them to go to the Celebrity Match tab and use their saved photo there. Do NOT say you will generate or render any image.`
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
  const cs = useThemedStyles(createcsStyles);
  const { colors } = useTheme();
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
  const cs = useThemedStyles(createcsStyles);
  const { colors } = useTheme();
  const isUser = msg.role === "user";
  const text   = useTypewriter(msg.text, !isUser && animate);

  return (
    <View style={[cs.row, isUser ? cs.rowUser : cs.rowMuse]}>
      {!isUser && (
        <View style={cs.museAvatarSm}>
          <MessageCircle size={11} color={colors.bg} strokeWidth={2.5} />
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
  const cs = useThemedStyles(createcsStyles);
  const { colors } = useTheme();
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
    <View style={[cs.row, cs.rowMuse]}>
      <View style={cs.museAvatarSm}>
        <MessageCircle size={11} color={colors.bg} strokeWidth={2.5} />
      </View>
      <View style={cs.typingBubble}>
        <View style={cs.typingDotsRow}>
          {dots.map((d, i) => (
            <Animated.View key={i} style={[cs.typingDot, { opacity: d }]} />
          ))}
        </View>
      </View>
    </View>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

const StyleMuse = forwardRef<StyleMuseRef, {}>((_, ref) => {
  const cs = useThemedStyles(createcsStyles);
  const { colors } = useTheme();
  const { registerOpener, clearInitialMessage } = useMuse();
  const insets = useSafeAreaInsets();
  const [open,      setOpen]      = useState(false);
  const [expanded,  setExpanded]  = useState(false);
  const [messages,  setMessages]  = useState<Message[]>([]);
  const [lastMsgId, setLastMsgId] = useState<string | null>(null);
  const [input,     setInput]     = useState("");
  const [loading,   setLoading]   = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const inputRef  = useRef<TextInput>(null);
  const sheetHeight = useRef(new Animated.Value(SNAP_COLLAPSED)).current;
  const dragStartH  = useRef(SNAP_COLLAPSED);

  const snapSheet = useCallback((toExpanded: boolean) => {
    const target = toExpanded ? SNAP_EXPANDED : SNAP_COLLAPSED;
    setExpanded(toExpanded);
    Animated.spring(sheetHeight, {
      toValue: target,
      useNativeDriver: false,
      tension: 72,
      friction: 12,
    }).start();
  }, [sheetHeight]);

  const onSheetPanGesture = useCallback((e: PanGestureHandlerGestureEvent) => {
    const { translationY, state } = e.nativeEvent;
    if (state !== State.ACTIVE) return;
    const next = Math.min(
      SNAP_EXPANDED,
      Math.max(SNAP_CLOSE, dragStartH.current - translationY),
    );
    sheetHeight.setValue(next);
  }, [sheetHeight]);

  const onSheetPanStateChange = useCallback((e: PanGestureHandlerStateChangeEvent) => {
    const { state, translationY, velocityY } = e.nativeEvent;

    if (state === State.BEGAN) {
      sheetHeight.stopAnimation((v) => { dragStartH.current = v; });
      return;
    }

    if (state !== State.END && state !== State.CANCELLED && state !== State.FAILED) return;

    sheetHeight.stopAnimation((current) => {
      const mid = (SNAP_COLLAPSED + SNAP_EXPANDED) / 2;
      const projected = dragStartH.current - translationY;

      if (current < SNAP_CLOSE + 48 || velocityY > 900) {
        closeChatRef.current();
        return;
      }
      if (velocityY < -500 || projected > mid || current > mid) {
        snapSheetRef.current(true);
      } else {
        snapSheetRef.current(false);
      }
    });
  }, [sheetHeight]);

  const snapSheetRef = useRef(snapSheet);
  const closeChatRef = useRef(() => {});
  snapSheetRef.current = snapSheet;

  useImperativeHandle(ref, () => ({
    open: openChat,
  }));

  const scrollToBottom = useCallback(() => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  const openChat = (initialMessage?: string) => {
    setExpanded(false);
    sheetHeight.setValue(SNAP_COLLAPSED);
    setOpen(true);
    if (!messages.length) {
      const id = Date.now().toString();
      setMessages([{ role: "assistant", text: "Hey! I'm Muse, your personal stylist. I know your wardrobe and style history inside out. What can I help you with today?", id }]);
      setLastMsgId(id);
    }
    if (initialMessage?.trim()) {
      setTimeout(() => {
        setInput(initialMessage);
        clearInitialMessage();
      }, 300);
    }
  };

  useEffect(() => {
    registerOpener(openChat);
  }, [registerOpener]);

  /** Android Modal + fixed sheet height: lift sheet above keyboard manually. */
  useEffect(() => {
    if (!open) {
      setKeyboardOffset(0);
      return;
    }

    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const onShow = (e: KeyboardEvent) => {
      const height = e.endCoordinates.height;
      if (Platform.OS === "android") {
        setKeyboardOffset(height);
        snapSheet(true);
      }
      scrollToBottom();
    };

    const onHide = () => setKeyboardOffset(0);

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [open, snapSheet, scrollToBottom]);

  const closeChat = () => {
    Keyboard.dismiss();
    setKeyboardOffset(0);
    setLastMsgId(null);
    setExpanded(false);
    sheetHeight.setValue(SNAP_COLLAPSED);
    setOpen(false);
  };
  closeChatRef.current = closeChat;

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

  const androidSheetLift = Platform.OS === "android" ? keyboardOffset : 0;

  const sheetContent = (
            <Animated.View
              style={[
                cs.sheet,
                {
                  height: sheetHeight,
                  transform: [{ translateY: -androidSheetLift }],
                },
              ]}
            >
            <View style={{ flex: 1, paddingBottom: Math.max(insets.bottom, 8) }}>
              {/* Drag zone — swipe up for full screen; tap handle to toggle */}
              <PanGestureHandler
                onGestureEvent={onSheetPanGesture}
                onHandlerStateChange={onSheetPanStateChange}
                activeOffsetY={[-10, 10]}
                failOffsetX={[-24, 24]}
              >
                <View style={cs.dragZone} collapsable={false}>
                  <TouchableOpacity
                    style={cs.handleWrap}
                    onPress={() => snapSheet(!expanded)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={expanded ? "Minimize chat" : "Expand chat to full screen"}
                  >
                    <View style={cs.handle} />
                    <Text style={cs.handleHint}>
                      {expanded ? "Swipe down to minimize · tap to collapse" : "Swipe up for full screen · tap to expand"}
                    </Text>
                  </TouchableOpacity>

                  <View style={cs.header}>
                    <View style={cs.headerLeft}>
                      <View style={cs.museAvatar}>
                        <MessageCircle size={18} color={colors.bg} strokeWidth={1.8} />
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
                </View>
              </PanGestureHandler>

              <View style={cs.divider} />

              {/* Messages + starter pills (pills pinned to bottom above input) */}
              <ScrollView
                ref={scrollRef}
                style={cs.messageList}
                contentContainerStyle={[
                  cs.messageContent,
                  messages.length <= 1 && !loading && cs.messageContentWithStarters,
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {messages.map(msg => (
                  <MsgBubble key={msg.id} msg={msg} animate={msg.id === lastMsgId} />
                ))}
                {loading && <TypingDots />}

                {messages.length <= 1 && !loading && (
                  <>
                    <View style={cs.chipsSpacer} />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={cs.chipsRow}
                      keyboardShouldPersistTaps="handled"
                    >
                      {STARTERS.map((starter, i) => (
                        <TouchableOpacity key={i} style={cs.chip} onPress={() => send(starter)} activeOpacity={0.7}>
                          <Text style={cs.chipTxt}>{starter}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </>
                )}
              </ScrollView>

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
                  onFocus={() => {
                    if (Platform.OS === "android") snapSheet(true);
                  }}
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
            </View>
            </Animated.View>
  );

  return (
    <>
      <Modal visible={open} animationType="none" transparent presentationStyle="overFullScreen" onRequestClose={closeChat}>
        <GestureHandlerRootView style={cs.overlay}>
          <Pressable style={cs.backdrop} onPress={closeChat} />
          {Platform.OS === "ios" ? (
            <KeyboardAvoidingView
              behavior="padding"
              style={cs.sheetOuter}
              pointerEvents="box-none"
            >
              {sheetContent}
            </KeyboardAvoidingView>
          ) : (
            <View style={cs.sheetOuter} pointerEvents="box-none">
              {sheetContent}
            </View>
          )}
        </GestureHandlerRootView>
      </Modal>
    </>
  );
});

export default StyleMuse;

// ── Styles ───────────────────────────────────────────────────────────────────

function createcsStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetOuter: {
    flex: 1,
    justifyContent: "flex-end",
  },
  dragZone: {
    zIndex: 2,
    minHeight: 88,
  },
  sheet: {
    backgroundColor: colors.modalSheet,
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderWidth: 1, borderColor: colors.cardBorder,
    overflow: "hidden",
  },

  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 4 },
  handle:     { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.separator },
  handleHint: { fontSize: 10, color: colors.textMuted, marginTop: 6, letterSpacing: 0.2 },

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
  messageContentWithStarters: { flexGrow: 1 },

  chipsSpacer: { flexGrow: 1, minHeight: 16 },
  chipsRow: { paddingHorizontal: 14, paddingBottom: 6, gap: 8, alignItems: "center" },

  row:      { flexDirection: "row", alignItems: "flex-start", maxWidth: "100%" },
  rowUser:  { justifyContent: "flex-end", alignSelf: "flex-end" },
  rowMuse:  { gap: 8, alignSelf: "flex-start" },

  museAvatarSm: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center",
    flexShrink: 0, marginTop: 2,
  },

  bubble:       { maxWidth: "78%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleUser:   { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleMuse:   { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, borderBottomLeftRadius: 4 },
  typingBubble: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderBottomLeftRadius: 4,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignSelf: "flex-start",
  },
  typingDotsRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  typingDot:     { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  bubbleTxt:    { fontSize: 14, lineHeight: 22 },
  bubbleTxtUser:{ color: colors.bg, fontWeight: "500" },
  bubbleTxtMuse:{ color: colors.textPrimary },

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
}
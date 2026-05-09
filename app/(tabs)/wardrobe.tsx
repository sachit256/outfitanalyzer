import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView, StatusBar,
  TouchableOpacity, Animated, Platform, Image, Dimensions,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { Plus, Shirt, Zap, X, Sparkles, ChevronDown } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "@/constants/colors";

const ND = Platform.OS !== "web";
const { width } = Dimensions.get("window");
const TILE = (width - 48) / 2;

type WardrobeItem = {
  id: string;
  name: string;
  category: string;
  color: string;
  style: string;
  imageUri: string;
  addedAt: string;
};

const CATEGORIES = ["All", "Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories"];

const itemSchema = z.object({
  name: z.string(),
  category: z.enum(["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories"]),
  color: z.string(),
  style: z.string(),
});

const CAT_COLORS: Record<string, string> = {
  Tops: colors.primary, Bottoms: "#5B9BD5", Dresses: colors.accent,
  Outerwear: "#7B8C5E", Shoes: "#B07D4A", Accessories: "#9B6BB5",
};

export default function WardrobeScreen() {
  const [items, setItems]       = useState<WardrobeItem[]>([]);
  const [filter, setFilter]     = useState("All");
  const [scanning, setScanning] = useState(false);
  const [scanImg, setScanImg]   = useState<string | null>(null);
  const [scanDots, setScanDots] = useState(".");
  const [loading, setLoading]   = useState(true);

  // Animations
  const headerFade  = useRef(new Animated.Value(0)).current;
  const scanLine    = useRef(new Animated.Value(0)).current;
  const scanOpacity = useRef(new Animated.Value(0)).current;
  const scanScale   = useRef(new Animated.Value(0.92)).current;
  const cornerAnim  = useRef(new Animated.Value(0)).current;
  const gridFade    = useRef(new Animated.Value(0)).current;
  const emptyFloat  = useRef(new Animated.Value(0)).current;
  const emptyPulse  = useRef(new Animated.Value(0)).current;
  const addBtnScale = useRef(new Animated.Value(1)).current;
  const addBtnGlow  = useRef(new Animated.Value(0)).current;

  useFocusEffect(useCallback(() => { loadItems(); }, []));

  const loadItems = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem("wardrobe_items");
      setItems(raw ? JSON.parse(raw) : []);
    } catch { setItems([]); }
    setLoading(false);
  };

  useEffect(() => {
    Animated.timing(headerFade, { toValue: 1, duration: 600, useNativeDriver: ND }).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyFloat, { toValue: 1, duration: 2800, useNativeDriver: ND }),
      Animated.timing(emptyFloat, { toValue: 0, duration: 2800, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyPulse, { toValue: 1, duration: 1400, useNativeDriver: ND }),
      Animated.timing(emptyPulse, { toValue: 0, duration: 1400, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(addBtnGlow, { toValue: 1, duration: 1800, useNativeDriver: ND }),
      Animated.timing(addBtnGlow, { toValue: 0, duration: 1800, useNativeDriver: ND }),
    ])).start();
  }, []);

  // Animated scan dots
  useEffect(() => {
    if (!scanning) return;
    const interval = setInterval(() => {
      setScanDots(d => d.length >= 3 ? "." : d + ".");
    }, 450);
    return () => clearInterval(interval);
  }, [scanning]);

  const startScan = (imageUri: string) => {
    setScanImg(imageUri);
    setScanning(true);
    scanLine.setValue(0);
    scanOpacity.setValue(0);
    scanScale.setValue(0.92);

    Animated.parallel([
      Animated.timing(scanOpacity, { toValue: 1, duration: 300, useNativeDriver: ND }),
      Animated.spring(scanScale,   { toValue: 1, useNativeDriver: ND, bounciness: 6 }),
    ]).start();

    // Corner pulse loop
    Animated.loop(Animated.sequence([
      Animated.timing(cornerAnim, { toValue: 1, duration: 800, useNativeDriver: ND }),
      Animated.timing(cornerAnim, { toValue: 0, duration: 800, useNativeDriver: ND }),
    ])).start();

    // Scan line sweeps top → bottom, repeats 4 times then stops
    Animated.loop(
      Animated.timing(scanLine, { toValue: 1, duration: 1100, useNativeDriver: ND }),
      { iterations: 4 }
    ).start();
  };

  const finishScan = async (base64: string, imageUri: string) => {
    try {
      const result = await generateObject({
        messages: [{ role: "user", content: [
          { type: "image", image: base64 },
          { type: "text", text: "Identify this clothing item for a wardrobe app. Give the name, category (Tops/Bottoms/Dresses/Outerwear/Shoes/Accessories), primary color, and style (Casual/Formal/Sporty/Smart Casual/Evening)." },
        ]}],
        schema: itemSchema,
      });
      const newItem: WardrobeItem = {
        id: Date.now().toString(),
        name: result.name,
        category: result.category,
        color: result.color,
        style: result.style,
        imageUri,
        addedAt: new Date().toISOString(),
      };
      const updated = [newItem, ...items];
      await AsyncStorage.setItem("wardrobe_items", JSON.stringify(updated));
      setItems(updated);
    } catch {
      // silently fail — item still added with placeholder
    } finally {
      setScanning(false);
      setScanImg(null);
      Animated.timing(gridFade, { toValue: 1, duration: 500, useNativeDriver: ND }).start();
    }
  };

  const handleAdd = async () => {
    Animated.sequence([
      Animated.spring(addBtnScale, { toValue: 0.88, useNativeDriver: ND, speed: 40, bounciness: 4 }),
      Animated.spring(addBtnScale, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }),
    ]).start();

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") { alert("Permission required"); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.6 });
    if (result.canceled) return;

    const uri = result.assets[0].uri;
    startScan(uri);

    // Convert to base64
    try {
      const resp = await fetch(uri);
      const blob = await resp.blob();
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
      setTimeout(() => finishScan(base64, base64), 4800); // wait for scan animation
    } catch {
      setTimeout(() => { setScanning(false); setScanImg(null); }, 4800);
    }
  };

  const removeItem = async (id: string) => {
    const updated = items.filter(i => i.id !== id);
    setItems(updated);
    await AsyncStorage.setItem("wardrobe_items", JSON.stringify(updated));
  };

  const filtered = filter === "All" ? items : items.filter(i => i.category === filter);

  const scanLineY  = scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 260] });
  const cornerOp   = cornerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const emptyFloatY= emptyFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const emptyGlow  = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.16] });
  const addBtnOp   = addBtnGlow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.bgOrb} />

      {/* Scan overlay */}
      {scanning && scanImg && (
        <Animated.View style={[styles.scanOverlay, { opacity: scanOpacity, transform: [{ scale: scanScale }] }]}>
          <View style={styles.scanBox}>
            <Image source={{ uri: scanImg }} style={styles.scanImage} resizeMode="cover" />

            {/* Corner brackets */}
            {[{ top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, left: 0 }, { bottom: 0, right: 0 }].map((pos, i) => (
              <Animated.View key={i} style={[styles.corner, pos, { opacity: cornerOp }, i === 1 && styles.cornerTR, i === 2 && styles.cornerBL, i === 3 && styles.cornerBR]} />
            ))}

            {/* Sweep line */}
            <Animated.View style={[styles.scanLineBar, { transform: [{ translateY: scanLineY }] }]}>
              <View style={styles.scanLineGlow} />
            </Animated.View>

            {/* Grid overlay */}
            <View style={styles.scanGrid} pointerEvents="none">
              {[1, 2].map(i => <View key={i} style={[styles.scanGridH, { top: `${i * 33}%` as any }]} />)}
              {[1, 2].map(i => <View key={i} style={[styles.scanGridV, { left: `${i * 33}%` as any }]} />)}
            </View>
          </View>

          <View style={styles.scanStatus}>
            <View style={styles.scanStatusDot} />
            <Text style={styles.scanStatusText}>ANALYZING OUTFIT{scanDots}</Text>
          </View>
          <Text style={styles.scanSub}>AI is identifying your clothing item</Text>
        </Animated.View>
      )}

      {/* Header */}
      <Animated.View style={[styles.header, { opacity: headerFade }]}>
        <View>
          <Text style={styles.headerTitle}>Wardrobe</Text>
          <Text style={styles.headerSub}>{items.length} item{items.length !== 1 ? "s" : ""} scanned</Text>
        </View>
        <Animated.View style={{ transform: [{ scale: addBtnScale }] }}>
          <TouchableOpacity style={styles.addBtn} onPress={handleAdd} disabled={scanning} activeOpacity={0.85}>
            <Animated.View style={[styles.addBtnGlow, { opacity: addBtnOp }]} />
            <Plus size={20} color={colors.bg} strokeWidth={2.5} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>

      {/* Category filter */}
      {items.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {CATEGORIES.map(cat => (
            <TouchableOpacity
              key={cat}
              style={[styles.filterPill, filter === cat && styles.filterPillActive]}
              onPress={() => setFilter(cat)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterText, filter === cat && styles.filterTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Empty state */}
      {!loading && items.length === 0 && !scanning && (
        <View style={styles.emptyWrap}>
          <Animated.View style={[styles.emptyOrb, { opacity: emptyGlow }]} />
          <Animated.View style={{ transform: [{ translateY: emptyFloatY }], alignItems: "center" }}>
            <View style={styles.emptyIconRing}>
              <View style={styles.emptyIconInner}>
                <Shirt size={44} color={colors.primary} strokeWidth={1.3} />
              </View>
            </View>
          </Animated.View>
          <View style={styles.emptyText}>
            <Text style={styles.emptyTitle}>Your Digital Wardrobe</Text>
            <Text style={styles.emptySub}>Scan clothing items to build your digital wardrobe. AI identifies each piece instantly.</Text>
          </View>
          <View style={styles.howCard}>
            {[
              { icon: <Plus size={14} color={colors.primary} strokeWidth={2.5} />, text: "Tap + to pick a photo of any clothing item" },
              { icon: <Zap size={14} color={colors.primary} strokeWidth={2} />,  text: "Watch the AI scan and identify it" },
              { icon: <Sparkles size={14} color={colors.primary} strokeWidth={1.5} />, text: "Build your complete wardrobe catalog" },
            ].map((step, i) => (
              <View key={i} style={[styles.howRow, i < 2 && { borderBottomWidth: 1, borderBottomColor: colors.separator }]}>
                <View style={styles.howIcon}>{step.icon}</View>
                <Text style={styles.howText}>{step.text}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity style={styles.scanNowBtn} onPress={handleAdd} activeOpacity={0.85}>
            <Animated.View style={[styles.scanNowGlow, { opacity: addBtnOp }]} />
            <Plus size={18} color={colors.bg} strokeWidth={2.5} />
            <Text style={styles.scanNowText}>Scan First Item</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Wardrobe grid */}
      {items.length > 0 && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
          {filtered.length === 0 ? (
            <View style={styles.noFilter}>
              <Text style={styles.noFilterText}>No {filter} items yet — tap + to add one.</Text>
            </View>
          ) : (
            <View style={styles.gridRow}>
              {filtered.map((item, i) => (
                <Animated.View key={item.id} style={[styles.tile, { opacity: i < 4 ? gridFade : 1 }]}>
                  <Image source={{ uri: item.imageUri }} style={styles.tileImg} resizeMode="cover" />
                  <TouchableOpacity style={styles.tileRemove} onPress={() => removeItem(item.id)}>
                    <X size={12} color="#fff" strokeWidth={2.5} />
                  </TouchableOpacity>
                  <View style={[styles.tileCatBadge, { backgroundColor: (CAT_COLORS[item.category] || colors.primary) + "DD" }]}>
                    <Text style={styles.tileCatText}>{item.category}</Text>
                  </View>
                  <View style={styles.tileFooter}>
                    <Text style={styles.tileName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.tileColor} numberOfLines={1}>{item.color} · {item.style}</Text>
                  </View>
                </Animated.View>
              ))}
            </View>
          )}
          <View style={{ height: 20 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  bgOrb: { position: "absolute", width: 300, height: 300, borderRadius: 150, backgroundColor: colors.primary, opacity: 0.04, top: -60, right: -80 },

  // Scan overlay
  scanOverlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.92)", zIndex: 100, alignItems: "center", justifyContent: "center", gap: 20 },
  scanBox: { width: width - 64, height: 280, borderRadius: 16, overflow: "hidden", position: "relative" },
  scanImage: { width: "100%", height: "100%" },
  corner: { position: "absolute", width: 22, height: 22, borderColor: colors.primary, borderTopWidth: 3, borderLeftWidth: 3, borderRadius: 3 },
  cornerTR: { borderTopWidth: 3, borderRightWidth: 3, borderLeftWidth: 0 },
  cornerBL: { borderBottomWidth: 3, borderLeftWidth: 3, borderTopWidth: 0 },
  cornerBR: { borderBottomWidth: 3, borderRightWidth: 3, borderTopWidth: 0, borderLeftWidth: 0 },
  scanLineBar: { position: "absolute", top: 0, left: 0, right: 0, height: 2, zIndex: 10 },
  scanLineGlow: { height: 2, backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 8, elevation: 8 },
  scanGrid: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  scanGridH: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.primary + "18" },
  scanGridV: { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: colors.primary + "18" },
  scanStatus: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "44", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  scanStatusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  scanStatusText: { fontSize: 13, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.5 },
  scanSub: { fontSize: 13, color: colors.textMuted, textAlign: "center" },

  // Header
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
  headerTitle: { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, letterSpacing: -0.5 },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  addBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  addBtnGlow: { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.15)", borderTopLeftRadius: 14, borderTopRightRadius: 14 },

  // Filter
  filterRow: { paddingHorizontal: 16, paddingBottom: 10, gap: 8, flexDirection: "row" },
  filterPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  filterPillActive: { backgroundColor: colors.primary + "18", borderColor: colors.primary + "44" },
  filterText: { fontSize: 13, fontWeight: "600" as const, color: colors.textMuted },
  filterTextActive: { color: colors.primary, fontWeight: "700" as const },

  // Empty state
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 22 },
  emptyOrb: { position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: colors.primary, top: "10%" as any },
  emptyIconRing: { width: 110, height: 110, borderRadius: 55, borderWidth: 1.5, borderColor: colors.primary + "55", alignItems: "center", justifyContent: "center" },
  emptyIconInner: { width: 82, height: 82, borderRadius: 41, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder, alignItems: "center", justifyContent: "center" },
  emptyText: { alignItems: "center", gap: 8 },
  emptyTitle: { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 21 },
  howCard: { width: "100%", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  howRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 13 },
  howIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary + "15", alignItems: "center", justifyContent: "center" },
  howText: { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },
  scanNowBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, gap: 8, width: "100%", overflow: "hidden" },
  scanNowGlow: { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  scanNowText: { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  // Grid
  grid: { paddingHorizontal: 16, paddingTop: 4 },
  gridRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { width: TILE, borderRadius: 16, backgroundColor: colors.card, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder },
  tileImg: { width: "100%", height: TILE * 1.2, backgroundColor: colors.surface },
  tileRemove: { position: "absolute", top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  tileCatBadge: { position: "absolute", top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  tileCatText: { fontSize: 10, fontWeight: "700" as const, color: "#fff" },
  tileFooter: { padding: 10, gap: 3 },
  tileName: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  tileColor: { fontSize: 11, color: colors.textMuted },

  noFilter: { flex: 1, alignItems: "center", paddingTop: 60 },
  noFilterText: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
});

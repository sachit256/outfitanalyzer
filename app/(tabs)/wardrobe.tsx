import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View, Text, StyleSheet, ScrollView, SafeAreaView, StatusBar,
  TouchableOpacity, Animated, Platform, Image, Dimensions, Alert, Modal, Pressable,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { Plus, Shirt, Zap, X, Sparkles, Camera, ImageIcon, CheckCircle2, Circle, Info, Cloud, CloudOff } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { generateObject } from "@rork-ai/toolkit-sdk";
import { z } from "zod";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ActionBar from "@/components/ActionBar";
import colors from "@/constants/colors";
import { supabase, uploadWardrobeImage, deleteWardrobeImage, refreshWardrobeSignedUrl } from "@/supabase";
import { ensureCameraPermission, ensureMediaLibraryPermission } from "@/lib/mediaPermissions";

const ND = Platform.OS !== "web";
const { width } = Dimensions.get("window");
const TILE = (width - 48) / 2;
const WARDROBE_KEY = "wardrobe_items";

/** Empty-state hero — same geometry as Analyze tab (clipped emblem + pulse). */
const EMP_EMBLEM = 152;
const EMP_GLOW_SZ = 130;
const EMP_RING_SZ = 100;
const EMP_INNER_SZ = 78;
const EMP_GLOW_OFF = (EMP_EMBLEM - EMP_GLOW_SZ) / 2;
const EMP_RING_OFF = (EMP_EMBLEM - EMP_RING_SZ) / 2;
const EMP_PULSE_MAX = 1.55;

// ── Types ─────────────────────────────────────────────────────────────────────

type WardrobeItem = {
  id: string;
  name: string;
  category: string;
  color: string;
  style: string;
  description: string;
  /** base64 data URL (fresh scans before upload) or Supabase signed URL (after upload). */
  imageUri: string;
  /** Supabase storage path — shared by all items from the same scan. */
  storagePath?: string;
  addedAt: string;
};

type DetectedItem = {
  name: string;
  category: "Tops" | "Bottoms" | "Dresses" | "Outerwear" | "Shoes" | "Accessories";
  color: string;
  style: string;
  description: string;
};

// ── Schemas ───────────────────────────────────────────────────────────────────

const scanSchema = z.object({
  items: z.array(z.object({
    name:        z.string(),
    category:    z.enum(["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories"]),
    color:       z.string(),
    style:       z.string(),
    description: z.string(),
  })).min(1).max(8),
});

// ── Constants ─────────────────────────────────────────────────────────────────

const CATEGORIES = ["All", "Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Accessories"];

const CAT_COLORS: Record<string, string> = {
  Tops: colors.primary, Bottoms: "#5B9BD5", Dresses: colors.accent,
  Outerwear: "#7B8C5E", Shoes: "#B07D4A", Accessories: "#9B6BB5",
};

// ── Image → base64 ───────────────────────────────────────────────────────────

async function toBase64(uri: string): Promise<string> {
  if (uri.startsWith("data:")) return uri;
  if (Platform.OS === "web") {
    return new Promise<string>((resolve, reject) => {
      const img = new (window as any).Image() as HTMLImageElement;
      img.crossOrigin = "anonymous";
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
      img.onerror = () => {
        const xhr = new XMLHttpRequest();
        xhr.responseType = "blob";
        xhr.onload = () => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(xhr.response);
        };
        xhr.onerror = () => reject(new Error("Load failed"));
        xhr.open("GET", uri);
        xhr.send();
      };
      img.src = uri;
    });
  }
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.responseType = "blob";
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error("XHR failed"));
    xhr.open("GET", uri);
    xhr.send();
  });
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function WardrobeScreen() {
  const [items,         setItems]         = useState<WardrobeItem[]>([]);
  const [filter,        setFilter]        = useState("All");
  const [loading,       setLoading]       = useState(true);
  const [syncing,       setSyncing]       = useState(false);
  const [scanning,      setScanning]      = useState(false);
  const [scanImg,       setScanImg]       = useState<string | null>(null);
  const [scanDots,      setScanDots]      = useState(".");
  const [scanPhase,     setScanPhase]     = useState<"detecting" | "found">("detecting");
  const [sourceOpen,    setSourceOpen]    = useState(false);
  const pendingPickerLaunch = useRef<(() => void) | null>(null);
  const [detected,      setDetected]      = useState<DetectedItem[] | null>(null);
  const [selectedIdxs,  setSelectedIdxs]  = useState<Set<number>>(new Set());
  const [pendingBase64, setPendingBase64] = useState<string | null>(null);
  const [viewItem,      setViewItem]      = useState<WardrobeItem | null>(null);

  const scanLine    = useRef(new Animated.Value(0)).current;
  const scanOpacity = useRef(new Animated.Value(0)).current;
  const scanScale   = useRef(new Animated.Value(0.92)).current;
  const cornerAnim  = useRef(new Animated.Value(0)).current;
  const gridFade    = useRef(new Animated.Value(0)).current;
  const emptyFloat  = useRef(new Animated.Value(0)).current;
  const emptyPulse  = useRef(new Animated.Value(0)).current;
  const emptyPulseScale = useRef(new Animated.Value(1)).current;
  const emptyPulseOp    = useRef(new Animated.Value(0.7)).current;
  const addBtnScale = useRef(new Animated.Value(1)).current;
  const addBtnGlow  = useRef(new Animated.Value(0)).current;
  const pickerCamScale = useRef(new Animated.Value(1)).current;
  const pickerGalScale = useRef(new Animated.Value(1)).current;
  const pickerPressIn  = (a: Animated.Value) => Animated.spring(a, { toValue: 0.92, useNativeDriver: ND, speed: 40, bounciness: 4 }).start();
  const pickerPressOut = (a: Animated.Value) => Animated.spring(a, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 8 }).start();
  const scanLineLoop = useRef<any>(null);
  const cornerLoop   = useRef<any>(null);

  useFocusEffect(useCallback(() => {
    loadItems();
  }, []));

  /** After native modal is gone — avoid InteractionManager (waits on unrelated work → 1–2s lag). */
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
    if (sourceOpen) return;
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
  }, [sourceOpen]);

  const loadItems = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem(WARDROBE_KEY);
      const loaded: WardrobeItem[] = raw ? JSON.parse(raw) : [];
      setItems(loaded);
      // Refresh Supabase signed URLs in background (non-blocking)
      refreshAllSignedUrls(loaded);
    } catch {
      setItems([]);
    }
    setLoading(false);
  };

  /**
   * For every item that has a Supabase storagePath, regenerate a fresh 1-year
   * signed URL. Runs silently in the background — never blocks the UI.
   * Deduplicates so each unique storage path is only fetched once.
   */
  const refreshAllSignedUrls = async (loadedItems: WardrobeItem[]) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const uniquePaths = [
      ...new Set(loadedItems.map(i => i.storagePath).filter(Boolean) as string[])
    ];
    if (!uniquePaths.length) return;

    setSyncing(true);
    try {
      const urlMap: Record<string, string> = {};
      await Promise.all(
        uniquePaths.map(async (path) => {
          const url = await refreshWardrobeSignedUrl(path);
          if (url) urlMap[path] = url;
        })
      );

      if (!Object.keys(urlMap).length) return;

      setItems(prev => {
        const refreshed = prev.map(item =>
          item.storagePath && urlMap[item.storagePath]
            ? { ...item, imageUri: urlMap[item.storagePath] }
            : item
        );
        AsyncStorage.setItem(WARDROBE_KEY, JSON.stringify(refreshed));
        return refreshed;
      });
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(emptyFloat, { toValue: 1, duration: 2800, useNativeDriver: ND }),
      Animated.timing(emptyFloat, { toValue: 0, duration: 2800, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(emptyPulse, { toValue: 1, duration: 1400, useNativeDriver: ND }),
      Animated.timing(emptyPulse, { toValue: 0, duration: 1400, useNativeDriver: ND }),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: EMP_PULSE_MAX, duration: 1600, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp,    { toValue: 0,               duration: 1600, useNativeDriver: ND }),
      ]),
      Animated.parallel([
        Animated.timing(emptyPulseScale, { toValue: 1,   duration: 0, useNativeDriver: ND }),
        Animated.timing(emptyPulseOp,    { toValue: 0.6, duration: 0, useNativeDriver: ND }),
      ]),
    ])).start();
    Animated.loop(Animated.sequence([
      Animated.timing(addBtnGlow, { toValue: 1, duration: 1800, useNativeDriver: ND }),
      Animated.timing(addBtnGlow, { toValue: 0, duration: 1800, useNativeDriver: ND }),
    ])).start();
  }, []);

  useEffect(() => {
    if (!scanning) return;
    const interval = setInterval(() => {
      setScanDots(d => d.length >= 3 ? "." : d + ".");
    }, 450);
    return () => clearInterval(interval);
  }, [scanning]);

  // ── Scan animation ──────────────────────────────────────────────────────────

  const startScanAnimation = (uri: string) => {
    setScanImg(uri);
    setScanPhase("detecting");
    setScanning(true);
    scanLine.setValue(0);
    scanOpacity.setValue(0);
    scanScale.setValue(0.92);

    Animated.parallel([
      Animated.timing(scanOpacity, { toValue: 1, duration: 300, useNativeDriver: ND }),
      Animated.spring(scanScale,   { toValue: 1, useNativeDriver: ND, bounciness: 6 }),
    ]).start();

    cornerLoop.current = Animated.loop(Animated.sequence([
      Animated.timing(cornerAnim, { toValue: 1, duration: 800, useNativeDriver: ND }),
      Animated.timing(cornerAnim, { toValue: 0, duration: 800, useNativeDriver: ND }),
    ]));
    cornerLoop.current.start();

    scanLineLoop.current = Animated.loop(
      Animated.timing(scanLine, { toValue: 1, duration: 1100, useNativeDriver: ND })
    );
    scanLineLoop.current.start();
  };

  const stopScanAnimation = () => {
    scanLineLoop.current?.stop();
    cornerLoop.current?.stop();
    setScanning(false);
    setScanImg(null);
    Animated.timing(gridFade, { toValue: 1, duration: 500, useNativeDriver: ND }).start();
  };

  // ── Core scan logic ─────────────────────────────────────────────────────────

  const doScan = async (uri: string) => {
    startScanAnimation(uri);
    try {
      const base64 = await toBase64(uri);

      const result = await generateObject({
        messages: [{ role: "user", content: [
          { type: "image", image: base64 },
          { type: "text", text: "This photo may show ONE item or MULTIPLE clothing/accessory items stacked, piled, folded, or layered. Identify ALL distinct visible items. For each item provide: a specific name (e.g. 'White Oxford Shirt'), category, primary color, style (Casual/Formal/Sporty/Smart Casual/Evening), and a one-sentence description that helps the user identify this specific piece (mention a distinguishing visual detail). List every individual item you can identify, even if partially visible." },
        ]}],
        schema: scanSchema,
      });

      setScanPhase("found");
      await new Promise(r => setTimeout(r, 600));
      stopScanAnimation();

      if (result.items.length === 1) {
        await addItemsToWardrobe([result.items[0] as DetectedItem], base64);
      } else {
        setPendingBase64(base64);
        setDetected(result.items as DetectedItem[]);
        setSelectedIdxs(new Set(result.items.map((_, i) => i)));
      }
    } catch {
      stopScanAnimation();
      Alert.alert(
        "Scan Failed",
        "Could not identify the item. Make sure the clothing is clearly visible and try again.",
        [{ text: "OK" }]
      );
    }
  };

  /**
   * Add one or more detected items to the wardrobe.
   *
   * Phase 1 (instant): items are added with the base64 data URL so the user
   *   sees their images immediately.
   * Phase 2 (background): the image is uploaded to Supabase Storage ONCE
   *   (shared across all items from the same scan), then imageUri is swapped
   *   to the Supabase signed URL and storagePath is recorded for future
   *   signed-URL refresh and deletion.
   */
  const addItemsToWardrobe = async (detectedList: DetectedItem[], base64: string) => {
    const now    = new Date().toISOString();
    const scanId = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const newItems: WardrobeItem[] = detectedList.map(d => ({
      id:          `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name:        d.name,
      category:    d.category,
      color:       d.color,
      style:       d.style,
      description: d.description,
      imageUri:    base64,   // immediate — shown before upload completes
      addedAt:     now,
    }));

    // ── Phase 1: instant add ──────────────────────────────────────────────────
    setItems(prev => {
      const updated = [...newItems, ...prev];
      AsyncStorage.setItem(WARDROBE_KEY, JSON.stringify(updated));
      return updated;
    });
    Animated.timing(gridFade, { toValue: 1, duration: 500, useNativeDriver: ND }).start();

    // ── Phase 2: upload once, upgrade all items from this scan ───────────────
    const itemIds = new Set(newItems.map(i => i.id));
    uploadWardrobeImage(scanId, base64).then(result => {
      if (!result) return; // no session / network — base64 stays as fallback
      setItems(prev => {
        const updated = prev.map(item =>
          itemIds.has(item.id)
            ? { ...item, imageUri: result.signedUrl, storagePath: result.path }
            : item
        );
        AsyncStorage.setItem(WARDROBE_KEY, JSON.stringify(updated));
        return updated;
      });
    });
  };

  const confirmMultiAdd = async () => {
    if (!detected || !pendingBase64) return;
    const toAdd = detected.filter((_, i) => selectedIdxs.has(i));
    setDetected(null);
    setPendingBase64(null);
    setSelectedIdxs(new Set());
    if (toAdd.length === 0) return;
    await addItemsToWardrobe(toAdd, pendingBase64);
  };

  const toggleDetected = (idx: number) => {
    setSelectedIdxs(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  // ── Pickers ─────────────────────────────────────────────────────────────────

  const handleAdd = () => {
    Animated.sequence([
      Animated.spring(addBtnScale, { toValue: 0.88, useNativeDriver: ND, speed: 40, bounciness: 4 }),
      Animated.spring(addBtnScale, { toValue: 1,    useNativeDriver: ND, speed: 20, bounciness: 10 }),
    ]).start();
    setSourceOpen(true);
  };

  const schedulePickerAfterSheetClose = (launch: () => void) => {
    pendingPickerLaunch.current = launch;
    setSourceOpen(false);
  };

  const pickFromCamera = () => {
    schedulePickerAfterSheetClose(async () => {
      if (!(await ensureCameraPermission())) return;
      const result = await ImagePicker.launchCameraAsync({
        quality: 0.7,
        mediaTypes: ["images"],
      });
      if (!result.canceled) doScan(result.assets[0].uri);
    });
  };

  const pickFromGallery = () => {
    schedulePickerAfterSheetClose(async () => {
      if (!(await ensureMediaLibraryPermission())) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        quality: 0.7,
        mediaTypes: ["images"],
      });
      if (!result.canceled) doScan(result.assets[0].uri);
    });
  };

  // ── Delete ───────────────────────────────────────────────────────────────────

  const confirmRemove = (item: WardrobeItem) => {
    setViewItem(null);
    Alert.alert(
      "Remove Item",
      `Remove "${item.name}" from your wardrobe?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => removeItem(item.id) },
      ]
    );
  };

  /**
   * Remove an item from the wardrobe.
   * Only deletes from Supabase Storage if no other wardrobe item shares the
   * same storagePath (i.e. came from the same scan / photo upload).
   */
  const removeItem = (id: string) => {
    setItems(prev => {
      const target  = prev.find(i => i.id === id);
      const updated = prev.filter(i => i.id !== id);

      if (target?.storagePath) {
        const stillUsed = updated.some(i => i.storagePath === target.storagePath);
        if (!stillUsed) deleteWardrobeImage(target.storagePath);
      }

      AsyncStorage.setItem(WARDROBE_KEY, JSON.stringify(updated));
      return updated;
    });
  };

  // ── Derived ─────────────────────────────────────────────────────────────────

  const filtered    = filter === "All" ? items : items.filter(i => i.category === filter);
  const cloudCount  = items.filter(i => !!i.storagePath).length;
  const scanLineY   = scanLine.interpolate({ inputRange: [0, 1], outputRange: [0, 260] });
  const cornerOp    = cornerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const emptyFloatY = emptyFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const emptyGlow   = emptyPulse.interpolate({ inputRange: [0, 1], outputRange: [0.05, 0.16] });
  const addBtnOp    = addBtnGlow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.bgOrb} />

      {/* ── Scan overlay ── */}
      {scanning && scanImg && (
        <Animated.View style={[styles.scanOverlay, { opacity: scanOpacity, transform: [{ scale: scanScale }] }]}>
          <View style={styles.scanBox}>
            <Image source={{ uri: scanImg }} style={styles.scanImage} resizeMode="contain" />
            {[{ top: 0, left: 0 }, { top: 0, right: 0 }, { bottom: 0, left: 0 }, { bottom: 0, right: 0 }].map((pos, i) => (
              <Animated.View key={i} style={[styles.corner, pos, { opacity: cornerOp }, i === 1 && styles.cornerTR, i === 2 && styles.cornerBL, i === 3 && styles.cornerBR]} />
            ))}
            {scanPhase === "detecting" && (
              <Animated.View style={[styles.scanLineBar, { transform: [{ translateY: scanLineY }] }]}>
                <View style={styles.scanLineGlow} />
              </Animated.View>
            )}
            <View style={[styles.scanGrid, { pointerEvents: "none" }]}>
              {[1, 2].map(i => <View key={i} style={[styles.scanGridH, { top: `${i * 33}%` as any }]} />)}
              {[1, 2].map(i => <View key={i} style={[styles.scanGridV, { left: `${i * 33}%` as any }]} />)}
            </View>
          </View>
          <View style={styles.scanStatus}>
            <View style={[styles.scanStatusDot, scanPhase === "found" && { backgroundColor: colors.success }]} />
            <Text style={styles.scanStatusText}>
              {scanPhase === "detecting" ? `DETECTING ITEMS${scanDots}` : "ITEMS FOUND ✓"}
            </Text>
          </View>
          <Text style={styles.scanSub}>
            {scanPhase === "detecting"
              ? "AI is scanning for all clothing items in this photo"
              : "Processing your wardrobe items…"}
          </Text>
        </Animated.View>
      )}

      {/* ── Multi-item selection sheet ── */}
      {detected && detected.length > 1 && (
        <View style={styles.multiOverlay}>
          <TouchableOpacity style={styles.multiBackdrop} onPress={() => { setDetected(null); setPendingBase64(null); }} />
          <View style={styles.multiSheet}>
            <View style={styles.multiHandle} />
            <View style={styles.multiHeader}>
              <View style={styles.multiHeaderLeft}>
                <Sparkles size={16} color={colors.primary} strokeWidth={2} />
                <Text style={styles.multiTitle}>{detected.length} Items Detected</Text>
              </View>
              <TouchableOpacity onPress={() => { setDetected(null); setPendingBase64(null); }} style={styles.multiClose}>
                <X size={16} color={colors.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <Text style={styles.multiSub}>Select the items you want to add to your wardrobe</Text>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.multiList}>
              {detected.map((d, i) => {
                const selected  = selectedIdxs.has(i);
                const catColor  = CAT_COLORS[d.category] || colors.primary;
                return (
                  <TouchableOpacity
                    key={i}
                    style={[styles.multiItem, selected && styles.multiItemSelected]}
                    onPress={() => toggleDetected(i)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.multiItemLeft}>
                      {selected
                        ? <CheckCircle2 size={22} color={colors.primary} strokeWidth={2} />
                        : <Circle       size={22} color={colors.cardBorder} strokeWidth={1.5} />
                      }
                      <View style={styles.multiItemInfo}>
                        <View style={styles.multiItemNameRow}>
                          <Text style={styles.multiItemName}>{d.name}</Text>
                          <View style={[styles.multiCatBadge, { backgroundColor: catColor + "22", borderColor: catColor + "55" }]}>
                            <Text style={[styles.multiCatTxt, { color: catColor }]}>{d.category}</Text>
                          </View>
                        </View>
                        <Text style={styles.multiItemColor}>{d.color} · {d.style}</Text>
                        <Text style={styles.multiItemDesc} numberOfLines={2}>{d.description}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
              <View style={{ height: 8 }} />
            </ScrollView>

            <View style={styles.multiActions}>
              <TouchableOpacity
                style={styles.multiSelectAll}
                onPress={() => setSelectedIdxs(
                  selectedIdxs.size === detected.length
                    ? new Set()
                    : new Set(detected.map((_, i) => i))
                )}
                activeOpacity={0.7}
              >
                <Text style={styles.multiSelectAllTxt}>
                  {selectedIdxs.size === detected.length ? "Deselect All" : "Select All"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.multiAddBtn, selectedIdxs.size === 0 && styles.multiAddBtnOff]}
                onPress={confirmMultiAdd}
                disabled={selectedIdxs.size === 0}
                activeOpacity={0.85}
              >
                <Plus size={16} color={colors.bg} strokeWidth={2.5} />
                <Text style={styles.multiAddBtnTxt}>
                  Add {selectedIdxs.size} Item{selectedIdxs.size !== 1 ? "s" : ""}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* ── Source picker ── */}
      <Modal
        visible={sourceOpen}
        transparent
        animationType="fade"
        onDismiss={Platform.OS === "ios" ? flushPendingImagePicker : undefined}
        onRequestClose={() => {
          pendingPickerLaunch.current = null;
          setSourceOpen(false);
        }}
      >
        <View style={styles.pickerOverlay}>
          <Pressable
            style={styles.pickerBackdrop}
            onPress={() => {
              pendingPickerLaunch.current = null;
              setSourceOpen(false);
            }}
          />
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHandle} />
            <Text style={styles.pickerTitle}>Add to Wardrobe</Text>
            <Text style={styles.pickerSub}>One item or a full pile — AI detects everything and saves to your cloud wardrobe</Text>
            <View style={styles.pickerTilesRow}>
              <Animated.View style={[{ flex: 1.5 }, { transform: [{ scale: pickerCamScale }] }]}>
                <TouchableOpacity style={styles.pickerCamTile} onPress={pickFromCamera}
                  onPressIn={() => pickerPressIn(pickerCamScale)} onPressOut={() => pickerPressOut(pickerCamScale)} activeOpacity={1}>
                  <View style={styles.pickerCamGlow} />
                  <View style={styles.pickerCamIconWrap}><Camera size={28} color={colors.bg} strokeWidth={1.8} /></View>
                  <Text style={styles.pickerCamTitle}>Take Photo</Text>
                  <Text style={styles.pickerCamSub}>Use your camera</Text>
                  <View style={styles.pickerCamArrow}><Text style={styles.pickerCamArrowTxt}>→</Text></View>
                </TouchableOpacity>
              </Animated.View>
              <Animated.View style={[{ flex: 1 }, { transform: [{ scale: pickerGalScale }] }]}>
                <TouchableOpacity style={styles.pickerGalTile} onPress={pickFromGallery}
                  onPressIn={() => pickerPressIn(pickerGalScale)} onPressOut={() => pickerPressOut(pickerGalScale)} activeOpacity={1}>
                  <View style={styles.pickerGalIconWrap}><ImageIcon size={24} color={colors.primary} strokeWidth={1.8} /></View>
                  <Text style={styles.pickerGalTitle}>Gallery</Text>
                  <Text style={styles.pickerGalSub}>Pick a photo</Text>
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Item detail modal ── */}
      <Modal visible={!!viewItem} transparent animationType="fade" onRequestClose={() => setViewItem(null)}>
        <TouchableOpacity style={styles.detailOverlay} activeOpacity={1} onPress={() => setViewItem(null)}>
          <TouchableOpacity activeOpacity={1} style={styles.detailSheet} onPress={() => {}}>
            {viewItem && (
              <>
                <TouchableOpacity style={styles.detailClose} onPress={() => setViewItem(null)}>
                  <X size={16} color={colors.textMuted} strokeWidth={2} />
                </TouchableOpacity>
                <Image source={{ uri: viewItem.imageUri }} style={styles.detailImg} resizeMode="contain" />
                <View style={styles.detailBody}>
                  <View style={styles.detailNameRow}>
                    <Text style={styles.detailName}>{viewItem.name}</Text>
                    <View style={[styles.detailCatBadge, { backgroundColor: (CAT_COLORS[viewItem.category] || colors.primary) + "22" }]}>
                      <Text style={[styles.detailCatTxt, { color: CAT_COLORS[viewItem.category] || colors.primary }]}>{viewItem.category}</Text>
                    </View>
                  </View>
                  <Text style={styles.detailMeta}>{viewItem.color} · {viewItem.style}</Text>
                  {!!viewItem.description && (
                    <View style={styles.detailDescRow}>
                      <Info size={12} color={colors.textMuted} strokeWidth={2} />
                      <Text style={styles.detailDesc}>{viewItem.description}</Text>
                    </View>
                  )}
                  <View style={styles.detailFooterRow}>
                    <Text style={styles.detailDate}>
                      Added {new Date(viewItem.addedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                    </Text>
                    {viewItem.storagePath
                      ? <View style={styles.cloudBadge}><Cloud size={11} color={colors.success} strokeWidth={2} /><Text style={styles.cloudBadgeTxt}>Cloud</Text></View>
                      : <View style={styles.cloudBadge}><CloudOff size={11} color={colors.textMuted} strokeWidth={2} /><Text style={[styles.cloudBadgeTxt, { color: colors.textMuted }]}>Local only</Text></View>
                    }
                  </View>
                  <TouchableOpacity style={styles.detailRemoveBtn} onPress={() => confirmRemove(viewItem)} activeOpacity={0.8}>
                    <X size={14} color={colors.accent} strokeWidth={2.5} />
                    <Text style={styles.detailRemoveTxt}>Remove from Wardrobe</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ── Action bar ── */}
      <ActionBar
        title="Wardrobe"
        subtitle={
          syncing
            ? `Syncing ${cloudCount} item${cloudCount !== 1 ? "s" : ""} to cloud…`
            : `${items.length} item${items.length !== 1 ? "s" : ""} · ${cloudCount} in cloud`
        }
        rightContent={
          <Animated.View style={{ transform: [{ scale: addBtnScale }] }}>
            <TouchableOpacity style={styles.addBtn} onPress={handleAdd} disabled={scanning} activeOpacity={0.85}>
              <Animated.View style={[styles.addBtnGlow, { opacity: addBtnOp }]} />
              <Plus size={20} color={colors.bg} strokeWidth={2.5} />
            </TouchableOpacity>
          </Animated.View>
        }
      />

      {/* ── Category filter ── */}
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

      {/* ── Empty state ── */}
      {!loading && items.length === 0 && !scanning && (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyEmblemClip}>
            <Animated.View style={[styles.emptyEmblemStage, { transform: [{ translateY: emptyFloatY }] }]}>
              <Animated.View style={[styles.emptyIconGlow, { opacity: emptyGlow }]} />
              <Animated.View
                style={[
                  styles.emptyPulseRing,
                  { transform: [{ scale: emptyPulseScale }], opacity: emptyPulseOp },
                ]}
              />
              <View style={styles.emptyIconRing}>
                <View style={styles.emptyIconInner}>
                  <Shirt size={40} color={colors.primary} strokeWidth={1.3} />
                </View>
              </View>
            </Animated.View>
          </View>
          <View style={styles.emptyText}>
            <Text style={styles.emptyTitle}>Your Digital Wardrobe</Text>
            <Text style={styles.emptySub}>
              Photograph one item or a whole pile — AI identifies every piece and saves everything to your private cloud wardrobe.
            </Text>
          </View>
          <View style={styles.howCard}>
            {[
              { icon: <Camera   size={14} color={colors.primary} strokeWidth={2} />, text: "Take a photo or pick from your gallery — pile or single item" },
              { icon: <Zap      size={14} color={colors.primary} strokeWidth={2} />, text: "AI scans and identifies every clothing item it can see" },
              { icon: <Cloud    size={14} color={colors.primary} strokeWidth={1.5} />, text: "Items are saved to your private cloud — available on any device" },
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

      {/* ── Wardrobe grid ── */}
      {items.length > 0 && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.grid}>
          {filtered.length === 0 ? (
            <View style={styles.noFilter}>
              <Text style={styles.noFilterText}>No {filter} items yet — tap + to add one.</Text>
            </View>
          ) : (
            <View style={styles.gridRow}>
              {filtered.map((item, i) => (
                <TouchableOpacity key={item.id} activeOpacity={0.9} onPress={() => setViewItem(item)}>
                  <Animated.View style={[styles.tile, { opacity: i < 4 ? gridFade : 1 }]}>
                    <Image source={{ uri: item.imageUri }} style={styles.tileImg} resizeMode="cover" />
                    <TouchableOpacity
                      style={styles.tileRemove}
                      onPress={() => confirmRemove(item)}
                      hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                    >
                      <X size={12} color="#fff" strokeWidth={2.5} />
                    </TouchableOpacity>
                    <View style={[styles.tileCatBadge, { backgroundColor: (CAT_COLORS[item.category] || colors.primary) + "DD" }]}>
                      <Text style={styles.tileCatText}>{item.category}</Text>
                    </View>
                    {/* Cloud sync indicator on tile */}
                    {item.storagePath && (
                      <View style={styles.tileCloud}>
                        <Cloud size={9} color={colors.success} strokeWidth={2.5} />
                      </View>
                    )}
                    <View style={styles.tileFooter}>
                      <Text style={styles.tileName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.tileColor} numberOfLines={1}>{item.color} · {item.style}</Text>
                    </View>
                  </Animated.View>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <View style={{ height: 20 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  bgOrb:     { position: "absolute", width: 300, height: 300, borderRadius: 150, backgroundColor: colors.primary, opacity: 0.04, top: -60, right: -80 },

  // Scan overlay
  scanOverlay:   { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.93)", zIndex: 100, alignItems: "center", justifyContent: "center", gap: 20 },
  scanBox:       { width: width - 48, height: 300, borderRadius: 16, overflow: "hidden", position: "relative", backgroundColor: "#111" },
  scanImage:     { width: "100%", height: "100%", backgroundColor: "#0a0a0a" },
  corner:        { position: "absolute", width: 22, height: 22, borderColor: colors.primary, borderTopWidth: 3, borderLeftWidth: 3, borderRadius: 3 },
  cornerTR:      { borderTopWidth: 3, borderRightWidth: 3, borderLeftWidth: 0 },
  cornerBL:      { borderBottomWidth: 3, borderLeftWidth: 3, borderTopWidth: 0 },
  cornerBR:      { borderBottomWidth: 3, borderRightWidth: 3, borderTopWidth: 0, borderLeftWidth: 0 },
  scanLineBar:   { position: "absolute", top: 0, left: 0, right: 0, height: 2, zIndex: 10 },
  scanLineGlow:  { height: 2, backgroundColor: colors.primary, shadowColor: colors.primary, shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 8, elevation: 8 },
  scanGrid:      { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  scanGridH:     { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.primary + "18" },
  scanGridV:     { position: "absolute", top: 0, bottom: 0, width: 1, backgroundColor: colors.primary + "18" },
  scanStatus:    { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: colors.primary + "18", borderWidth: 1, borderColor: colors.primary + "44", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  scanStatusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  scanStatusText:{ fontSize: 13, fontWeight: "700" as const, color: colors.primary, letterSpacing: 1.5 },
  scanSub:       { fontSize: 13, color: colors.textMuted, textAlign: "center", paddingHorizontal: 32 },

  // Add button
  addBtn:    { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  addBtnGlow:{ position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.15)", borderTopLeftRadius: 12, borderTopRightRadius: 12 },

  // Filter
  filterRow:        { paddingHorizontal: 16, paddingVertical: 8, gap: 8, flexDirection: "row" },
  filterPill:       { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardBorder },
  filterPillActive: { backgroundColor: colors.primary + "18", borderColor: colors.primary + "44" },
  filterText:       { fontSize: 13, fontWeight: "600" as const, color: colors.textMuted },
  filterTextActive: { color: colors.primary, fontWeight: "700" as const },

  // Empty state (emblem matches Analyze tab: fixed clip + glow + pulse ring)
  emptyWrap:       { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28, gap: 22, marginTop: -20 },
  emptyEmblemClip: { width: EMP_EMBLEM, height: EMP_EMBLEM, overflow: "hidden", alignSelf: "center" },
  emptyEmblemStage:{ width: EMP_EMBLEM, height: EMP_EMBLEM, position: "relative" },
  emptyIconGlow:   {
    position: "absolute",
    width: EMP_GLOW_SZ,
    height: EMP_GLOW_SZ,
    borderRadius: EMP_GLOW_SZ / 2,
    top: EMP_GLOW_OFF,
    left: EMP_GLOW_OFF,
    backgroundColor: colors.primary,
    zIndex: 0,
  },
  emptyPulseRing:  {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary,
    zIndex: 1,
  },
  emptyIconRing:   {
    position: "absolute",
    width: EMP_RING_SZ,
    height: EMP_RING_SZ,
    borderRadius: EMP_RING_SZ / 2,
    top: EMP_RING_OFF,
    left: EMP_RING_OFF,
    borderWidth: 1.5,
    borderColor: colors.primary + "55",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  emptyIconInner:  {
    width: EMP_INNER_SZ,
    height: EMP_INNER_SZ,
    borderRadius: EMP_INNER_SZ / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText:     { alignItems: "center", gap: 8, marginTop: Platform.OS === "ios" ? 0 : -20 },
  emptyTitle:    { fontSize: 22, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center", letterSpacing: -0.5 },
  emptySub:      { fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  howCard:       { width: "100%", backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.cardBorder, overflow: "hidden" },
  howRow:        { flexDirection: "row", alignItems: "center", gap: 12, padding: 13 },
  howIcon:       { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.primary + "15", alignItems: "center", justifyContent: "center" },
  howText:       { fontSize: 13, color: colors.textSecondary, flex: 1, lineHeight: 19 },
  scanNowBtn:    { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24, gap: 8, width: "100%", overflow: "hidden" },
  scanNowGlow:   { position: "absolute", top: 0, left: 0, right: 0, height: "50%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  scanNowText:   { fontSize: 16, fontWeight: "800" as const, color: colors.bg },

  // Grid
  grid:         { paddingHorizontal: 16, paddingTop: 4 },
  gridRow:      { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile:         { width: TILE, borderRadius: 16, backgroundColor: colors.card, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder },
  tileImg:      { width: "100%", height: TILE * 1.2, backgroundColor: colors.surface },
  tileRemove:   { position: "absolute", top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center" },
  tileCatBadge: { position: "absolute", top: 8, left: 8, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  tileCatText:  { fontSize: 10, fontWeight: "700" as const, color: "#fff" },
  tileCloud:    { position: "absolute", bottom: 46, right: 8, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.success + "22", alignItems: "center", justifyContent: "center" },
  tileFooter:   { padding: 10, gap: 3 },
  tileName:     { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  tileColor:    { fontSize: 11, color: colors.textMuted },
  noFilter:     { flex: 1, alignItems: "center", paddingTop: 60 },
  noFilterText: { fontSize: 14, color: colors.textMuted, textAlign: "center" },

  // Multi-item selection
  multiOverlay:     { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 200 },
  multiBackdrop:    { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.7)" },
  multiSheet:       { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.cardBorder, maxHeight: "80%", paddingBottom: 32 },
  multiHandle:      { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginTop: 12, marginBottom: 6 },
  multiHeader:      { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 10 },
  multiHeaderLeft:  { flexDirection: "row", alignItems: "center", gap: 8 },
  multiTitle:       { fontSize: 17, fontWeight: "800" as const, color: colors.textPrimary },
  multiClose:       { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
  multiSub:         { fontSize: 12, color: colors.textMuted, paddingHorizontal: 18, marginBottom: 10 },
  multiList:        { paddingHorizontal: 14 },
  multiItem:        { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: colors.bg, borderRadius: 14, borderWidth: 1, borderColor: colors.cardBorder, padding: 14, marginBottom: 8 },
  multiItemSelected:{ borderColor: colors.primary + "66", backgroundColor: colors.primary + "08" },
  multiItemLeft:    { flexDirection: "row", alignItems: "flex-start", gap: 12, flex: 1 },
  multiItemInfo:    { flex: 1, gap: 3 },
  multiItemNameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  multiItemName:    { fontSize: 14, fontWeight: "700" as const, color: colors.textPrimary },
  multiCatBadge:    { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  multiCatTxt:      { fontSize: 10, fontWeight: "700" as const },
  multiItemColor:   { fontSize: 12, color: colors.textMuted },
  multiItemDesc:    { fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginTop: 2 },
  multiActions:     { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  multiSelectAll:   { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder },
  multiSelectAllTxt:{ fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary },
  multiAddBtn:      { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 14, paddingVertical: 13 },
  multiAddBtnOff:   { opacity: 0.4 },
  multiAddBtnTxt:   { fontSize: 15, fontWeight: "800" as const, color: colors.bg },

  // Source picker
  pickerOverlay:      { flex: 1, justifyContent: "flex-end" },
  pickerBackdrop:     { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.7)" },
  pickerSheet:        {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    gap: 8,
    zIndex: 2,
  },
  pickerHandle:       { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.cardBorder, alignSelf: "center", marginBottom: 6 },
  pickerTitle:        { fontSize: 18, fontWeight: "800" as const, color: colors.textPrimary, textAlign: "center" },
  pickerSub:          { fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 18, marginBottom: 4 },
  pickerTilesRow:     { flexDirection: "row", gap: 12 },
  pickerCamTile:      { backgroundColor: colors.primary, borderRadius: 22, padding: 20, overflow: "hidden" as const, minHeight: 148, justifyContent: "flex-end", gap: 4 },
  pickerCamGlow:      { position: "absolute" as const, top: 0, left: 0, right: 0, height: "45%", backgroundColor: "rgba(255,255,255,0.12)", borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  pickerCamIconWrap:  { width: 50, height: 50, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  pickerCamTitle:     { fontSize: 16, fontWeight: "800" as const, color: colors.bg },
  pickerCamSub:       { fontSize: 11, color: "rgba(8,8,8,0.5)" as const },
  pickerCamArrow:     { position: "absolute" as const, top: 14, right: 14, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.14)", alignItems: "center", justifyContent: "center" },
  pickerCamArrowTxt:  { fontSize: 14, color: colors.bg, fontWeight: "700" as const },
  pickerGalTile:      { backgroundColor: colors.bg, borderRadius: 22, padding: 18, borderWidth: 1.5, borderColor: colors.primary + "44", minHeight: 148, justifyContent: "flex-end", gap: 4 },
  pickerGalIconWrap:  { width: 46, height: 46, borderRadius: 13, backgroundColor: colors.primary + "15", borderWidth: 1, borderColor: colors.primary + "30", alignItems: "center", justifyContent: "center", marginBottom: 6 },
  pickerGalTitle:     { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  pickerGalSub:       { fontSize: 11, color: colors.textMuted },

  // Item detail modal
  detailOverlay:   { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  detailSheet:     { backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: colors.cardBorder, maxHeight: "85%" },
  detailClose:     { position: "absolute", top: 14, right: 14, zIndex: 10, width: 30, height: 30, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  detailImg:       { width: "100%", height: 260, backgroundColor: "#0a0a0a" },
  detailBody:      { padding: 18, gap: 8 },
  detailNameRow:   { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  detailName:      { fontSize: 19, fontWeight: "800" as const, color: colors.textPrimary, flex: 1 },
  detailCatBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  detailCatTxt:    { fontSize: 11, fontWeight: "700" as const },
  detailMeta:      { fontSize: 13, color: colors.textMuted },
  detailDescRow:   { flexDirection: "row", alignItems: "flex-start", gap: 7, backgroundColor: colors.bg, borderRadius: 10, padding: 10 },
  detailDesc:      { fontSize: 13, color: colors.textSecondary, lineHeight: 19, flex: 1 },
  detailFooterRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  detailDate:      { fontSize: 12, color: colors.textMuted },
  cloudBadge:      { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.success + "15" },
  cloudBadgeTxt:   { fontSize: 11, fontWeight: "600" as const, color: colors.success },
  detailRemoveBtn: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, paddingVertical: 13, borderRadius: 12, backgroundColor: colors.accent + "12", borderWidth: 1, borderColor: colors.accent + "30", justifyContent: "center" },
  detailRemoveTxt: { fontSize: 14, fontWeight: "700" as const, color: colors.accent },
});

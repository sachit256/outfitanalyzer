import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Fingerprint, ChevronRight } from "lucide-react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { loadStyleDnaHistory, type StyleDnaEntry } from "@/lib/styleDna";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Entry = Pick<StyleDnaEntry, "date" | "rating" | "category">;

function getTribe(analyses: Entry[]): string {
  const text = analyses.map((a) => a.category.toLowerCase()).join(" ");
  if (text.match(/luxury|quiet|minimal|refined/)) return "Quiet Luxury";
  if (text.match(/street|urban|casual|hype/)) return "Streetcore";
  if (text.match(/classic|formal|elegant/)) return "Classic Elegance";
  if (text.match(/dark|academic|gothic|moody/)) return "Dark Academia";
  if (text.match(/boho|bohemian|romantic/)) return "Bohemian Romance";
  return "Modern Eclectic";
}

export default function ProfileDnaPeek() {
  const st = useThemedStyles(createstStyles);
  const { colors } = useTheme();
  const router = useRouter();
  const [tribe, setTribe] = useState<string | null>(null);
  const [count, setCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        const list = await loadStyleDnaHistory();
        if (list.length) {
          setCount(list.length);
          setTribe(getTribe(list));
        } else {
          setCount(0);
          setTribe(null);
        }
      })();
    }, []),
  );

  return (
    <TouchableOpacity
      style={st.card}
      onPress={() => router.push("/(tabs)/dna" as never)}
      activeOpacity={0.85}
    >
      <View style={st.iconWrap}>
        <Fingerprint size={20} color={colors.primary} strokeWidth={1.6} />
      </View>
      <View style={st.body}>
        <Text style={st.kicker}>STYLE DNA</Text>
        {tribe ? (
          <>
            <Text style={st.title}>{tribe}</Text>
            <Text style={st.sub}>{count} analyses · tap for full profile</Text>
          </>
        ) : (
          <>
            <Text style={st.title}>Build your fingerprint</Text>
            <Text style={st.sub}>Analyze outfits to unlock your tribe</Text>
          </>
        )}
      </View>
      <ChevronRight size={18} color={colors.textMuted} strokeWidth={2} />
    </TouchableOpacity>
  );
}

function createstStyles(colors: AppColors) {
  return StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary + "14",
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 2 },
  kicker: { fontSize: 9, fontWeight: "800" as const, color: colors.primary, letterSpacing: 1.2 },
  title: { fontSize: 15, fontWeight: "800" as const, color: colors.textPrimary },
  sub: { fontSize: 12, color: colors.textMuted },
});
}
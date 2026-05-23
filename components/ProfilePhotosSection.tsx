import React from "react";
import { View, Text, StyleSheet, TouchableOpacity, Image } from "react-native";
import { Camera, User, Sparkles } from "lucide-react-native";
import colors from "@/constants/colors";

type Props = {
  avatarUri: string | null;
  referenceUri: string | null;
  onPickAvatar: () => void;
  onPickReference: () => void;
};

function PhotoTile({
  label,
  sub,
  uri,
  icon: Icon,
  onPress,
}: {
  label: string;
  sub: string;
  uri: string | null;
  icon: typeof User;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={st.tile} onPress={onPress} activeOpacity={0.85}>
      <View style={st.thumbWrap}>
        {uri ? (
          <Image source={{ uri }} style={st.thumb} resizeMode="cover" />
        ) : (
          <View style={st.thumbEmpty}>
            <Icon size={22} color={colors.primary} strokeWidth={1.6} />
          </View>
        )}
        <View style={st.camBadge}>
          <Camera size={10} color={colors.bg} strokeWidth={2.5} />
        </View>
      </View>
      <Text style={st.tileLabel}>{label}</Text>
      <Text style={st.tileSub} numberOfLines={2}>{sub}</Text>
    </TouchableOpacity>
  );
}

export default function ProfilePhotosSection({
  avatarUri,
  referenceUri,
  onPickAvatar,
  onPickReference,
}: Props) {
  return (
    <View style={st.card}>
      <Text style={st.heading}>MY PHOTOS</Text>
      <Text style={st.hint}>
        Avatar is your identity. Reference photo powers AI try-ons — keep them separate for best results.
      </Text>
      <View style={st.row}>
        <PhotoTile
          label="Avatar"
          sub="Profile & header"
          uri={avatarUri}
          icon={User}
          onPress={onPickAvatar}
        />
        <PhotoTile
          label="AI Reference"
          sub="Hair, outfit & face tools"
          uri={referenceUri}
          icon={Sparkles}
          onPress={onPickReference}
        />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 10,
  },
  heading: { fontSize: 11, fontWeight: "800" as const, color: colors.textMuted, letterSpacing: 1.6 },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  row: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, alignItems: "center", gap: 6 },
  thumbWrap: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.bg,
  },
  thumb: { width: "100%", height: "100%" },
  thumbEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
  camBadge: {
    position: "absolute",
    bottom: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tileLabel: { fontSize: 13, fontWeight: "700" as const, color: colors.textPrimary },
  tileSub: { fontSize: 10, color: colors.textMuted, textAlign: "center", lineHeight: 14 },
});

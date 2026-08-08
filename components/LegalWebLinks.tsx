import React from "react";
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ExternalLink } from "lucide-react-native";
import { PRODUCTION_SITE_URL } from "@/shared/site";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

export const PRIVACY_URL = `${PRODUCTION_SITE_URL}/privacy`;
export const TERMS_URL = `${PRODUCTION_SITE_URL}/terms`;

type Props = {
  current: "privacy" | "terms";
};

/** Opens the published Privacy / Terms pages on the marketing site. */
export default function LegalWebLinks({ current }: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  return (
    <View style={s.row}>
      <TouchableOpacity
        style={s.chip}
        onPress={() => Linking.openURL(PRIVACY_URL)}
        activeOpacity={0.8}
        disabled={current === "privacy"}
      >
        <Text style={[s.chipTxt, current === "privacy" && s.chipTxtCurrent]}>
          Privacy Policy
        </Text>
        {current !== "privacy" ? (
          <ExternalLink size={12} color={colors.primary} strokeWidth={2} />
        ) : null}
      </TouchableOpacity>
      <Text style={s.sep}>·</Text>
      <TouchableOpacity
        style={s.chip}
        onPress={() => Linking.openURL(TERMS_URL)}
        activeOpacity={0.8}
        disabled={current === "terms"}
      >
        <Text style={[s.chipTxt, current === "terms" && s.chipTxtCurrent]}>
          Terms of Use
        </Text>
        {current !== "terms" ? (
          <ExternalLink size={12} color={colors.primary} strokeWidth={2} />
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

export function LegalInlineLink({
  href,
  children,
}: {
  href: string;
  children: string;
}) {
  const s = useThemedStyles(createsStyles);
  return (
    <Text style={s.inlineLink} onPress={() => Linking.openURL(href)}>
      {children}
    </Text>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginBottom: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  chipTxt: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.primary,
  },
  chipTxtCurrent: {
    color: colors.textPrimary,
  },
  sep: {
    color: colors.textMuted,
    fontSize: 13,
    marginHorizontal: 2,
  },
  inlineLink: {
    color: colors.primary,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});
}
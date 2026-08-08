import React from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Play, X, Sparkles, Crown } from "lucide-react-native";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";
import {
  REWARDED_AD_CREDIT_GRANT,
  REWARDED_AD_DAILY_CAP,
} from "@/lib/aiCredits";

interface Props {
  visible: boolean;
  balance: number;
  rewardedRemainingToday: number;
  adReady: boolean;
  busy: boolean;
  error: string | null;
  onWatchAd: () => void;
  onClose: () => void;
  onOpenPremium?: () => void;
}

export default function OutOfCreditsModal({
  visible,
  balance,
  rewardedRemainingToday,
  adReady,
  busy,
  error,
  onWatchAd,
  onClose,
  onOpenPremium,
}: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const canWatch = rewardedRemainingToday >= REWARDED_AD_CREDIT_GRANT && !busy;
  const adsLeft = Math.floor(rewardedRemainingToday / REWARDED_AD_CREDIT_GRANT);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={s.overlay}>
        <TouchableOpacity
          style={s.backdrop}
          activeOpacity={1}
          disabled={busy}
          onPress={() => {
            if (!busy) onClose();
          }}
        />
        <View style={s.card}>
          <TouchableOpacity
            style={s.closeBtn}
            onPress={onClose}
            disabled={busy}
            hitSlop={12}
          >
            <X size={18} color={colors.textSecondary} strokeWidth={2} />
          </TouchableOpacity>

          <View style={s.iconWrap}>
            <Sparkles size={26} color={colors.primary} strokeWidth={1.8} />
          </View>

          <Text style={s.title}>Out of AI credits</Text>
          <Text style={s.body}>
            Watch a short ad to earn {REWARDED_AD_CREDIT_GRANT} more credits and
            continue your generation.
          </Text>

          <View style={s.statsRow}>
            <View style={s.stat}>
              <Text style={s.statValue}>{balance}</Text>
              <Text style={s.statLabel}>credits left</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.stat}>
              <Text style={s.statValue}>{adsLeft}</Text>
              <Text style={s.statLabel}>ads left today</Text>
            </View>
          </View>

          <Text style={s.capHint}>
            Up to {REWARDED_AD_DAILY_CAP} rewarded credits per day
          </Text>

          {error ? <Text style={s.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[s.primaryBtn, (!canWatch || !adReady) && s.primaryBtnDisabled]}
            onPress={onWatchAd}
            disabled={!canWatch || (!adReady && Platform.OS !== "web")}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator color={colors.black} />
            ) : (
              <>
                <Play size={16} color={colors.black} strokeWidth={2.4} fill={colors.black} />
                <Text style={s.primaryBtnTxt}>
                  {adReady || Platform.OS === "web"
                    ? `Watch ad · +${REWARDED_AD_CREDIT_GRANT} credits`
                    : "Loading ad…"}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {onOpenPremium ? (
            <TouchableOpacity
              style={s.secondaryBtn}
              onPress={onOpenPremium}
              disabled={busy}
              activeOpacity={0.8}
            >
              <Crown size={14} color={colors.primary} strokeWidth={2} />
              <Text style={s.secondaryBtnTxt}>Go Premium — unlimited AI</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity onPress={onClose} disabled={busy} style={s.cancelBtn}>
            <Text style={s.cancelTxt}>Not now</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000CC",
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 18,
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.warningSoft,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 14,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  body: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 18,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  stat: { flex: 1, alignItems: "center" },
  statValue: {
    color: colors.primary,
    fontSize: 22,
    fontWeight: "700",
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.cardBorder,
  },
  capHint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
    marginBottom: 14,
  },
  error: {
    color: colors.accent,
    fontSize: 13,
    textAlign: "center",
    marginBottom: 12,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnTxt: {
    color: colors.black,
    fontSize: 15,
    fontWeight: "700",
  },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 10,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  secondaryBtnTxt: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "600",
  },
  cancelBtn: {
    marginTop: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  cancelTxt: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
}
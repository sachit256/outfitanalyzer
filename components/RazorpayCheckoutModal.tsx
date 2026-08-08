import React, { useEffect, useMemo } from "react";
import { Modal, View, StyleSheet, ActivityIndicator, TouchableOpacity, Text } from "react-native";
import { WebView } from "react-native-webview";
import { X } from "lucide-react-native";
import type { RazorpayOpenOptions, RazorpaySuccessPayload } from "@/lib/razorpay";
import { interstitialAdService } from "@/lib/ads/InterstitialAdService";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { AppColors } from "@/shared/themes";
import { useTheme } from "@/context/ThemeContext";

type Props = {
  visible: boolean;
  options: RazorpayOpenOptions | null;
  onSuccess: (payload: RazorpaySuccessPayload) => void;
  onDismiss: () => void;
  onError: (message: string) => void;
};

function buildCheckoutHtml(options: RazorpayOpenOptions): string {
  const payload = JSON.stringify(options);
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { margin: 0; background: colors.imagePlaceholder; color: #fff; font-family: -apple-system, sans-serif;
      display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    p { opacity: 0.7; font-size: 14px; }
  </style>
</head>
<body>
  <p>Opening secure checkout…</p>
  <script>
    try {
      var options = ${payload};
      options.handler = function (response) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "success", response: response }));
      };
      options.modal = {
        ondismiss: function () {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: "dismiss" }));
        }
      };
      var rzp = new Razorpay(options);
      rzp.on("payment.failed", function (resp) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: "error",
          message: (resp.error && resp.error.description) || "Payment failed"
        }));
      });
      rzp.open();
    } catch (e) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "error", message: e.message || "Checkout error" }));
    }
  </script>
</body>
</html>`;
}

export default function RazorpayCheckoutModal({
  visible,
  options,
  onSuccess,
  onDismiss,
  onError,
}: Props) {
  const s = useThemedStyles(createsStyles);
  const { colors } = useTheme();
  const html = useMemo(
    () => (options ? buildCheckoutHtml(options) : null),
    [options],
  );

  useEffect(() => {
    interstitialAdService.setBlocked("checkout", visible);
    return () => interstitialAdService.setBlocked("checkout", false);
  }, [visible]);

  if (!visible || !html) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onDismiss}>
      <View style={s.container}>
        <TouchableOpacity style={s.closeBtn} onPress={onDismiss} activeOpacity={0.7}>
          <X size={18} color={colors.textSecondary} strokeWidth={2} />
        </TouchableOpacity>
        <WebView
          source={{ html }}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={s.loading}>
              <ActivityIndicator color={colors.primary} size="large" />
            </View>
          )}
          onMessage={(event) => {
            try {
              const msg = JSON.parse(event.nativeEvent.data);
              if (msg.type === "success" && msg.response) {
                onSuccess(msg.response as RazorpaySuccessPayload);
                return;
              }
              if (msg.type === "dismiss") {
                onDismiss();
                return;
              }
              if (msg.type === "error") {
                onError(msg.message ?? "Payment failed");
              }
            } catch {
              onError("Invalid payment response");
            }
          }}
        />
      </View>
    </Modal>
  );
}

function createsStyles(colors: AppColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 16,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
});
}
import type { ComponentType } from "react";
import { Ban, Infinity } from "lucide-react-native";

type IconProps = {
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export type PremiumPaywallFeature = {
  id: string;
  title: string;
  description: string;
  Icon: ComponentType<IconProps>;
  highlight?: boolean;
};

/** Canonical Premium benefits — only ship claims we actually deliver. */
export const PREMIUM_PAYWALL_FEATURES: PremiumPaywallFeature[] = [
  {
    id: "unlimited",
    title: "Unlimited AI generations",
    description: "Try-ons, analysis, restyles & more — no daily credit limits",
    Icon: Infinity,
    highlight: true,
  },
  {
    id: "no-ads",
    title: "No Ads",
    description: "An uninterrupted StyleSense experience, always",
    Icon: Ban,
    highlight: true,
  },
];

export const PREMIUM_PAYWALL_COPY = {
  defaultTitle: "StyleSense Premium",
  defaultSubtitle: "Unlimited AI. Zero ads.",
  cta: "Unlock Premium",
  legal: "Secure payment via Razorpay · UPI, cards & wallets",
} as const;

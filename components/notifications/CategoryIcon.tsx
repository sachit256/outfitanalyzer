import React from "react";
import { View, StyleSheet } from "react-native";
import {
  Bell, Shirt, CloudRain, Calendar, Archive, BarChart2, Tag, ShoppingBag,
  Plane, Droplets, FileText, Gift, Target, Star, TrendingUp, MessageCircle,
  Trophy, RefreshCw, PartyPopper, Sun, Lightbulb, Megaphone,
} from "lucide-react-native";
import type { NotificationCategory } from "@/lib/notifications/types";
import { CATEGORY_META } from "@/lib/notifications/categories";

const ICON_MAP: Partial<Record<NotificationCategory, React.ComponentType<{ size: number; color: string; strokeWidth?: number }>>> = {
  daily_stylist: Shirt,
  weather: CloudRain,
  calendar: Calendar,
  wardrobe: Archive,
  closet_insights: BarChart2,
  price_drop: Tag,
  shopping: ShoppingBag,
  travel: Plane,
  laundry: Droplets,
  weekly_report: FileText,
  monthly_wrapped: Gift,
  style_challenge: Target,
  celebrity: Star,
  confidence: TrendingUp,
  premium: Star,
  trend: Sun,
  muse: MessageCircle,
  milestone: Trophy,
  re_engagement: RefreshCw,
  festival: PartyPopper,
  general: Megaphone,
  system: Bell,
  style_tip: Lightbulb,
  promo: Tag,
  ai_update: RefreshCw,
  feature: Star,
};

export default function CategoryIcon({
  category,
  size = 20,
}: {
  category: NotificationCategory;
  size?: number;
}) {
  const meta = CATEGORY_META[category];
  const Icon = ICON_MAP[category] ?? Bell;
  const color = meta?.color ?? "#C9A84C";

  return (
    <View style={[s.wrap, { backgroundColor: color + "18", borderColor: color + "33" }]}>
      <Icon size={size} color={color} strokeWidth={1.8} />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});

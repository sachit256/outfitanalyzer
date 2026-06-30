import React from "react";
import { View, Text, StyleSheet } from "react-native";
import type { NotificationPriority } from "@/lib/notifications/types";

const PRIORITY_COLORS: Record<NotificationPriority, string> = {
  low: "#94A3B8",
  normal: "#C9A84C",
  high: "#F59E0B",
  urgent: "#EF4444",
};

export default function PriorityBadge({ priority }: { priority: NotificationPriority }) {
  if (priority === "normal" || priority === "low") return null;

  return (
    <View style={[s.badge, { backgroundColor: PRIORITY_COLORS[priority] + "22", borderColor: PRIORITY_COLORS[priority] + "55" }]}>
      <Text style={[s.txt, { color: PRIORITY_COLORS[priority] }]}>
        {priority === "urgent" ? "URGENT" : "IMPORTANT"}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  txt: {
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
});

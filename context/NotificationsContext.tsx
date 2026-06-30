import React, {
  createContext, useContext, useEffect, useState, useCallback, useRef,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/supabase";
import { clearUserSessionData } from "@/lib/userSession";
import { queryClient } from "@/lib/queryClient";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  normalizeCategory,
  type SmartNotification,
  type NotificationCategory,
} from "@/lib/notifications/types";
import {
  scheduleLocalNotification,
  setBadgeCount,
  syncPendingNotifications,
} from "@/lib/notifications/scheduler";
import { touchLastActive } from "@/lib/notifications/contextBuilder";

// Legacy export for backward compat
export type NotifType = NotificationCategory;
export type AppNotification = SmartNotification;

interface NotificationsCtx {
  notifications: SmartNotification[];
  unreadCount: number;
  loading: boolean;
  lastSeenAt: Date;
  refresh: () => Promise<void>;
  markAllSeen: () => Promise<void>;
  markRead: (id: string, userId: string | null) => Promise<void>;
  dismiss: (id: string) => Promise<void>;
}

const LAST_SEEN_KEY = "notif_last_seen_v1";

const NotificationsContext = createContext<NotificationsCtx>({
  notifications: [],
  unreadCount: 0,
  loading: false,
  lastSeenAt: new Date(0),
  refresh: async () => {},
  markAllSeen: async () => {},
  markRead: async () => {},
  dismiss: async () => {},
});

export function useNotifications() {
  return useContext(NotificationsContext);
}

function normalizeRow(row: Record<string, unknown>): SmartNotification {
  const n = row as unknown as SmartNotification;
  return {
    ...n,
    category: normalizeCategory(n),
    subtitle: n.subtitle ?? null,
    ai_explanation: n.ai_explanation ?? null,
    image_url: n.image_url ?? null,
    hero_gradient: n.hero_gradient ?? null,
    cta_primary: n.cta_primary ?? null,
    cta_secondary: n.cta_secondary ?? null,
    deep_link: n.deep_link ?? null,
    fingerprint: n.fingerprint ?? null,
    is_dismissed: Boolean(n.is_dismissed),
    scheduled_for: n.scheduled_for ?? null,
    delivered_at: n.delivered_at ?? null,
    expires_at: n.expires_at ?? null,
  };
}

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<SmartNotification[]>([]);
  const [lastSeenAt, setLastSeenAt] = useState<Date>(new Date(0));
  const [loading, setLoading] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const userIdRef = useRef<string | null>(null);
  const subscribedUserIdRef = useRef<string | null>(null);
  const subscribeTaskRef = useRef<Promise<void> | null>(null);

  const loadLastSeen = async (): Promise<Date> => {
    try {
      const raw = await AsyncStorage.getItem(LAST_SEEN_KEY);
      return raw ? new Date(raw) : new Date(0);
    } catch {
      return new Date(0);
    }
  };

  const saveLastSeen = async (d: Date) => {
    try { await AsyncStorage.setItem(LAST_SEEN_KEY, d.toISOString()); } catch {}
  };

  const refresh = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    userIdRef.current = user.id;

    setLoading(true);
    try {
      const [{ data }, seen] = await Promise.all([
        supabase
          .from("notifications")
          .select("*")
          .eq("is_dismissed", false)
          .order("created_at", { ascending: false })
          .limit(80),
        loadLastSeen(),
      ]);
      const rows = (data ?? []).map(normalizeRow);
      setNotifications(rows);
      setLastSeenAt(seen);
      await syncPendingNotifications(rows);
      void touchLastActive();
    } finally {
      setLoading(false);
    }
  }, []);

  const unreadCount = notifications.filter(
    n => !n.is_read && new Date(n.created_at) > lastSeenAt,
  ).length;

  useEffect(() => {
    void setBadgeCount(unreadCount);
  }, [unreadCount]);

  const markAllSeen = useCallback(async () => {
    const now = new Date();
    setLastSeenAt(now);
    await saveLastSeen(now);

    const uid = userIdRef.current;
    if (uid) {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", uid)
        .eq("is_read", false);

      setNotifications(prev =>
        prev.map(n => n.user_id === uid ? { ...n, is_read: true } : n),
      );
    }
  }, []);

  const markRead = useCallback(async (id: string, userId: string | null) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, is_read: true } : n),
    );
    if (userId !== null) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    }
  }, []);

  const dismiss = useCallback(async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    await supabase.from("notifications").update({ is_dismissed: true }).eq("id", id);
  }, []);

  const teardownChannel = useCallback(async () => {
    const ch = channelRef.current;
    channelRef.current = null;
    subscribedUserIdRef.current = null;
    if (ch) await supabase.removeChannel(ch);
  }, []);

  const subscribe = useCallback(async () => {
    const run = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      if (subscribedUserIdRef.current === user.id && channelRef.current) return;

      await teardownChannel();

      const uid = user.id;
      const ch = supabase
        .channel(`notifications:${uid}`)
        .on(
          "postgres_changes" as any,
          { event: "INSERT", schema: "public", table: "notifications" },
          (payload: any) => {
            const notif = normalizeRow(payload.new);
            if (notif.user_id !== null && notif.user_id !== uid) return;
            if (notif.is_dismissed) return;
            setNotifications(prev => [notif, ...prev]);
            void scheduleLocalNotification(notif);
          },
        )
        .on(
          "postgres_changes" as any,
          { event: "UPDATE", schema: "public", table: "notifications" },
          (payload: any) => {
            const notif = normalizeRow(payload.new);
            if (notif.user_id !== uid) return;
            if (notif.is_dismissed) {
              setNotifications(prev => prev.filter(n => n.id !== notif.id));
            } else {
              setNotifications(prev =>
                prev.map(n => (n.id === notif.id ? notif : n)),
              );
            }
          },
        )
        .subscribe();

      channelRef.current = ch;
      subscribedUserIdRef.current = uid;
    };

    const prev = subscribeTaskRef.current;
    const task = (prev ? prev.then(run, run) : run()).catch(() => {});
    subscribeTaskRef.current = task;
    await task;
  }, [teardownChannel]);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      await refresh();
      if (active) await subscribe();
    };
    void bootstrap();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        void refresh().then(() => { if (active) return subscribe(); });
      }
      if (event === "SIGNED_OUT") {
        void clearUserSessionData();
        queryClient.clear();
        setNotifications([]);
        setLastSeenAt(new Date(0));
        userIdRef.current = null;
        void teardownChannel();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      void teardownChannel();
    };
  }, [refresh, subscribe, teardownChannel]);

  return (
    <NotificationsContext.Provider
      value={{ notifications, unreadCount, loading, lastSeenAt, refresh, markAllSeen, markRead, dismiss }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}
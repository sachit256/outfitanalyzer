import React, {
    createContext, useContext, useEffect, useState, useCallback, useRef,
  } from "react";
  import AsyncStorage from "@react-native-async-storage/async-storage";
  import { supabase } from "@/supabase";
  import { clearUserSessionData } from "@/lib/userSession";
  import { queryClient } from "@/lib/queryClient";
  import type { RealtimeChannel } from "@supabase/supabase-js";
  
  // ── Types ─────────────────────────────────────────────────────────────────────
  
  export type NotifType = "system" | "style_tip" | "promo" | "ai_update" | "feature";
  
  export interface AppNotification {
    id:         string;
    user_id:    string | null;
    title:      string;
    body:       string;
    type:       NotifType;
    is_read:    boolean;
    data:       Record<string, any> | null;
    created_at: string;
  }
  
  interface NotificationsCtx {
    notifications: AppNotification[];
    unreadCount:   number;
    loading:       boolean;
    lastSeenAt:    Date;
    refresh:       () => Promise<void>;
    markAllSeen:   () => Promise<void>;
    markRead:      (id: string, userId: string | null) => Promise<void>;
  }
  
  // ── Storage key ───────────────────────────────────────────────────────────────
  
  const LAST_SEEN_KEY = "notif_last_seen_v1";
  
  // ── Context ───────────────────────────────────────────────────────────────────
  
  const NotificationsContext = createContext<NotificationsCtx>({
    notifications: [],
    unreadCount:   0,
    loading:       false,
    lastSeenAt:    new Date(0),
    refresh:       async () => {},
    markAllSeen:   async () => {},
    markRead:      async () => {},
  });
  
  export function useNotifications() {
    return useContext(NotificationsContext);
  }
  
  // ── Provider ──────────────────────────────────────────────────────────────────
  
  export function NotificationsProvider({ children }: { children: React.ReactNode }) {
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [lastSeenAt,    setLastSeenAt]    = useState<Date>(new Date(0));
    const [loading,       setLoading]       = useState(false);
  
    const channelRef = useRef<RealtimeChannel | null>(null);
    const userIdRef = useRef<string | null>(null);
    const subscribedUserIdRef = useRef<string | null>(null);
    const subscribeTaskRef = useRef<Promise<void> | null>(null);
  
    // ── Load lastSeenAt from storage ──────────────────────────────────────────
  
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
  
    // ── Fetch notifications ───────────────────────────────────────────────────
  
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
            .order("created_at", { ascending: false })
            .limit(60),
          loadLastSeen(),
        ]);
        setNotifications(data ?? []);
        setLastSeenAt(seen);
      } finally {
        setLoading(false);
      }
    }, []);
  
    // ── Computed unread count (new since last seen) ───────────────────────────
  
    const unreadCount = notifications.filter(
      n => new Date(n.created_at) > lastSeenAt
    ).length;
  
    // ── Mark all seen (clears badge) ─────────────────────────────────────────
  
    const markAllSeen = useCallback(async () => {
      const now = new Date();
      setLastSeenAt(now);
      await saveLastSeen(now);
  
      // Also persist is_read for personal notifications in DB
      const uid = userIdRef.current;
      if (uid) {
        await supabase
          .from("notifications")
          .update({ is_read: true })
          .eq("user_id", uid)
          .eq("is_read", false);
  
        setNotifications(prev =>
          prev.map(n => n.user_id === uid ? { ...n, is_read: true } : n)
        );
      }
    }, []);
  
    // ── Mark individual read ─────────────────────────────────────────────────
  
    const markRead = useCallback(async (id: string, userId: string | null) => {
      setNotifications(prev =>
        prev.map(n => n.id === id ? { ...n, is_read: true } : n)
      );
      if (userId !== null) {
        await supabase
          .from("notifications")
          .update({ is_read: true })
          .eq("id", id);
      }
    }, []);
  
    // ── Realtime subscription ────────────────────────────────────────────────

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
              const notif = payload.new as AppNotification;
              if (notif.user_id !== null && notif.user_id !== uid) return;
              setNotifications(prev => [notif, ...prev]);
            },
          )
          .on(
            "postgres_changes" as any,
            { event: "UPDATE", schema: "public", table: "notifications" },
            (payload: any) => {
              const notif = payload.new as AppNotification;
              if (notif.user_id !== uid) return;
              setNotifications(prev =>
                prev.map(n => (n.id === notif.id ? notif : n)),
              );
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
  
    // ── Bootstrap ────────────────────────────────────────────────────────────
  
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
        value={{ notifications, unreadCount, loading, lastSeenAt, refresh, markAllSeen, markRead }}
      >
        {children}
      </NotificationsContext.Provider>
    );
  }
  
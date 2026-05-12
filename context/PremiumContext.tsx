import React, {
    createContext, useContext, useEffect, useState, useCallback,
  } from "react";
  import { supabase } from "@/supabase";
  
  interface PremiumCtx {
    isPremium:       boolean;
    loading:         boolean;
    refresh:         () => Promise<void>;
    activatePremium: () => Promise<void>;
  }
  
  const PremiumContext = createContext<PremiumCtx>({
    isPremium:       false,
    loading:         true,
    refresh:         async () => {},
    activatePremium: async () => {},
  });
  
  export function usePremium() {
    return useContext(PremiumContext);
  }
  
  export function PremiumProvider({ children }: { children: React.ReactNode }) {
    const [isPremium, setIsPremium] = useState(false);
    const [loading,   setLoading]   = useState(true);
  
    const refresh = useCallback(async () => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        setIsPremium(user?.user_metadata?.is_premium === true);
      } finally {
        setLoading(false);
      }
    }, []);
  
    const activatePremium = useCallback(async () => {
      const { error } = await supabase.auth.updateUser({
        data: { is_premium: true, premium_since: new Date().toISOString() },
      });
      if (!error) setIsPremium(true);
    }, []);
  
    useEffect(() => {
      refresh();
  
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN")  refresh();
        if (event === "SIGNED_OUT") { setIsPremium(false); setLoading(false); }
      });
  
      return () => subscription.unsubscribe();
    }, []);
  
    return (
      <PremiumContext.Provider value={{ isPremium, loading, refresh, activatePremium }}>
        {children}
      </PremiumContext.Provider>
    );
  }
  
import React, { createContext, useContext, useCallback, useRef, useState } from "react";

interface MuseContextValue {
  openMuse: (initialMessage?: string) => void;
  initialMessage: string | null;
  clearInitialMessage: () => void;
  registerOpener: (fn: (msg?: string) => void) => void;
}

const MuseContext = createContext<MuseContextValue>({
  openMuse: () => {},
  initialMessage: null,
  clearInitialMessage: () => {},
  registerOpener: () => {},
});

export function MuseProvider({ children }: { children: React.ReactNode }) {
  const openerRef = useRef<((msg?: string) => void) | null>(null);
  const [initialMessage, setInitialMessage] = useState<string | null>(null);

  const registerOpener = useCallback((fn: (msg?: string) => void) => {
    openerRef.current = fn;
  }, []);

  const openMuse = useCallback((msg?: string) => {
    if (msg) setInitialMessage(msg);
    openerRef.current?.(msg);
  }, []);

  const clearInitialMessage = useCallback(() => setInitialMessage(null), []);

  return (
    <MuseContext.Provider value={{ openMuse, initialMessage, clearInitialMessage, registerOpener }}>
      {children}
    </MuseContext.Provider>
  );
}

export function useMuse() {
  return useContext(MuseContext);
}

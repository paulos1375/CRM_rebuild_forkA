"use client";

import { createContext, useContext } from "react";

const LogosEnabledContext = createContext(false);

/** Says whether the app has a logo service key (the key itself stays on the server). Without one only letters are shown. */
export function LogoProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  return <LogosEnabledContext.Provider value={enabled}>{children}</LogosEnabledContext.Provider>;
}

export function useLogosEnabled(): boolean {
  return useContext(LogosEnabledContext);
}

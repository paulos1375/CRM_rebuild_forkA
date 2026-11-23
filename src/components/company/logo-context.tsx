"use client";

import { createContext, useContext } from "react";

const LogoTokenContext = createContext<string | null>(null);

/** Hands the Logo.dev publishable key, read on the server, to every logo on the page. Null means no key: only fallbacks are shown. */
export function LogoProvider({ token, children }: { token: string | null; children: React.ReactNode }) {
  return <LogoTokenContext.Provider value={token}>{children}</LogoTokenContext.Provider>;
}

export function useLogoToken(): string | null {
  return useContext(LogoTokenContext);
}

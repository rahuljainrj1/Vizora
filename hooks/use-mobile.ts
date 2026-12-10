"use client";

import { useCallback, useSyncExternalStore } from "react";

// Keep the workspace query aligned with app/desktop.css and app/mobile.css.
export const WORKSPACE_DRAWER_QUERY = "(width < 1025px)";
const legacyMobileQuery = "(width < 768px)";

export function useIsMobile(query = legacyMobileQuery) {
  const subscribe = useCallback((listener: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

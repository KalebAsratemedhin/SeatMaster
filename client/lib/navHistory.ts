"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Remembers whether the user has moved between pages inside the app in this tab,
 * so a "Back" button can use history when it leads somewhere in SeatMaster and a
 * sensible fallback when the page was opened directly (e.g. from an email link).
 */
let previousPath: string | null = null;
let navigatedInApp = false;

export function hasInAppHistory() {
  return navigatedInApp;
}

/** Mount once near the root. */
export function NavigationTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (previousPath !== null && previousPath !== pathname) navigatedInApp = true;
    previousPath = pathname;
  }, [pathname]);
  return null;
}

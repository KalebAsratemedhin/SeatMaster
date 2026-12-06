"use client";

import { EventsBrowser } from "@/components/events/events-browser";

/** Signed-in events page (inside the app shell). */
export function DiscoverContent() {
  return (
    <EventsBrowser signedIn />
  );
}

export function DiscoverFallback() {
  return null;
}

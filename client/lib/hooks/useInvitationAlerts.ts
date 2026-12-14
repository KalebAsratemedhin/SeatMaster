"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { useGetMyInvitationsQuery } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";

const KEY_PREFIX = "seatmaster:invitations-seen:";
const CHANGED = "seatmaster:invitations-seen-changed";

function readSeen(userId: string): string {
  try {
    return localStorage.getItem(KEY_PREFIX + userId) ?? "";
  } catch {
    return "";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange); // other tabs
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export type InvitationAlerts = {
  /** Upcoming invitations the user still has to answer. */
  awaiting: number;
  /** Of those, how many arrived since the user last opened the Invitations page. */
  unseen: number;
};

/**
 * Counts for the Invitations nav item. "Seen" is the newest invitation's created_at
 * (server time) when the user last had the Invitations page open, kept per user in
 * localStorage, so it survives reloads and syncs across tabs.
 *
 * Call once, in the app shell: it also marks invitations seen while that page is open.
 * Shares the Invitations page's cached request, which the live user socket refreshes.
 */
export function useInvitationAlerts(): InvitationAlerts {
  const token = useSelector((s: RootState) => s.auth.token);
  const userId = useSelector((s: RootState) => s.auth.user?.id) ?? "";
  const pathname = usePathname() ?? "";
  const { data } = useGetMyInvitationsQuery({ limit: 100, offset: 0 }, { skip: !token });

  const getSnapshot = useCallback(() => (userId ? readSeen(userId) : ""), [userId]);
  const seen = useSyncExternalStore(subscribe, getSnapshot, () => "");

  const items = data?.items ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const pending = items.filter(
    (i) => i.invite.status === "pending" && (!i.event.event_date || i.event.event_date >= today)
  );
  const isNew = (createdAt: string) => !seen || Date.parse(createdAt) > Date.parse(seen);
  const unseen = pending.filter((i) => isNew(i.invite.created_at)).length;

  // While the Invitations page is open, everything on it counts as seen, including
  // invitations that arrive live while the user is looking at it.
  const onInvitationsPage = pathname === "/invitations" || pathname.startsWith("/invitations/");
  const newest = items.reduce((max, i) => (i.invite.created_at > max ? i.invite.created_at : max), "");
  useEffect(() => {
    if (!onInvitationsPage || !userId || !newest) return;
    if (seen && Date.parse(newest) <= Date.parse(seen)) return;
    try {
      localStorage.setItem(KEY_PREFIX + userId, newest);
      window.dispatchEvent(new Event(CHANGED));
    } catch {
      /* ignore */
    }
  }, [onInvitationsPage, userId, newest, seen]);

  return { awaiting: pending.length, unseen };
}

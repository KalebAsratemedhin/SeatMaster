"use client";

import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { eventsApi } from "@/lib/api/eventsApi";
import { dashboardApi } from "@/lib/api/dashboardApi";
import { openLiveSocket, wsBase } from "@/lib/hooks/liveSocket";

/**
 * Keeps the signed-in user's own data live, on every page: today, their invitations
 * (new invites, their own replies from other tabs, and edits to or deletion of events
 * they're invited to), wherever they're listed.
 * Mount once, in the app shell.
 */
export function useUserLiveUpdates(token: string | null | undefined) {
  const dispatch = useDispatch();

  useEffect(() => {
    if (!token) return;
    // The Invitations page, guest dashboard and Events page share the invitations request;
    // the Dashboard's "Your invitations" section comes from its own endpoint.
    const refetchInvitations = () => {
      dispatch(eventsApi.util.invalidateTags(["Invitations"]));
      dispatch(dashboardApi.util.invalidateTags(["Dashboard"]));
    };
    const live = openLiveSocket({
      url: `${wsBase}/api/v1/ws/me?token=${encodeURIComponent(token)}`,
      onOpen: (reconnected) => {
        if (reconnected) refetchInvitations();
      },
      onMessage: (msg) => {
        if ((msg as { type?: string })?.type === "invitations") refetchInvitations();
      },
    });
    return () => live.stop();
  }, [token, dispatch]);
}

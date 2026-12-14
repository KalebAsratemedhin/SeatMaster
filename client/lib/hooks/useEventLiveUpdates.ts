"use client";

import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { eventsApi } from "@/lib/api/eventsApi";
import { commentsApi } from "@/lib/api/commentsApi";
import { chatApi } from "@/lib/api/chatApi";
import { openLiveSocket, wsBase } from "@/lib/hooks/liveSocket";

type Kind = "seating" | "guests" | "comments" | "chat";
const KINDS: Kind[] = ["seating", "guests", "comments", "chat"];

/**
 * Keeps an event's seating and comments (and, for the host, its guest list, stats and
 * chat conversations) live.
 *
 * The server only sends "something changed" signals; we refetch through the normal
 * API so access rules stay in one place. After a reconnect we refetch everything, in
 * case a signal was missed while offline. Works without a token for public events.
 */
export function useEventLiveUpdates(eventId: string | null | undefined, token: string | null | undefined) {
  const dispatch = useDispatch();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!eventId) return;

    const refetch = (kinds: Kind[]) => {
      for (const kind of kinds) {
        if (kind === "seating") dispatch(eventsApi.util.invalidateTags([{ type: "EventSeating", id: eventId }]));
        if (kind === "guests") dispatch(eventsApi.util.invalidateTags([{ type: "EventGuests", id: eventId }]));
        if (kind === "comments") dispatch(commentsApi.util.invalidateTags([{ type: "EventComments", id: eventId }]));
        if (kind === "chat") dispatch(chatApi.util.invalidateTags([{ type: "ChatThreads", id: eventId }]));
      }
    };

    const q = token ? `?token=${encodeURIComponent(token)}` : "";
    const live = openLiveSocket({
      url: `${wsBase}/api/v1/ws/events/${eventId}${q}`,
      onStatus: setConnected,
      onOpen: (reconnected) => {
        if (reconnected) refetch(KINDS);
      },
      onMessage: (msg) => {
        const type = (msg as { type?: string })?.type;
        if (KINDS.includes(type as Kind)) refetch([type as Kind]);
      },
    });

    return () => {
      live.stop();
      setConnected(false);
    };
  }, [eventId, token, dispatch]);

  return { connected };
}

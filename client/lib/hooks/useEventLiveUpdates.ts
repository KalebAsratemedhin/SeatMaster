"use client";

import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { eventsApi } from "@/lib/api/eventsApi";

const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/$/, "");
const wsBase = apiBase.replace(/^http/, "ws");

const MAX_BACKOFF_MS = 30_000;

/**
 * Keeps an event's seating (and, for the host, its guest list and stats) live.
 *
 * The server only sends "seating" / "guests" signals; we refetch through the normal
 * API so access rules stay in one place. After a reconnect we refetch both, in case
 * a signal was missed while offline. Works without a token for public events.
 */
export function useEventLiveUpdates(eventId: string | null | undefined, token: string | null | undefined) {
  const dispatch = useDispatch();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    let ws: WebSocket | null = null;
    let retry: number | undefined;
    let attempt = 0;
    let stopped = false;
    let hadConnection = false;

    const refetch = (kinds: ("seating" | "guests")[]) => {
      dispatch(
        eventsApi.util.invalidateTags(
          kinds.map((k) => ({ type: k === "seating" ? ("EventSeating" as const) : ("EventGuests" as const), id: eventId }))
        )
      );
    };

    const connect = () => {
      const q = token ? `?token=${encodeURIComponent(token)}` : "";
      ws = new WebSocket(`${wsBase}/api/v1/ws/events/${eventId}${q}`);
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        if (hadConnection) refetch(["seating", "guests"]);
        hadConnection = true;
      };
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data) as { type?: string };
          if (msg.type === "seating" || msg.type === "guests") refetch([msg.type]);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (stopped) return;
        // Exponential backoff with jitter; resets once connected.
        const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
        attempt++;
        retry = window.setTimeout(connect, delay);
      };
    };

    // Reconnect right away when the tab comes back, instead of waiting out a backoff.
    const onVisible = () => {
      if (document.visibilityState !== "visible" || stopped) return;
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        window.clearTimeout(retry);
        attempt = 0;
        connect();
      }
    };

    connect();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      ws?.close();
      setConnected(false);
    };
  }, [eventId, token, dispatch]);

  return { connected };
}

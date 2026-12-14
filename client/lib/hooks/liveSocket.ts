"use client";

const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080").replace(/\/$/, "");
export const wsBase = apiBase.replace(/^http/, "ws");

const MAX_BACKOFF_MS = 30_000;

type LiveSocketOptions = {
  url: string;
  onOpen?: (reconnected: boolean) => void;
  onMessage?: (data: unknown) => void;
  onStatus?: (connected: boolean) => void;
};

/**
 * A WebSocket that reconnects with exponential backoff (with jitter), and right away
 * when the tab becomes visible again. `onOpen(true)` tells the caller it reconnected,
 * so it can refetch anything it may have missed. Returns a stop function and a getter
 * for the current socket (for sending).
 */
export function openLiveSocket({ url, onOpen, onMessage, onStatus }: LiveSocketOptions) {
  let ws: WebSocket | null = null;
  let retry: number | undefined;
  let attempt = 0;
  let stopped = false;
  let hadConnection = false;

  const connect = () => {
    ws = new WebSocket(url);
    ws.onopen = () => {
      attempt = 0;
      onStatus?.(true);
      onOpen?.(hadConnection);
      hadConnection = true;
    };
    ws.onmessage = (e) => {
      try {
        onMessage?.(JSON.parse(e.data));
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      onStatus?.(false);
      if (stopped) return;
      const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
      attempt++;
      retry = window.setTimeout(connect, delay);
    };
  };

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

  return {
    stop() {
      stopped = true;
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", onVisible);
      ws?.close();
    },
    socket: () => ws,
  };
}

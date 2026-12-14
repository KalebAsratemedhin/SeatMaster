"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { chatApi, useSendMessageMutation } from "@/lib/api/chatApi";
import { openLiveSocket, wsBase } from "@/lib/hooks/liveSocket";

export type ChatMessageWS = {
  type: string;
  id: string;
  thread_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

/**
 * Live 1:1 chat for one thread. Reconnects on its own; after a reconnect it refetches
 * the thread so messages sent while offline show up. When the socket is down,
 * `sendMessage` falls back to the REST endpoint (the server broadcasts those too),
 * so a message is never silently dropped.
 */
export function useChatWebSocket(eventId: string | null, threadId: string | null, token: string | null) {
  const dispatch = useDispatch();
  const [sendRest] = useSendMessageMutation();
  // Messages are kept per thread so switching threads never shows another thread's messages.
  const [received, setReceived] = useState<{ threadId: string | null; items: ChatMessageWS[] }>({
    threadId: null,
    items: [],
  });
  const [connectedThread, setConnectedThread] = useState<string | null>(null);
  const socketRef = useRef<(() => WebSocket | null) | null>(null);

  useEffect(() => {
    if (!threadId || !token) return;
    const live = openLiveSocket({
      url: `${wsBase}/api/v1/ws/chat/threads/${threadId}?token=${encodeURIComponent(token)}`,
      onStatus: (ok) => setConnectedThread(ok ? threadId : null),
      onOpen: (reconnected) => {
        if (reconnected) dispatch(chatApi.util.invalidateTags([{ type: "ChatMessages", id: threadId }]));
      },
      onMessage: (data) => {
        const msg = data as ChatMessageWS;
        if (msg?.type !== "message" || !msg.id || msg.thread_id !== threadId) return;
        setReceived((prev) => {
          const items = prev.threadId === threadId ? prev.items : [];
          if (items.some((m) => m.id === msg.id)) return prev;
          return { threadId, items: [...items, msg] };
        });
      },
    });
    socketRef.current = live.socket;
    return () => {
      live.stop();
      socketRef.current = null;
      setConnectedThread(null);
    };
  }, [threadId, token, dispatch]);

  /** Resolves true once the message was handed to the server. */
  const sendMessage = useCallback(
    async (body: string): Promise<boolean> => {
      const text = body.trim();
      if (!text || !threadId) return false;
      const ws = socketRef.current?.();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "message", body: text }));
        return true;
      }
      if (!eventId) return false;
      try {
        await sendRest({ eventId, threadId, body: text }).unwrap();
        return true;
      } catch {
        return false;
      }
    },
    [eventId, threadId, sendRest]
  );

  const active = Boolean(threadId && token);
  return {
    messages: active && received.threadId === threadId ? received.items : [],
    connected: active && connectedThread === threadId,
    sendMessage,
  };
}

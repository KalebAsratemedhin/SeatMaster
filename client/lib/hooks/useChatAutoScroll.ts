"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const NEAR_BOTTOM_PX = 120;

/**
 * Keeps a chat's scroll container at the newest message (the bottom):
 * - jumps to the bottom when a conversation opens (`conversationKey` changes, or its
 *   first messages load);
 * - follows new messages only if the reader was already near the bottom, or the newest
 *   message is their own, so reading older messages isn't interrupted.
 */
export function useChatAutoScroll(
  ref: RefObject<HTMLElement | null>,
  conversationKey: string | null,
  messages: { id: string; sender_id: string }[],
  myId: string | undefined
) {
  const nearBottom = useRef(true);
  const openedKey = useRef<string | null>(null);
  const lastId = messages[messages.length - 1]?.id;
  const lastIsMine = !!myId && messages[messages.length - 1]?.sender_id === myId;

  // Track whether the reader is near the bottom.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [ref, conversationKey]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !lastId) return;
    const justOpened = openedKey.current !== conversationKey;
    if (justOpened || nearBottom.current || lastIsMine) {
      el.scrollTop = el.scrollHeight;
      nearBottom.current = true;
      openedKey.current = conversationKey;
    }
  }, [ref, conversationKey, lastId, lastIsMine]);
}

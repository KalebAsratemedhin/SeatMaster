"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import {
  useGetEventQuery,
  useGetInvitationCardQuery,
  useGetMyInvitationsQuery,
} from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { InvitationScrollOpener, scrollParent } from "@/components/events/invitation-reveal";
import { EventGuestRsvpForm } from "@/components/events/event-guest-rsvp-form";
import { EventGuestComments } from "@/components/events/event-guest-comments";
import { EventGuestChat } from "@/components/events/event-guest-chat";
import { ArrowUp, Calendar, Clock, Loader2, MapPin } from "lucide-react";
import { useListCommentsQuery } from "@/lib/api/commentsApi";
import { formatEventDateLong, formatEventTimeRange } from "@/lib/eventDateTime";
import { WhenWhereCard, eventCountdown } from "@/components/events/event-organizer-overview";
import { SceneBackdrop } from "@/components/events/invitation-scene";
import { useEventLiveUpdates } from "@/lib/hooks/useEventLiveUpdates";
import { parseCardDocument } from "@/lib/invitationCardDocument";
import { isDefaultScene, parseScene, sceneIsDark } from "@/lib/invitationScene";
import { cn } from "@/lib/utils";

export type GuestTab = "rsvp" | "comments" | "chat";

function GuestExperienceInner({ eventId }: { eventId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useSelector((s: RootState) => s.auth.token);
  const userId = useSelector((s: RootState) => s.auth.user?.id);

  const tabParam = searchParams.get("tab");
  const guestTab: GuestTab = tabParam === "comments" || tabParam === "chat" ? tabParam : "rsvp";
  // Links straight to a tab (e.g. from an email or notification) skip the opener.
  const deepLinked = tabParam === "rsvp" || tabParam === "comments" || tabParam === "chat" || searchParams.get("continue") === "1";

  const pageRef = useRef<HTMLDivElement>(null);
  const replyRef = useRef<HTMLDivElement>(null);

  const { data: event, isLoading: eventLoading, error: eventError } = useGetEventQuery(eventId, {
    skip: !eventId,
  });
  const { data: card, isLoading: cardLoading, error: cardError } = useGetInvitationCardQuery(
    eventId,
    { skip: !eventId }
  );
  const { data: invitationsData, isLoading: invLoading } = useGetMyInvitationsQuery(
    { limit: 100, offset: 0 },
    { skip: !token }
  );

  const { data: commentsData } = useListCommentsQuery({ eventId, limit: 50, offset: 0 }, { skip: !eventId });
  const commentCount = commentsData?.total ?? 0;

  const isInvited = Boolean(invitationsData?.items?.some((inv) => inv.event.id === eventId));
  // The host previews their own invitation here, even when the event is private.
  const isOwner = Boolean(userId && event && event.owner_id === userId);
  const loading = eventLoading || cardLoading || (!!token && invLoading);
  const eventErrorStatus =
    eventError && typeof eventError === "object" && "status" in eventError
      ? (eventError as { status?: number }).status
      : undefined;
  const needsAuthForPrivate = eventErrorStatus === 403;
  const isForbidden =
    !!token && !invLoading && !eventLoading && !!event && event.visibility !== "public" && !isInvited && !isOwner;

  // Live seat availability while the guest is picking. Only once we know they can see the event,
  // so a refused handshake doesn't keep retrying.
  const canFollowLive = !!event && (event.visibility === "public" || isInvited || isOwner);
  useEventLiveUpdates(canFollowLive ? eventId : null, token);

  const setTab = (tab: GuestTab) => {
    router.replace(`/invite/${eventId}?tab=${tab}`, { scroll: false });
  };

  const scrollToReply = (behavior: ScrollBehavior = "smooth") => {
    const el = replyRef.current;
    if (!el) return;
    const scroller = scrollParent(el);
    if (scroller) {
      const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top, behavior });
    } else {
      el.scrollIntoView({ behavior, block: "start" });
    }
  };

  const scrollToCard = () => {
    const scroller = scrollParent(pageRef.current);
    if (scroller) scroller.scrollTo({ top: 0, behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Deep links land on the reply section once the page has laid out.
  const ready = !loading && !!event;

  // Size of the scrolling area, so the backdrop can stay pinned behind the whole page.
  const [view, setView] = useState<{ h: number; pad: number } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const measure = () => {
      const sc = scrollParent(pageRef.current);
      setView({
        h: sc?.clientHeight ?? window.innerHeight,
        pad: sc ? parseFloat(getComputedStyle(sc).paddingTop) || 0 : 0,
      });
    };
    const id = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", measure);
    };
  }, [ready]);
  useEffect(() => {
    if (!ready || !deepLinked) return;
    const jump = () => {
      const el = replyRef.current;
      if (!el) return;
      const scroller = scrollParent(el);
      if (scroller) scroller.scrollTop = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      else el.scrollIntoView({ block: "start" });
    };
    // The opener sizes itself after its first measure; jump again once it has settled.
    const id = requestAnimationFrame(jump);
    const late = window.setTimeout(jump, 250);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(late);
    };
    // Only on arrival; switching tabs later must not jump the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (needsAuthForPrivate) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <p className="text-muted-foreground">
          This event is private. Sign in with the invited account to continue.
        </p>
        <Button asChild>
          <Link href={`/auth?mode=signin&redirect=${encodeURIComponent(`/invite/${eventId}`)}`}>
            Sign in
          </Link>
        </Button>
      </div>
    );
  }

  if (eventError || !event) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <p className="text-muted-foreground">
          This invitation is not available. It may be private or the event was removed.
        </p>
        <Button asChild variant="outline">
          <Link href="/discover">Browse events</Link>
        </Button>
      </div>
    );
  }

  if (isForbidden) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
        <p className="text-destructive">You don&apos;t have an invitation to this event.</p>
        <Button asChild variant="outline">
          <Link href="/invitations">Your invitations</Link>
        </Button>
      </div>
    );
  }

  const cardData = cardError ? null : card;
  const countdown = eventCountdown(event.event_date);
  const scene = parseScene(parseCardDocument(cardData?.document)?.scene);
  const backdrop = scene && !isDefaultScene(scene) ? scene : null;

  return (
    // Full bleed (over the shell's padding) so the backdrop reaches every edge.
    <div ref={pageRef} className="relative isolate -mx-3 -my-4 lg:-mx-4 lg:-my-5">
      {backdrop && view && (
        <div
          className="pointer-events-none sticky -z-10"
          style={{ top: -view.pad, height: view.h + 2 * view.pad, marginBottom: -(view.h + 2 * view.pad) }}
        >
          <SceneBackdrop scene={backdrop} />
        </div>
      )}

      <InvitationScrollOpener event={event} card={cardData} onReplyClick={() => scrollToReply()} onDark={sceneIsDark(backdrop)} />

      {/* Reply section: reached by scrolling past the card */}
      <div className="px-3 pb-4 lg:px-4 lg:pb-5">
      <div
        ref={replyRef}
        id="reply"
        className={cn(
          "mx-auto grid min-h-[calc(100svh-5rem)] w-full max-w-6xl content-start gap-x-12 gap-y-8 px-1 pb-4 pt-8 sm:px-2 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-4",
          // On a backdrop, the reply sits on a solid paper panel so it stays readable. It uses the
          // same surface as the sticky tab bar and reply bar inside it, so those blend in seamlessly.
          backdrop && "rounded-3xl bg-[var(--surface-warm)] px-4 pb-8 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.5)] sm:px-6 lg:px-10 lg:pt-10"
        )}
      >
        {/* When & where, plus a way back to the card: stays in view on large screens */}
        <div className="hidden flex-col gap-6 self-start lg:sticky lg:top-6 lg:flex">
        <button
          type="button"
          onClick={scrollToCard}
          className="hidden items-center gap-1.5 self-start text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 hover:decoration-[3px] lg:inline-flex dark:text-white"
        >
          <ArrowUp className="size-4" />
          See the card again
        </button>
          <WhenWhereCard event={event} />
        </div>

        {/* Main */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-semibold uppercase tracking-[0.2em] text-[var(--brand-amber)]">
              {event.event_type || "Invitation"}
            </span>
            {countdown && (
              <span className="rounded-full bg-[var(--brand-amber-light)] px-2 py-0.5 font-semibold text-[var(--brand-amber)]">
                {countdown}
              </span>
            )}
          </div>
          <h1 className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-[var(--brand-navy)] dark:text-white md:text-[2.4rem]">
            {event.name}
          </h1>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
            {event.event_date && (
              <span className="inline-flex items-center gap-2">
                <Calendar className="size-4 text-slate-400" />
                {formatEventDateLong(event.event_date)}
              </span>
            )}
            {event.start_time && (
              <span className="inline-flex items-center gap-2">
                <Clock className="size-4 text-slate-400" />
                {formatEventTimeRange(event.start_time, event.end_time)}
              </span>
            )}
            {event.location && (
              <span className="inline-flex items-center gap-2">
                <MapPin className="size-4 text-slate-400" />
                {event.location}
              </span>
            )}
          </div>
          {event.message && (
            <blockquote className="mt-5 max-w-2xl border-l-2 border-[var(--brand-amber)] pl-4 font-display text-lg italic leading-relaxed text-slate-600 dark:text-slate-300">
              {event.message}
            </blockquote>
          )}

          <div className="sticky top-0 z-20 mt-8 bg-[var(--surface-warm)]">
            <div className="flex gap-7 overflow-x-auto border-b border-slate-200 dark:border-slate-800" role="tablist">
              {(
                [
                  ["rsvp", "Reply", undefined],
                  ["comments", "Comments", commentCount || undefined],
                  ["chat", "Message the host", undefined],
                ] as const
              ).map(([tab, label, count]) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={guestTab === tab}
                  onClick={() => setTab(tab)}
                  className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 pb-3 pt-1 text-[15px] font-semibold transition-colors ${
                    guestTab === tab
                      ? "border-[var(--brand-navy)] text-[var(--brand-navy)] dark:border-white dark:text-white"
                      : "border-transparent text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white"
                  }`}
                >
                  {label}
                  {count !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums ${
                        guestTab === tab
                          ? "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-7">
            {/* RSVP stays mounted (hidden) so going back to the card does not reset the form. */}
            <div className={guestTab === "rsvp" ? undefined : "hidden"}>
              <EventGuestRsvpForm event={event} />
            </div>
            {guestTab === "comments" && <EventGuestComments eventId={eventId} />}
            {guestTab === "chat" && <EventGuestChat eventId={eventId} />}
          </div>
        </section>

        {/* When & where — below the reply on small screens */}
        <div className="lg:hidden">
          <WhenWhereCard event={event} />
        </div>
      </div>
      </div>
    </div>
  );
}

export function EventGuestExperience({ eventId }: { eventId: string }) {
  return (
    <div className="text-slate-800 dark:text-white">
      <Suspense
        fallback={
          <div className="flex min-h-[40vh] items-center justify-center">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        }
      >
        <GuestExperienceInner eventId={eventId} />
      </Suspense>
    </div>
  );
}

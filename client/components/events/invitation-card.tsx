"use client";

import Link from "next/link";
import type { InvitationWithEventResponse } from "@/lib/api/eventsApi";
import { formatEventDate } from "@/lib/eventDateTime";
import { InvitationCardThumb } from "@/components/events/invitation-card-thumb";
import { eventCountdown, guestReply, REPLY_STYLE } from "@/components/events/event-organizer-overview";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";

type InvitationCardProps = {
  invitation: InvitationWithEventResponse;
  /** Muted look for events that already happened. */
  past?: boolean;
};

function dateParts(isoDate: string | null | undefined) {
  if (!isoDate) return { day: "—", month: "—" };
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return { day: "—", month: "—" };
  return {
    day: d.toLocaleDateString(undefined, { day: "2-digit" }),
    month: d.toLocaleDateString(undefined, { month: "short" }).toUpperCase(),
  };
}

function MiniFallback({ day, month }: { day: string; month: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--brand-navy)] text-white">
      <span className="text-[9px] font-semibold tracking-[0.15em] opacity-70">{month}</span>
      <span className="font-display text-2xl leading-none tabular-nums">{day}</span>
    </div>
  );
}

/** An invitation in a list: card thumbnail, reply status, when/where, and the next step. */
export function InvitationCard({ invitation, past = false }: InvitationCardProps) {
  const { event, invite } = invitation;
  const reply = guestReply(invite.status);
  const style = REPLY_STYLE[reply];
  const { day, month } = dateParts(event.event_date);
  const countdown = !past ? eventCountdown(event.event_date) : null;
  const cta = past ? "View" : reply === "awaiting" ? "Reply" : "View or change";

  return (
    <Link
      href={`/invite/${event.id}${!past && reply === "awaiting" ? "?tab=rsvp" : ""}`}
      className={`group flex gap-4 rounded-2xl border border-slate-200 bg-white p-3 transition duration-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-slate-600 ${
        past ? "opacity-70 hover:opacity-100" : ""
      }`}
    >
      <div className="relative h-[124px] w-[88px] shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-black/5 dark:bg-slate-800 dark:ring-white/10">
        <InvitationCardThumb event={event} fallback={<MiniFallback day={day} month={month} />} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${style.className}`}>
            {reply === "awaiting" ? "Awaiting your reply" : style.label}
          </span>
          {countdown && <span className="text-slate-500 dark:text-slate-400">{countdown}</span>}
        </div>
        <h3 className="mt-1.5 line-clamp-2 font-display text-lg font-medium leading-snug tracking-tight text-[var(--brand-navy)] dark:text-white">
          {event.name}
        </h3>
        <div className="mt-1 space-y-0.5 text-[13px] text-slate-500 dark:text-slate-400">
          <p className="flex items-center gap-1.5 truncate">
            <CalendarDays className="size-3.5 shrink-0" />
            {formatEventDate(event.event_date)}
          </p>
          {event.location && (
            <p className="flex items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{event.location}</span>
            </p>
          )}
        </div>
        <span className="mt-auto inline-flex items-center gap-1 self-start pt-2 text-[13px] font-semibold text-[var(--brand-navy)] dark:text-white">
          {cta}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

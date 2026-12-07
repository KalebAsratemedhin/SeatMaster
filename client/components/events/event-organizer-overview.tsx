"use client";

import dynamic from "next/dynamic";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { MapPin } from "lucide-react";
import type { EventInviteResponse, EventResponse, EventTableResponse } from "@/lib/api/eventsApi";
import { formatEventTimeRange } from "@/lib/eventDateTime";
import { getInitialsFromEmail } from "@/lib/user-display";
import { InvitationCardThumb } from "@/components/events/invitation-card-thumb";

const EventLocationMap = dynamic(
  () => import("@/components/map/event-location-map").then((m) => ({ default: m.EventLocationMap })),
  { ssr: false }
);

/* ------------------------------------------------------------------ helpers */

export type GuestReply = "going" | "awaiting" | "declined";

export function guestReply(status: string): GuestReply {
  const s = status.toLowerCase();
  if (s === "confirmed" || s === "accepted") return "going";
  if (s === "declined") return "declined";
  return "awaiting";
}

export const REPLY_STYLE: Record<GuestReply, { label: string; className: string }> = {
  going: { label: "Going", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  awaiting: { label: "Awaiting", className: "bg-[var(--brand-amber-light)] text-[var(--brand-amber)]" },
  declined: { label: "Declined", className: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
};

/** "marta.f@x.com" → "Marta F" — invites only carry an email. */
export function guestName(email: string) {
  return email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** "In 9 days", "Tomorrow", "Today", "3 days ago". */
export function eventCountdown(eventDate: string): string | null {
  if (!eventDate) return null;
  const days = differenceInCalendarDays(parseISO(eventDate), new Date());
  if (Number.isNaN(days)) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `In ${days} days`;
  if (days === -1) return "Yesterday";
  return `${-days} days ago`;
}

/* ------------------------------------------------------------- card preview */

export function EventCardPreview({ event }: { event: EventResponse }) {
  const d = event.event_date ? parseISO(event.event_date) : null;
  return (
    <div className="aspect-[5/7] w-full -rotate-3 overflow-hidden rounded-[4px] bg-white shadow-[0_1px_2px_rgba(15,23,41,0.08),0_12px_28px_-10px_rgba(15,23,41,0.3)] ring-1 ring-black/10 transition-transform duration-500 hover:rotate-0 dark:bg-slate-800 dark:ring-white/10">
      <InvitationCardThumb
        event={event}
        fallback={
          <div className="relative flex h-full w-full flex-col items-center justify-center bg-[#fbf8f2] p-4 text-center dark:bg-slate-900">
            <span className="pointer-events-none absolute inset-2 rounded-[2px] border border-[var(--brand-amber)]/35" />
            <span className="text-[8px] font-semibold tracking-[0.25em] text-[var(--brand-amber)]">YOU&apos;RE INVITED</span>
            <span className="mt-3 line-clamp-4 font-display text-lg italic leading-tight text-[var(--brand-navy)] dark:text-white">
              {event.name}
            </span>
            <span className="my-3 h-px w-5 bg-[var(--brand-amber)]" />
            {d && <span className="text-[10px] leading-relaxed text-slate-600 dark:text-slate-300">{format(d, "EEEE, d MMMM")}</span>}
          </div>
        }
      />
    </div>
  );
}

/* ---------------------------------------------------------------- replies */

export function RepliesSummary({
  invites,
  invitesTotal,
  seating,
  live = false,
}: {
  invites: EventInviteResponse[];
  invitesTotal: number;
  seating: EventTableResponse[];
  /** Updates are streaming in; shows a small "Live" marker. */
  live?: boolean;
}) {
  const counts = { going: 0, awaiting: 0, declined: 0 };
  for (const inv of invites) counts[guestReply(inv.status)]++;
  const total = Math.max(invitesTotal, invites.length);
  const responded = counts.going + counts.declined;
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);

  const totalSeats = seating.reduce((n, t) => n + (t.seats?.length ?? 0), 0);
  const seatsTaken = seating.reduce((n, t) => n + (t.seats?.filter((s) => Boolean(s.invite_id)).length ?? 0), 0);

  const legend = [
    { key: "going", label: "Going", value: counts.going, dot: "bg-[var(--brand-navy)] dark:bg-white" },
    { key: "awaiting", label: "Awaiting", value: counts.awaiting, dot: "bg-[var(--brand-amber)]" },
    { key: "declined", label: "Declined", value: counts.declined, dot: "bg-slate-300 dark:bg-slate-600" },
  ];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
      <div className="flex items-baseline justify-between text-xs font-semibold text-slate-500">
        <span className="flex items-center gap-2">
          Replies
          {live && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400" title="Updates as guests reply">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
          )}
        </span>
        {total > 0 && <span className="font-medium">{Math.round(pct(responded))}% responded</span>}
      </div>
      <p className="mt-1.5 text-4xl font-semibold tracking-tight text-[var(--brand-navy)] tabular-nums dark:text-white">
        {counts.going}
        <span className="ml-1.5 text-[15px] font-normal tracking-normal text-slate-500">
          of {total} coming
        </span>
      </p>
      <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
        <span className="bg-[var(--brand-navy)] dark:bg-white" style={{ width: `${pct(counts.going)}%` }} />
        <span className="bg-[var(--brand-amber)]" style={{ width: `${pct(counts.awaiting)}%` }} />
        <span className="bg-slate-300 dark:bg-slate-600" style={{ width: `${pct(counts.declined)}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-3">
        {legend.map((l) => (
          <div key={l.key}>
            <dt className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className={`size-2 rounded-full ${l.dot}`} />
              {l.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--brand-navy)] dark:text-white">{l.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 border-t border-slate-200 pt-3.5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        {totalSeats > 0 ? (
          <>
            <div className="flex justify-between">
              <span>Seats assigned</span>
              <span className="font-semibold tabular-nums text-[var(--brand-navy)] dark:text-white">
                {seatsTaken} / {totalSeats}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="h-full bg-[var(--brand-amber)]" style={{ width: `${(seatsTaken / totalSeats) * 100}%` }} />
            </div>
          </>
        ) : (
          <span className="text-slate-500">No seating chart yet.</span>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ side column */

export function WhenWhereCard({ event }: { event: EventResponse }) {
  const d = event.event_date ? parseISO(event.event_date) : null;
  const hasCoords = event.latitude !== 0 || event.longitude !== 0;
  const mapsQuery = hasCoords ? `${event.latitude},${event.longitude}` : encodeURIComponent(event.location || "");
  const [venue, ...rest] = (event.location || "").split(",");

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
      <div className="px-5 py-4">
        <h3 className="text-xs font-semibold text-slate-500">When &amp; where</h3>
        {d && (
          <div className="mt-3 flex items-center gap-4">
            <div className="w-14 border-r border-slate-200 pr-4 text-center leading-none dark:border-slate-700">
              <span className="block font-display text-[2rem] italic tabular-nums text-[var(--brand-navy)] dark:text-white">
                {format(d, "dd")}
              </span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                {format(d, "MMM")}
              </span>
            </div>
            <p className="text-sm text-[var(--brand-navy)] dark:text-white">
              {format(d, "EEEE")}
              <span className="block text-[13px] text-slate-500">{formatEventTimeRange(event.start_time, event.end_time)}</span>
            </p>
          </div>
        )}
        {event.location && (
          <p className="mt-4 flex gap-2.5 text-sm leading-snug text-[var(--brand-navy)] dark:text-white">
            <MapPin className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
            <span>
              {venue.trim()}
              {rest.length > 0 && <span className="block text-slate-500">{rest.join(",").trim()}</span>}
            </span>
          </p>
        )}
      </div>
      {hasCoords && (
        <div className="relative z-0 border-t border-slate-200 dark:border-slate-700">
          <EventLocationMap latitude={event.latitude} longitude={event.longitude} location={event.location || undefined} height="160px" />
        </div>
      )}
      {(hasCoords || event.location) && (
        <div className="flex justify-between border-t border-slate-200 px-5 py-3 text-[13px] font-semibold dark:border-slate-700">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 dark:text-white"
          >
            Open in Maps
          </a>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 dark:text-white"
          >
            Get directions
          </a>
        </div>
      )}
    </div>
  );
}

export function LatestReplies({ invites }: { invites: EventInviteResponse[] }) {
  const replies = invites
    .filter((i) => guestReply(i.status) !== "awaiting")
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 5);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-700 dark:bg-slate-900/60">
      <h3 className="text-xs font-semibold text-slate-500">Latest replies</h3>
      {replies.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No replies yet. They&apos;ll show up here as guests answer.</p>
      ) : (
        <ul className="mt-2">
          {replies.map((inv) => {
            const going = guestReply(inv.status) === "going";
            return (
              <li key={inv.id} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-slate-800">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                  {getInitialsFromEmail(inv.email)}
                </span>
                <p className="min-w-0 flex-1 truncate text-sm text-[var(--brand-navy)] dark:text-white">
                  {guestName(inv.email)}{" "}
                  <span className={`font-semibold ${going ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500"}`}>
                    {going ? "is going" : "can't make it"}
                  </span>
                  {going && inv.guest_seat_id && <span className="text-slate-500"> +1</span>}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

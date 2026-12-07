"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSelector } from "react-redux";
import { useGetMyInvitationsQuery, type InvitationWithEventResponse } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { InvitationCard } from "@/components/events/invitation-card";
import { guestReply } from "@/components/events/event-organizer-overview";
import { PAGE_CONTAINER, PageHeader, SectionHeading, sectionLinkClass } from "@/components/layout/page-header";
import { Mail } from "lucide-react";

/** The API caps a page at 100; that comfortably covers one person's invitations. */
const FETCH_LIMIT = 100;
/** Past invitations start collapsed to this many. */
const PAST_PREVIEW = 6;

type Filter = "all" | "awaiting" | "going" | "declined";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "awaiting", label: "Awaiting reply" },
  { id: "going", label: "Going" },
  { id: "declined", label: "Declined" },
];

const today = () => new Date().toISOString().slice(0, 10);
const byDate = (dir: 1 | -1) => (a: InvitationWithEventResponse, b: InvitationWithEventResponse) =>
  dir * (a.event.event_date ?? "").localeCompare(b.event.event_date ?? "");

export default function InvitationsPage() {
  const token = useSelector((state: RootState) => state.auth.token);
  const [filter, setFilter] = useState<Filter>("all");
  const [showAllPast, setShowAllPast] = useState(false);

  const { data, isLoading } = useGetMyInvitationsQuery({ limit: FETCH_LIMIT, offset: 0 }, { skip: !token });
  const all = useMemo(() => data?.items ?? [], [data]);
  const total = data?.total ?? 0;

  const groups = useMemo(() => {
    const now = today();
    const counts: Record<Filter, number> = { all: 0, awaiting: 0, going: 0, declined: 0 };
    const needsReply: InvitationWithEventResponse[] = [];
    const upcoming: InvitationWithEventResponse[] = [];
    const past: InvitationWithEventResponse[] = [];
    for (const inv of all) {
      const reply = guestReply(inv.invite.status);
      const isPast = !!inv.event.event_date && inv.event.event_date < now;
      if (!isPast) {
        counts.all++;
        counts[reply]++;
      }
      if (isPast) {
        if (filter === "all") past.push(inv);
        continue;
      }
      if (filter !== "all" && reply !== filter) continue;
      if (reply === "awaiting" && filter === "all") needsReply.push(inv);
      else upcoming.push(inv);
    }
    return {
      counts,
      needsReply: needsReply.sort(byDate(1)),
      upcoming: upcoming.sort(byDate(1)),
      past: past.sort(byDate(-1)),
    };
  }, [all, filter]);

  const visiblePast = showAllPast ? groups.past : groups.past.slice(0, PAST_PREVIEW);
  const awaiting = groups.counts.awaiting;

  return (
    <div className={PAGE_CONTAINER}>
      <PageHeader
        title="Invitations"
        description={
          isLoading
            ? " "
            : awaiting > 0
              ? `${awaiting} ${awaiting === 1 ? "invitation is" : "invitations are"} waiting for your reply.`
              : all.length > 0
                ? "You're all caught up."
                : "Events you're invited to will show up here."
        }
      />

      {isLoading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-[150px] animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
          ))}
        </div>
      ) : all.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-slate-700">
          <Mail className="size-6 text-slate-400" />
          <p className="mt-4 font-display text-xl font-medium text-[var(--brand-navy)] dark:text-white">No invitations yet</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">When a host invites you, the card lands here and you can reply in a tap.</p>
          <Link href="/events/discover" className={`mt-5 ${sectionLinkClass}`}>
            Browse public events
          </Link>
        </div>
      ) : (
        <>
          {/* Filters (upcoming only; past stays under "All") */}
          <div role="tablist" aria-label="Filter invitations" className="mt-8 flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
                    active
                      ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white dark:border-white dark:bg-white dark:text-[var(--brand-navy)]"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-[var(--brand-navy)] dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {f.label}
                  <span className={`text-xs tabular-nums ${active ? "opacity-70" : "text-slate-400"}`}>{groups.counts[f.id]}</span>
                </button>
              );
            })}
          </div>

          {groups.needsReply.length > 0 && (
            <section className="mt-8">
              <SectionHeading title="Waiting for your reply" count={groups.needsReply.length} />
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {groups.needsReply.map((inv) => (
                  <InvitationCard key={inv.invite.id} invitation={inv} />
                ))}
              </div>
            </section>
          )}

          <section className="mt-10">
            <SectionHeading
              title={filter === "all" ? "Upcoming" : FILTERS.find((f) => f.id === filter)!.label}
              count={groups.upcoming.length}
            />
            {groups.upcoming.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {groups.upcoming.map((inv) => (
                  <InvitationCard key={inv.invite.id} invitation={inv} />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center text-sm text-slate-500 dark:border-slate-700">
                {filter === "all" ? "Nothing else coming up." : "No upcoming invitations here."}
              </p>
            )}
          </section>

          {filter === "all" && groups.past.length > 0 && (
            <section className="mt-10">
              <SectionHeading
                title="Past"
                count={groups.past.length}
                action={
                  groups.past.length > PAST_PREVIEW && (
                    <button type="button" className={sectionLinkClass} onClick={() => setShowAllPast((v) => !v)}>
                      {showAllPast ? "Show fewer" : "Show all"}
                    </button>
                  )
                }
              />
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visiblePast.map((inv) => (
                  <InvitationCard key={inv.invite.id} invitation={inv} past />
                ))}
              </div>
            </section>
          )}

          {total > all.length && (
            <p className="mt-8 text-center text-xs text-slate-400">Showing your {all.length} most recent invitations.</p>
          )}
        </>
      )}
    </div>
  );
}

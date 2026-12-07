"use client";

import Link from "next/link";
import { useSelector } from "react-redux";
import { useGetDashboardQuery } from "@/lib/api/dashboardApi";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { formatEventDate } from "@/lib/eventDateTime";
import { getInitialsFromName } from "@/lib/user-display";
import { eventCountdown, guestReply, REPLY_STYLE } from "@/components/events/event-organizer-overview";
import { PAGE_CONTAINER, PageHeader, SectionHeading, sectionLinkClass } from "@/components/layout/page-header";
import { ArrowUpRight, CalendarDays, CalendarPlus, Compass, Inbox, Plus, Users } from "lucide-react";

const panel = "rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function ReplyPill({ status }: { status: string }) {
  const style = REPLY_STYLE[guestReply(status)];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.className}`}>{style.label}</span>;
}

function EmptyNote({ icon: Icon, children }: { icon: typeof Inbox; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-slate-500">
      <Icon className="size-5 text-slate-300 dark:text-slate-600" />
      {children}
    </div>
  );
}

export default function DashboardPage() {
  const token = useSelector((state: RootState) => state.auth.token);
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: dashboard, isLoading } = useGetDashboardQuery(undefined, { skip: !token });

  const firstName = user?.first_name || user?.email?.split("@")[0] || "there";
  const guestStats = dashboard?.guest_stats ?? null;
  const myRecentRSVPs = dashboard?.my_recent_rsvps ?? [];
  const recentRsvps = dashboard?.recent_rsvps ?? [];
  const upcoming = dashboard?.upcoming_event ?? null;

  const invited = dashboard?.total_invited ?? 0;
  const confirmed = dashboard?.confirmed ?? 0;
  const pending = dashboard?.pending ?? 0;
  const declined = dashboard?.declined ?? 0;
  const responded = confirmed + declined;
  const pct = (n: number) => (invited > 0 ? (n / invited) * 100 : 0);

  const stats = [
    { label: "Active events", value: dashboard?.active_events ?? 0, href: "/events/discover?mine=1" },
    { label: "Guests invited", value: invited },
    { label: "Going", value: confirmed },
    { label: "Awaiting reply", value: pending },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <PageHeader
        kicker={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        title={`${greeting()}, ${firstName}`}
        description="Your events, replies and invitations at a glance."
        actions={
          <>
            <Button asChild variant="outline" className="gap-2 rounded-xl">
              <Link href="/events/discover">
                <Compass className="size-4" />
                Discover
              </Link>
            </Button>
            <Button asChild className="gap-2 rounded-xl px-5 font-semibold">
              <Link href="/events/new">
                <Plus className="size-4" />
                New event
              </Link>
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div className="mt-8 grid gap-5 lg:grid-cols-3" aria-hidden>
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200/60 lg:col-span-2 dark:bg-slate-800/60" />
          <div className="h-56 animate-pulse rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
        </div>
      ) : !dashboard ? null : (
        <>
          {/* Next up + replies */}
          <section className="mt-8 grid gap-5 lg:grid-cols-3">
            {upcoming ? (
              <div className="rounded-2xl bg-[var(--brand-navy)] p-6 text-white sm:p-8 lg:col-span-2">
                <div className="flex h-full flex-col justify-between gap-8">
                  <div>
                    <p className="text-sm text-white/60">
                      Next up
                      {eventCountdown(upcoming.event_date) && (
                        <span className="text-white/85"> · {eventCountdown(upcoming.event_date)}</span>
                      )}
                    </p>
                    <h2 className="mt-4 font-display text-3xl font-medium leading-tight tracking-tight sm:text-4xl">{upcoming.name}</h2>
                    <p className="mt-3 inline-flex items-center gap-2 text-sm text-white/70">
                      <CalendarDays className="size-4" />
                      {formatEventDate(upcoming.event_date)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild className="gap-2 rounded-xl bg-white font-semibold text-[var(--brand-navy)] hover:bg-white/90">
                      <Link href={`/events/${upcoming.id}`}>
                        Open event
                        <ArrowUpRight className="size-4" />
                      </Link>
                    </Button>
                    <Button asChild variant="ghost" className="rounded-xl text-white hover:bg-white/10 hover:text-white">
                      <Link href={`/invite/${upcoming.id}`}>Preview invitation</Link>
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-center rounded-2xl border border-dashed border-slate-300 p-6 sm:p-8 lg:col-span-2 dark:border-slate-700">
                <CalendarPlus className="size-6 text-slate-400" />
                <h2 className="mt-4 font-display text-2xl font-medium text-[var(--brand-navy)] dark:text-white">Nothing on the calendar</h2>
                <p className="mt-1 max-w-md text-sm text-slate-500">
                  Create an event, design its invitation card and send it out. Guests see the card first.
                </p>
                <Button asChild className="mt-5 gap-2 rounded-xl">
                  <Link href="/events/new">
                    <Plus className="size-4" />
                    Create an event
                  </Link>
                </Button>
              </div>
            )}

            <div className={`${panel} flex flex-col p-5 sm:p-6`}>
              <div className="flex items-baseline justify-between text-xs font-semibold text-slate-500">
                <span>Replies across your events</span>
                {invited > 0 && <span className="font-medium">{Math.round(pct(responded))}% responded</span>}
              </div>
              <p className="mt-2 font-display text-5xl font-medium tabular-nums tracking-tight text-[var(--brand-navy)] dark:text-white">
                {confirmed}
                <span className="ml-2 font-sans text-base font-normal text-slate-400">of {invited} going</span>
              </p>
              <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="bg-[var(--brand-navy)] dark:bg-white" style={{ width: `${pct(confirmed)}%` }} />
                <div className="bg-[var(--brand-amber)]" style={{ width: `${pct(pending)}%` }} />
                <div className="bg-slate-300 dark:bg-slate-600" style={{ width: `${pct(declined)}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                {[
                  { label: "Going", value: confirmed, dot: "bg-[var(--brand-navy)] dark:bg-white" },
                  { label: "Awaiting", value: pending, dot: "bg-[var(--brand-amber)]" },
                  { label: "Declined", value: declined, dot: "bg-slate-300 dark:bg-slate-600" },
                ].map((row) => (
                  <div key={row.label}>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                      <span className={`size-2 rounded-full ${row.dot}`} />
                      {row.label}
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-[var(--brand-navy)] dark:text-white">{row.value}</dd>
                  </div>
                ))}
              </dl>
              {invited === 0 && <p className="mt-auto pt-4 text-xs text-slate-400">Invite guests to see replies here.</p>}
            </div>
          </section>

          {/* Stat strip */}
          <section className={`${panel} mt-5 grid grid-cols-2 divide-slate-200 sm:grid-cols-4 sm:divide-x dark:divide-slate-700`}>
            {stats.map((s) => {
              const body = (
                <>
                  <p className="font-display text-3xl font-medium tabular-nums text-[var(--brand-navy)] dark:text-white">{s.value}</p>
                  <p className="mt-1 text-xs font-medium text-slate-500">{s.label}</p>
                </>
              );
              return s.href ? (
                <Link key={s.label} href={s.href} className="px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {body}
                </Link>
              ) : (
                <div key={s.label} className="px-5 py-4">
                  {body}
                </div>
              );
            })}
          </section>

          {/* Activity */}
          <section className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <div>
              <SectionHeading
                title="Latest replies"
                action={
                  <Link href="/events/discover?mine=1" className={sectionLinkClass}>
                    My events
                  </Link>
                }
              />
              <div className={panel}>
                {recentRsvps.length === 0 ? (
                  <EmptyNote icon={Users}>No replies yet. They appear here as guests respond.</EmptyNote>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {recentRsvps.slice(0, 7).map((row) => (
                      <li key={`${row.event_id}-${row.guest_name}-${row.response_time}`}>
                        <Link
                          href={`/events/${row.event_id}`}
                          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] text-[10px] font-bold text-white dark:bg-slate-200 dark:text-[var(--brand-navy)]">
                            {getInitialsFromName(row.guest_name)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-[var(--brand-navy)] dark:text-white">{row.guest_name}</span>
                            <span className="block truncate text-xs text-slate-500">{row.event_name}</span>
                          </span>
                          <span className="flex shrink-0 flex-col items-end gap-1">
                            <ReplyPill status={row.status} />
                            <span className="text-[11px] text-slate-400">{row.response_time}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div>
              <SectionHeading
                title="Your invitations"
                action={
                  <Link href="/invitations" className={sectionLinkClass}>
                    All invitations
                  </Link>
                }
              />
              {guestStats && guestStats.pending > 0 && (
                <Link
                  href="/invitations"
                  className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[var(--brand-navy)] transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60 dark:text-white"
                >
                  <span className="font-semibold">
                    {guestStats.pending} {guestStats.pending === 1 ? "invitation needs" : "invitations need"} your reply
                  </span>
                  <ArrowUpRight className="size-4 shrink-0" />
                </Link>
              )}
              <div className={panel}>
                {myRecentRSVPs.length === 0 ? (
                  <EmptyNote icon={Inbox}>
                    No replies from you yet.{" "}
                    <Link href="/invitations" className={sectionLinkClass}>
                      See invitations
                    </Link>
                  </EmptyNote>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {myRecentRSVPs.slice(0, 5).map((row) => {
                      const d = new Date(`${row.event_date}T12:00:00`);
                      return (
                        <li key={`${row.event_id}-${row.response_time}`}>
                          <Link
                            href={`/invite/${row.event_id}`}
                            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-200 bg-[var(--surface-warm)] dark:border-slate-700">
                              <span className="text-[9px] font-medium text-slate-500">
                                {d.toLocaleDateString(undefined, { month: "short" })}
                              </span>
                              <span className="font-display text-base leading-none tabular-nums text-[var(--brand-navy)] dark:text-white">
                                {d.getDate()}
                              </span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-[var(--brand-navy)] dark:text-white">{row.event_name}</span>
                              <span className="block truncate text-xs text-slate-500">{formatEventDate(row.event_date)}</span>
                            </span>
                            <ReplyPill status={row.status} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

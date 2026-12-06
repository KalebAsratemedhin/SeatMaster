"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { format, parseISO } from "date-fns";
import { ArrowUpRight, Calendar, MapPin, Plus, Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { FilterPill, OptionList } from "@/components/ui/filter-pill";
import {
  useGetMyEventsQuery,
  useGetMyInvitationsQuery,
  useGetPublicEventsQuery,
} from "@/lib/api/eventsApi";
import type { EventResponse } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { formatEventTime } from "@/lib/eventDateTime";
import { inviteTagFromStatus, type EventInviteTag } from "@/components/events/event-card";
import { InvitationCardThumb } from "@/components/events/invitation-card-thumb";

const FETCH_LIMIT = 200;
const PAGE_SIZE_DEFAULT = 12;

const DATE_TABS = [
  { value: "all", label: "Any time" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "quarter", label: "Next 3 months" },
] as const;
type DateRange = (typeof DATE_TABS)[number]["value"];

/* ------------------------------------------------------------------ helpers */

function toDate(e: EventResponse) {
  return parseISO(`${e.event_date}T${(e.start_time || "00:00").slice(0, 5)}`);
}

function inDateRange(date: Date, range: Exclude<DateRange, "all">) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  if (range === "week") end.setDate(end.getDate() + 7);
  else end.setMonth(end.getMonth() + (range === "month" ? 1 : 3));
  return date >= start && date <= end;
}

function filterEvents(events: EventResponse[], range: DateRange, type: string, near: string) {
  const loc = near.trim().toLowerCase();
  return events.filter((e) => {
    if (range !== "all" && !inDateRange(parseISO(e.event_date), range)) return false;
    if (type && e.event_type !== type) return false;
    if (loc && !(e.location || "").toLowerCase().includes(loc)) return false;
    return true;
  });
}

type Group = { key: string; label: string; events: EventResponse[] };

/** Upcoming events by month (soonest first), then past events in one trailing group. */
function groupByMonth(events: EventResponse[]): Group[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = events.filter((e) => toDate(e) >= today).sort((a, b) => +toDate(a) - +toDate(b));
  const past = events.filter((e) => toDate(e) < today).sort((a, b) => +toDate(b) - +toDate(a));

  const groups: Group[] = [];
  for (const e of upcoming) {
    const d = toDate(e);
    const key = format(d, "yyyy-MM");
    const last = groups[groups.length - 1];
    if (last?.key === key) last.events.push(e);
    else groups.push({ key, label: format(d, "MMMM yyyy"), events: [e] });
  }
  if (past.length) groups.push({ key: "past", label: "Past", events: past });
  return groups;
}

/* --------------------------------------------------------------------- bits */

type RowTag = EventInviteTag | "hosting";

const TAG_STYLE: Record<RowTag, { label: string; className: string }> = {
  hosting: { label: "Hosting", className: "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]" },
  invited: { label: "Invited", className: "bg-[var(--brand-amber-light)] text-[var(--brand-amber)]" },
  accepted: { label: "Going", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  declined: { label: "Declined", className: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
};

function TablesSketch({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 450 150" className={className} aria-hidden>
      {[0, 1, 2].map((t) => {
        const cx = 75 + t * 150;
        return (
          <g key={t} fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx={cx} cy={75} r="32" pathLength={1} className="auth-draw" style={{ animationDelay: `${t * 160}ms` }} />
            {Array.from({ length: 8 }, (_, i) => {
              const a = (i * Math.PI) / 4;
              return (
                <circle
                  key={i}
                  cx={cx + 50 * Math.cos(a)}
                  cy={75 + 50 * Math.sin(a)}
                  r="8"
                  pathLength={1}
                  className="auth-draw"
                  style={{ animationDelay: `${400 + t * 160 + i * 50}ms`, animationDuration: "450ms" }}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function EventRow({ event, href, tag }: { event: EventResponse; href: string; tag: RowTag | null }) {
  const d = toDate(event);
  const time = formatEventTime(event.start_time);

  return (
    <li>
      <Link
        href={href}
        className="group grid grid-cols-[2.75rem_3.5rem_minmax(0,1fr)] items-center gap-x-4 rounded-xl border border-slate-200 px-4 py-5 transition-colors duration-300 hover:border-primary/25 hover:bg-primary/[0.06] dark:border-slate-700 dark:hover:border-slate-500 dark:hover:bg-white/[0.04] sm:grid-cols-[3rem_3.75rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:px-5"
      >
        <div className="flex flex-col items-center leading-none">
          <span className="font-display text-[1.75rem] italic tabular-nums text-[var(--brand-navy)] transition-colors duration-300 group-hover:text-[var(--brand-amber)] dark:text-white">
            {format(d, "dd")}
          </span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            {format(d, "EEE")}
          </span>
        </div>

        <div className="h-[80px] w-[56px] overflow-hidden rounded-[3px] bg-white shadow-sm ring-1 ring-black/10 transition-transform duration-500 ease-out group-hover:-rotate-3 group-hover:scale-105 group-hover:shadow-md motion-reduce:transition-none dark:bg-slate-800 dark:ring-white/10 sm:h-[84px] sm:w-[60px]">
          <InvitationCardThumb
            event={event}
            fallback={
              <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--surface-warm)] p-1.5 text-center dark:bg-slate-900">
                <span className="h-px w-4 bg-[var(--brand-amber)]" />
                <span className="mt-1.5 line-clamp-3 font-display text-[9px] italic leading-tight text-[var(--brand-navy)] dark:text-white">
                  {event.name}
                </span>
              </div>
            }
          />
        </div>

        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2">
            {event.event_type && (
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--brand-amber)]">
                {event.event_type}
              </span>
            )}
            {tag && (
              <span className={`rounded-full px-2 py-px text-[10px] font-semibold ${TAG_STYLE[tag].className}`}>
                {TAG_STYLE[tag].label}
              </span>
            )}
          </div>
          <h3 className="truncate font-display text-lg font-medium tracking-tight text-[var(--brand-navy)] dark:text-white">
            {event.name}
          </h3>
          <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">
            {[time, event.location].filter(Boolean).join(" · ")}
          </p>
        </div>

        <ArrowUpRight className="hidden size-4 text-slate-300 transition-colors group-hover:text-[var(--brand-amber)] dark:text-slate-600 sm:block" />
      </Link>
    </li>
  );
}

/* ------------------------------------------------------------------ browser */

/**
 * The events list, shared by the public /discover page and the signed-in /events/discover page.
 * Signed in adds the "My events" scope, invite tags and a create button.
 */
export function EventsBrowser({ signedIn = false }: { signedIn?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const userId = useSelector((s: RootState) => s.auth.user?.id);
  const q = searchParams.get("q") ?? "";
  const mine = signedIn && searchParams.get("mine") === "1";

  const [range, setRange] = useState<DateRange>("all");
  const [type, setType] = useState("");
  const [near, setNear] = useState("");

  const setParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const publicQuery = useGetPublicEventsQuery({ search: q, limit: FETCH_LIMIT, offset: 0 }, { skip: mine });
  const mineQuery = useGetMyEventsQuery({ limit: FETCH_LIMIT, offset: 0 }, { skip: !mine });
  const { data: invitations } = useGetMyInvitationsQuery({ limit: FETCH_LIMIT, offset: 0 }, { skip: !signedIn });

  const events = useMemo(() => {
    if (!mine) return publicQuery.data ?? [];
    const all = mineQuery.data?.items ?? [];
    // The "mine" endpoint has no search; match the header search client-side.
    const needle = q.trim().toLowerCase();
    return needle ? all.filter((e) => e.name.toLowerCase().includes(needle)) : all;
  }, [mine, publicQuery.data, mineQuery.data, q]);
  const isLoading = mine ? mineQuery.isLoading : publicQuery.isLoading;

  const inviteTags = useMemo(() => {
    const map = new Map<string, EventInviteTag>();
    for (const item of invitations?.items ?? []) {
      const tag = inviteTagFromStatus(item.invite.status);
      if (tag) map.set(item.event.id, tag);
    }
    return map;
  }, [invitations]);

  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) if (e.event_type) counts.set(e.event_type, (counts.get(e.event_type) ?? 0) + 1);
    return Array.from(counts, ([value, count]) => ({ value, label: value, count })).sort((a, b) => a.label.localeCompare(b.label));
  }, [events]);
  // Quick picks for the location filter: the last part of each address ("…, Addis Ababa" → "Addis Ababa").
  const places = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of events) {
      const place = (e.location || "").split(",").pop()?.trim();
      if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
    }
    return Array.from(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([p]) => p);
  }, [events]);
  const ordered = useMemo(
    () => groupByMonth(filterEvents(events, range, type, near)).flatMap((g) => g.events),
    [events, range, type, near]
  );
  const upcoming = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return events.filter((e) => toDate(e) >= today).length;
  }, [events]);

  // Current page, back to the first whenever the filters change.
  const filterKey = `${range}|${type}|${near}|${q}|${mine}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 0 });
  const [pageSize, setPageSize] = useState(PAGE_SIZE_DEFAULT);
  const page = pageState.key === filterKey ? pageState.page : 0;
  const listTop = useRef<HTMLDivElement>(null);
  const setPage = (n: number) => {
    setPageState({ key: filterKey, page: n });
    listTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const groups = useMemo(
    () => groupByMonth(ordered.slice(page * pageSize, (page + 1) * pageSize)),
    [ordered, page, pageSize]
  );

  const filtersActive = range !== "all" || !!type || !!near.trim();
  const resetFilters = () => {
    setRange("all");
    setType("");
    setNear("");
  };

  const rowHref = (e: EventResponse) => (userId && e.owner_id === userId ? `/events/${e.id}` : `/invite/${e.id}`);
  const rowTag = (e: EventResponse): RowTag | null =>
    userId && e.owner_id === userId ? "hosting" : (inviteTags.get(e.id) ?? null);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-7xl flex-1 flex-col">
      {/* Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white sm:text-4xl">
            Events
          </h1>
          <p className="mt-2 text-base text-slate-500 dark:text-slate-400">
            {isLoading
              ? " "
              : filtersActive || q
                ? `${ordered.length} ${ordered.length === 1 ? "event matches" : "events match"} your filters.`
                : mine
                ? `${events.length} ${events.length === 1 ? "event" : "events"} you're hosting, ${upcoming} coming up.`
                : `${upcoming} public ${upcoming === 1 ? "event" : "events"} coming up.`}
          </p>
        </div>
        {!signedIn && (
          <p className="text-sm text-slate-500">
            Hosting something?{" "}
            <Link
              href="/auth?mode=signup"
              className="font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 dark:text-white"
            >
              Create an event
            </Link>
          </p>
        )}
        {signedIn && (
          <Button
            asChild
            className="shrink-0 gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Link href="/events/new">
              <Plus className="size-4" />
              Create event
            </Link>
          </Button>
        )}
      </div>

      {/* Scope (signed in only) */}
      {signedIn && (
        <div className="mt-6 flex gap-6 border-b border-slate-200 dark:border-slate-800">
          {[
            { value: false, label: "All public" },
            { value: true, label: "My events" },
          ].map(({ value, label }) => (
            <button
              key={label}
              type="button"
              onClick={() => setParam("mine", value ? "1" : null)}
              aria-pressed={mine === value}
              className={`-mb-px border-b-2 pb-2.5 text-sm font-semibold transition-colors ${
                mine === value
                  ? "border-[var(--brand-navy)] text-[var(--brand-navy)] dark:border-white dark:text-white"
                  : "border-transparent text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className={`-mx-1 flex items-center gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden ${signedIn ? "mt-5" : "mt-6"}`}>
        <FilterPill
          icon={Calendar}
          label={DATE_TABS.find((d) => d.value === range)?.label ?? "Any time"}
          active={range !== "all"}
          onClear={() => setRange("all")}
        >
          {(close) => (
            <OptionList
              options={[...DATE_TABS]}
              value={range}
              onSelect={(v) => {
                setRange(v as DateRange);
                close();
              }}
            />
          )}
        </FilterPill>

        <FilterPill icon={Tag} label={type || "All types"} active={!!type} onClear={() => setType("")}>
          {(close) => (
            <OptionList
              options={[{ value: "", label: "All types", count: events.length }, ...types]}
              value={type}
              onSelect={(v) => {
                setType(v);
                close();
              }}
            />
          )}
        </FilterPill>

        <FilterPill icon={MapPin} label={near.trim() || "Anywhere"} active={!!near.trim()} onClear={() => setNear("")}>
          {(close) => (
            <div className="p-1">
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
                <input
                  autoFocus
                  type="text"
                  value={near}
                  onChange={(e) => setNear(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && close()}
                  placeholder="City or venue"
                  aria-label="Location"
                  className="h-9 w-full rounded-md border border-slate-200 bg-transparent pl-8 pr-3 text-sm text-[var(--brand-navy)] placeholder:text-slate-400 focus:border-[var(--brand-amber)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--brand-amber)]/20 dark:border-slate-700 dark:text-white"
                />
              </div>
              {places.length > 0 && (
                <div className="mt-2.5">
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Popular</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {places.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setNear(p);
                          close();
                        }}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </FilterPill>

        {filtersActive && (
          <button
            type="button"
            onClick={resetFilters}
            className="ml-1 shrink-0 whitespace-nowrap text-sm font-medium text-slate-500 underline-offset-4 hover:text-[var(--brand-navy)] hover:underline dark:hover:text-white"
          >
            Clear all
          </button>
        )}

      </div>

      {q && (
        <p className="mt-5 flex items-center gap-2 text-sm text-slate-500">
          Results for <span className="font-display italic text-[var(--brand-navy)] dark:text-white">&ldquo;{q}&rdquo;</span>
          <button
            type="button"
            onClick={() => setParam("q", null)}
            className="inline-flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-white/10"
            aria-label="Clear search"
          >
            <X className="size-3.5" />
          </button>
        </p>
      )}

      {/* List */}
      <div ref={listTop} className="mt-6 flex-1 scroll-mt-24">
        {isLoading ? (
          <div className="flex flex-col items-center gap-4 py-20 text-slate-300 dark:text-slate-700" role="status">
            <TablesSketch className="h-14 w-auto" />
            <p className="font-display text-sm italic text-slate-500">Setting the tables…</p>
          </div>
        ) : ordered.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-20 text-center text-slate-300 dark:text-slate-700">
            <TablesSketch className="h-14 w-auto" />
            <div>
              <p className="font-display text-xl font-medium text-[var(--brand-navy)] dark:text-white">
                {filtersActive || q
                  ? "Nothing matches that."
                  : mine
                    ? "You haven't set a table yet."
                    : "No public events yet."}
              </p>
              <p className="mt-1.5 text-sm text-slate-500">
                {filtersActive || q
                  ? "Try a wider date range, another type, or a different place."
                  : mine
                    ? "Create an event to start inviting guests."
                    : "Public events will appear here as soon as hosts open their doors."}
              </p>
            </div>
            {filtersActive ? (
              <button
                type="button"
                onClick={resetFilters}
                className="text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 dark:text-white"
              >
                Clear filters
              </button>
            ) : mine ? (
              <Link
                href="/events/new"
                className="text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 dark:text-white"
              >
                Create an event
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-10">
            {groups.map((g) => (
              <section key={g.key}>
                <h2 className="mb-3 font-display text-xl font-medium tracking-tight text-[var(--brand-navy)] dark:text-white">
                  {g.label}
                </h2>
                <ol className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-3">
                  {g.events.map((e) => (
                    <EventRow key={e.id} event={e} href={rowHref(e)} tag={rowTag(e)} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Pinned to the bottom of the screen; the layout fills the height, so it sits there even for short lists */}
      {!isLoading && ordered.length > 0 && (
        <div className="sticky bottom-0 z-20 -mx-2 mt-8 bg-[var(--surface-warm)]/95 px-2 py-3 backdrop-blur-sm dark:bg-[var(--brand-navy)]/95">
          <Pagination
            total={ordered.length}
            pageSize={pageSize}
            page={page}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(0);
            }}
          />
        </div>
      )}

    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useGetAttendeeRecommendationsQuery } from "@/lib/api/eventsApi";
import { useSearchUsersQuery } from "@/lib/api/usersApi";
import { isValidGuestEmail } from "@/lib/parseGuestEmails";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getInitialsFromEmail, getInitialsFromName } from "@/lib/user-display";
import { History, Loader2, Mail, Search, UserPlus } from "lucide-react";

const PAGE_SIZE = 8;
/** Wait for a pause in typing before searching; Enter searches right away. */
const SEARCH_DEBOUNCE_MS = 300;

type GuestAttendeeRecommendationsProps = {
  excludeEventId: string;
  /** Draft queue emails (not yet sent). */
  alreadyQueued: Set<string>;
  /** Email → invite status for people already on this event. */
  invitedByEmail?: Map<string, string>;
  onAddEmails: (emails: string[]) => void;
};

type PersonRow = {
  email: string;
  title: string;
  subtitle: string;
  source: "past" | "directory" | "typed";
};

function normalize(email: string) {
  return email.trim().toLowerCase();
}

/** Canonical form of a query: "  Peter   G " and "peter g" are the same search. */
function normalizeQuery(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * One search box over everyone you can invite: people from your past events
 * and SeatMaster users. With no query it suggests past guests.
 */
export function GuestAttendeeRecommendations({
  excludeEventId,
  alreadyQueued,
  invitedByEmail,
  onAddEmails,
}: GuestAttendeeRecommendationsProps) {
  const [search, setSearch] = useState("");
  // The committed query is normalized, so pauses, extra spaces or case changes
  // don't fire new requests, and RTK Query serves repeated queries from cache.
  const [debounced, setDebounced] = useState("");
  // "Show more" depth belongs to one query; a new query starts at one page.
  const [paging, setPaging] = useState({ query: "", pages: 1 });
  const pages = paging.query === debounced ? paging.pages : 1;

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(normalizeQuery(search)), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [search]);

  const limit = PAGE_SIZE * pages;
  const searchDirectory = debounced.length > 0;

  const pastQuery = useGetAttendeeRecommendationsQuery({
    search: debounced || undefined,
    limit,
    offset: 0,
    exclude_event_id: excludeEventId,
  });

  const usersQuery = useSearchUsersQuery(
    { q: debounced, limit, offset: 0 },
    { skip: !searchDirectory }
  );

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: PersonRow[] = [];
    for (const item of pastQuery.data?.items ?? []) {
      const key = normalize(item.email);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        email: item.email,
        title: item.display_name?.trim() || item.email,
        subtitle: item.last_event_name ? `${item.email} · ${item.last_event_name}` : item.email,
        source: "past",
      });
    }
    if (searchDirectory) {
      for (const u of usersQuery.data?.items ?? []) {
        const key = normalize(u.email);
        if (seen.has(key)) continue;
        seen.add(key);
        const name =
          u.display_name?.trim() ||
          [u.first_name, u.last_name].filter(Boolean).join(" ").trim() ||
          u.email;
        out.push({ email: u.email, title: name, subtitle: u.email, source: "directory" });
      }
    }
    // A full email that nobody matched can still be invited directly.
    if (isValidGuestEmail(debounced) && !seen.has(normalize(debounced))) {
      out.unshift({
        email: debounced,
        title: debounced,
        subtitle: "Invite by email",
        source: "typed",
      });
    }
    return out;
  }, [pastQuery.data, usersQuery.data, searchDirectory, debounced]);

  const pastTotal = pastQuery.data?.total ?? 0;
  const userTotal = searchDirectory ? usersQuery.data?.total ?? 0 : 0;
  const hasMore = pastTotal > limit || userTotal > limit;
  const isFetching = pastQuery.isFetching || (searchDirectory && usersQuery.isFetching);
  const isLoading = isFetching && rows.length === 0;
  const loadFailed = pastQuery.isError && (!searchDirectory || usersQuery.isError);
  const settling = normalizeQuery(search) !== debounced;
  /** Results on screen belong to an older query while the new one loads. */
  const stale = rows.length > 0 && (settling || isFetching);

  // New query → start the results box at the top.
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultsRef.current?.scrollTo({ top: 0 });
  }, [debounced]);

  const rowState = (email: string) => {
    const key = normalize(email);
    const inviteStatus = invitedByEmail?.get(key);
    if (inviteStatus) return { kind: "invited" as const, status: inviteStatus };
    if (alreadyQueued.has(key)) return { kind: "queued" as const, status: "queued" };
    return { kind: "available" as const, status: null };
  };

  return (
    <section className="space-y-3 border-t border-border pt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-lg font-semibold text-foreground">Find people</h3>
        {!debounced && pastTotal > 0 && (
          <span className="text-xs text-muted-foreground">Suggested from your past events</span>
        )}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              setDebounced(normalizeQuery(search));
            }
          }}
          placeholder="Search past guests and SeatMaster users by name or email…"
          className="h-10 rounded-xl border-border bg-card pl-9 pr-9 shadow-none"
          aria-label="Search people to invite"
        />
        {(isFetching || settling) && search.trim() && (
          <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>

      {/* Fixed-height box: loading, empty and result states all occupy the same
          space, so the dialog never resizes while searching. */}
      <div
        ref={resultsRef}
        className="scrollbar-thin h-80 overflow-y-auto overscroll-contain"
        aria-busy={isFetching || settling}
      >
        {loadFailed ? (
          <StatusMessage tone="error">Could not load people. Paste emails above instead.</StatusMessage>
        ) : isLoading ? (
          <SkeletonRows />
        ) : rows.length === 0 ? (
          <StatusMessage>
            {!debounced
              ? "No past guests yet. Search for SeatMaster users, or paste emails above."
              : settling || isFetching
                ? "Searching…"
                : "Nobody matched. Type a full email address to invite them directly."}
          </StatusMessage>
        ) : (
          <div className={`transition-opacity duration-150 ${stale ? "opacity-60" : "opacity-100"}`}>
            <PersonList rows={rows} rowState={rowState} onAdd={onAddEmails} />
            {hasMore && (
              <div className="flex justify-center py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-lg"
                  disabled={isFetching}
                  onClick={() => setPaging({ query: debounced, pages: pages + 1 })}
                >
                  {isFetching && <Loader2 className="size-3.5 animate-spin" />}
                  Show more
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function StatusMessage({ children, tone }: { children: React.ReactNode; tone?: "error" }) {
  return (
    <div className="flex h-full items-center justify-center px-6 text-center">
      <p className={`text-sm ${tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{children}</p>
    </div>
  );
}

/** Placeholder rows shaped like PersonList rows (first load only). */
function SkeletonRows() {
  return (
    <ul className="divide-y divide-border" aria-hidden>
      {Array.from({ length: 5 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 py-3">
          <div className="size-9 shrink-0 animate-pulse rounded-full bg-muted" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-2/5 animate-pulse rounded bg-muted" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-muted" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function SourceTag({ source }: { source: PersonRow["source"] }) {
  if (source === "past") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
        <History className="size-3" />
        Past guest
      </span>
    );
  }
  if (source === "directory") {
    return (
      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
        SeatMaster user
      </span>
    );
  }
  return null;
}

function PersonList({
  rows,
  rowState,
  onAdd,
}: {
  rows: PersonRow[];
  rowState: (email: string) => {
    kind: "available" | "queued" | "invited";
    status: string | null;
  };
  onAdd: (emails: string[]) => void;
}) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const state = rowState(row.email);
        const initials = row.title.includes("@")
          ? getInitialsFromEmail(row.email)
          : getInitialsFromName(row.title);
        return (
          <li
            key={normalize(row.email)}
            className={`flex items-center gap-3 py-3 ${state.kind !== "available" ? "opacity-80" : ""}`}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
              {row.source === "typed" ? <Mail className="size-4 text-muted-foreground" /> : initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate text-sm font-medium text-foreground">{row.title}</p>
                <SourceTag source={row.source} />
              </div>
              <p className="truncate text-xs text-muted-foreground">{row.subtitle}</p>
            </div>
            {state.kind === "invited" ? (
              <span className="shrink-0 rounded-md bg-muted px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {state.status === "confirmed"
                  ? "Confirmed"
                  : state.status === "declined"
                    ? "Declined"
                    : "Invited"}
              </span>
            ) : state.kind === "queued" ? (
              <span className="shrink-0 rounded-md bg-primary/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
                In queue
              </span>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="shrink-0 rounded-lg"
                onClick={() => onAdd([row.email])}
              >
                <UserPlus className="mr-1.5 size-3.5" />
                Add
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

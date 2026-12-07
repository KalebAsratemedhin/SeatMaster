"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { Armchair, CircleCheck, Download, Search, UserPlus, X } from "lucide-react";
import type { EventInviteResponse } from "@/lib/api/eventsApi";
import { getInitialsFromEmail } from "@/lib/user-display";
import { Button } from "@/components/ui/button";
import { FilterPill, OptionList } from "@/components/ui/filter-pill";
import { Pagination } from "@/components/ui/pagination";
import { REPLY_STYLE, guestName, guestReply, type GuestReply } from "@/components/events/event-organizer-overview";

const REPLY_OPTIONS = [
  { value: "", label: "Any reply" },
  { value: "going", label: "Going" },
  { value: "awaiting", label: "Awaiting" },
  { value: "declined", label: "Declined" },
];
const SEAT_OPTIONS = [
  { value: "", label: "Any seat" },
  { value: "seated", label: "Has a seat" },
  { value: "unseated", label: "No seat yet" },
];

function csvCell(v: string) {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function EventGuestList({
  invites,
  seatIdToLabel,
  eventName,
  onInvite,
  onOpenSeating,
}: {
  invites: EventInviteResponse[];
  seatIdToLabel: Record<string, string>;
  eventName: string;
  onInvite: () => void;
  onOpenSeating: () => void;
}) {
  const [query, setQuery] = useState("");
  const [reply, setReply] = useState("");
  const [seat, setSeat] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const seatLabel = (inv: EventInviteResponse) =>
    inv.seat_id ? (seatIdToLabel[inv.seat_id] ?? "Assigned").replace(" - ", " · ") : null;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...invites]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .filter((inv) => {
        if (q && !inv.email.toLowerCase().includes(q)) return false;
        if (reply && guestReply(inv.status) !== reply) return false;
        if (seat === "seated" && !inv.seat_id) return false;
        if (seat === "unseated" && inv.seat_id) return false;
        return true;
      });
  }, [invites, query, reply, seat]);

  // Back to the first page whenever the filters change.
  const filterKey = `${query}|${reply}|${seat}|${pageSize}`;
  const [pageKey, setPageKey] = useState(filterKey);
  const currentPage = pageKey === filterKey ? page : 0;
  const goTo = (n: number) => {
    setPageKey(filterKey);
    setPage(n);
  };
  const visible = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const filtersActive = !!query.trim() || !!reply || !!seat;

  const exportCsv = () => {
    const lines = [
      ["Email", "Reply", "Seat", "Plus one", "Invited"].join(","),
      ...rows.map((inv) =>
        [
          inv.email,
          REPLY_STYLE[guestReply(inv.status)].label,
          seatLabel(inv) ?? "",
          inv.guest_seat_id ? "Yes" : "",
          format(new Date(inv.created_at), "yyyy-MM-dd"),
        ]
          .map(csvCell)
          .join(",")
      ),
    ];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${eventName.replace(/[^\w\s-]/g, "").trim() || "event"} guests.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (invites.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 px-6 py-16 text-center dark:border-slate-700">
        <p className="font-display text-xl font-medium text-[var(--brand-navy)] dark:text-white">No guests yet.</p>
        <p className="max-w-sm text-sm text-slate-500">
          Paste a few emails or import your spreadsheet. Replies and seats will show up here.
        </p>
        <Button className="mt-2 rounded-xl" onClick={onInvite}>
          <UserPlus className="size-4" />
          Invite guests
        </Button>
      </div>
    );
  }

  return (
    <div>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative flex h-9 w-full items-center sm:w-60">
          <Search className="pointer-events-none absolute left-3 size-4 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guests"
            aria-label="Search guests"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-[var(--brand-navy)] placeholder:text-slate-400 focus:border-[var(--brand-amber)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--brand-amber)]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white [&::-webkit-search-cancel-button]:appearance-none"
          />
        </label>
        <FilterPill
          icon={CircleCheck}
          label={REPLY_OPTIONS.find((o) => o.value === reply)?.label ?? "Any reply"}
          active={!!reply}
          onClear={() => setReply("")}
        >
          {(close) => (
            <OptionList
              options={REPLY_OPTIONS.map((o) => ({
                ...o,
                count: o.value ? invites.filter((i) => guestReply(i.status) === (o.value as GuestReply)).length : invites.length,
              }))}
              value={reply}
              onSelect={(v) => {
                setReply(v);
                close();
              }}
            />
          )}
        </FilterPill>
        <FilterPill
          icon={Armchair}
          label={SEAT_OPTIONS.find((o) => o.value === seat)?.label ?? "Any seat"}
          active={!!seat}
          onClear={() => setSeat("")}
        >
          {(close) => (
            <OptionList
              options={SEAT_OPTIONS}
              value={seat}
              onSelect={(v) => {
                setSeat(v);
                close();
              }}
            />
          )}
        </FilterPill>
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setReply("");
              setSeat("");
            }}
            className="ml-1 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white"
          >
            <X className="size-3.5" />
            Clear
          </button>
        )}
        <button
          type="button"
          onClick={exportCsv}
          className="ml-auto mr-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] hover:text-[var(--brand-amber)] dark:text-white"
        >
          <Download className="size-4" />
          Export
        </button>
        <Button size="sm" className="h-9 rounded-xl" onClick={onInvite}>
          <UserPlus className="size-4" />
          Invite guests
        </Button>
      </div>

      {/* Table */}
      <div className="mt-3.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/40">
              <th className="px-4 py-3">Guest</th>
              <th className="px-4 py-3">Reply</th>
              <th className="hidden px-4 py-3 sm:table-cell">Seat</th>
              <th className="hidden px-4 py-3 md:table-cell">Invited</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                  No guests match those filters.
                </td>
              </tr>
            ) : (
              visible.map((inv) => {
                const r = guestReply(inv.status);
                const label = seatLabel(inv);
                return (
                  <tr
                    key={inv.id}
                    className="border-b border-slate-100 transition-colors last:border-b-0 hover:bg-primary/[0.05] dark:border-slate-800 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {getInitialsFromEmail(inv.email)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--brand-navy)] dark:text-white">{guestName(inv.email)}</p>
                          <p className="truncate text-[13px] text-slate-500">{inv.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${REPLY_STYLE[r].className}`}>
                        {REPLY_STYLE[r].label}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      {label ? (
                        <span className="text-slate-700 dark:text-slate-200">
                          {label}
                          {inv.guest_seat_id && <span className="ml-1.5 text-xs text-slate-500">+1</span>}
                        </span>
                      ) : r === "going" ? (
                        <button
                          type="button"
                          onClick={onOpenSeating}
                          className="font-semibold text-[var(--brand-amber)] underline underline-offset-4 hover:decoration-2"
                        >
                          Assign seat
                        </button>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-[13px] text-slate-500 md:table-cell">
                      {format(new Date(inv.created_at), "MMM d")}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {rows.length > 0 && (
        <div className="mt-4">
          <Pagination
            total={rows.length}
            pageSize={pageSize}
            page={currentPage}
            onPageChange={goTo}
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

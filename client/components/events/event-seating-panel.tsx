"use client";

import { useMemo, useState } from "react";
import {
  useCreateEventTableMutation,
  useUpdateEventTableMutation,
  type EventInviteResponse,
  type EventTableResponse,
} from "@/lib/api/eventsApi";
import { SeatingChartFloor } from "@/components/events/seating-chart-floor";
import { guestName } from "@/components/events/event-organizer-overview";
import { Button } from "@/components/ui/button";
import { Copy, LayoutGrid, Loader2, Minus, Plus, Trash2, UserRoundX } from "lucide-react";

type Shape = "round" | "rectangular" | "grid";

const SHAPES: { id: Shape; label: string; hint: string }[] = [
  { id: "round", label: "Round", hint: "Banquet table" },
  { id: "rectangular", label: "Long", hint: "Rectangular table" },
  { id: "grid", label: "Rows", hint: "Theatre seating" },
];

function ShapeGlyph({ shape, className = "" }: { shape: Shape; className?: string }) {
  if (shape === "round") {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden>
        <circle cx="16" cy="16" r="7.5" fill="currentColor" opacity=".18" stroke="currentColor" strokeWidth="1.5" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle
            key={a}
            cx={16 + 12 * Math.cos((a * Math.PI) / 180)}
            cy={16 + 12 * Math.sin((a * Math.PI) / 180)}
            r="2.2"
            fill="currentColor"
          />
        ))}
      </svg>
    );
  }
  if (shape === "rectangular") {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden>
        <rect x="6" y="11" width="20" height="10" rx="2" fill="currentColor" opacity=".18" stroke="currentColor" strokeWidth="1.5" />
        {[10, 16, 22].map((x) => (
          <g key={x}>
            <circle cx={x} cy="6.5" r="2.2" fill="currentColor" />
            <circle cx={x} cy="25.5" r="2.2" fill="currentColor" />
          </g>
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      {[9, 16, 23].map((y) =>
        [7, 13, 19, 25].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill="currentColor" />)
      )}
    </svg>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const btn =
    "flex size-8 items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-white";
  return (
    <label className="flex items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-300">
      {label}
      <span className="flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
        <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(clamp(value - 1))} aria-label={`Fewer ${label.toLowerCase()}`}>
          <Minus className="size-3.5" />
        </button>
        <input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(clamp(parseInt(e.target.value, 10) || min))}
          className="h-8 w-11 border-x border-slate-200 bg-transparent text-center text-sm tabular-nums text-slate-900 [appearance:textfield] focus:outline-none dark:border-slate-700 dark:text-white [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(clamp(value + 1))} aria-label={`More ${label.toLowerCase()}`}>
          <Plus className="size-3.5" />
        </button>
      </span>
    </label>
  );
}

function Stat({ label, value, accent }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-0.5 font-display text-2xl font-semibold tabular-nums ${accent ? "text-primary" : "text-[var(--brand-navy)] dark:text-white"}`}>
        {value}
      </p>
    </div>
  );
}

function duplicateBody(source: EventTableResponse) {
  const shape = (source.shape || "round").toLowerCase() as Shape;
  return shape === "grid"
    ? { shape: "grid" as const, rows: source.rows || 2, columns: source.columns || 3 }
    : { shape, capacity: source.capacity || 6 };
}

/** Organizer seating workspace: totals, a table builder, the table list and the floor plan. */
export function EventSeatingPanel({
  eventId,
  tables,
  invites,
  onDeleteTable,
}: {
  eventId: string;
  tables: EventTableResponse[];
  invites: EventInviteResponse[];
  onDeleteTable: (tableId: string) => void;
}) {
  const [createTable, { isLoading: isCreating }] = useCreateEventTableMutation();
  const [updateTable] = useUpdateEventTableMutation();
  const [shape, setShape] = useState<Shape>("round");
  const [capacity, setCapacity] = useState(8);
  const [rows, setRows] = useState(3);
  const [columns, setColumns] = useState(6);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const sorted = useMemo(() => [...tables].sort((a, b) => a.display_order - b.display_order), [tables]);

  const stats = useMemo(() => {
    let seats = 0;
    let taken = 0;
    for (const t of tables) {
      seats += t.seats.length || t.capacity;
      taken += t.seats.filter((s) => s.invite_id != null).length;
    }
    const going = invites.filter((i) => ["confirmed", "accepted"].includes(i.status.toLowerCase()));
    const unseated = going.filter((i) => !i.seat_id).length;
    return { seats, taken, open: Math.max(0, seats - taken), unseated };
  }, [tables, invites]);

  const guestBySeat = useMemo(() => {
    const m = new Map<string, string>();
    for (const inv of invites) {
      if (inv.seat_id) m.set(inv.seat_id, guestName(inv.email) || inv.email);
    }
    return m;
  }, [invites]);

  const newSeats = shape === "grid" ? rows * columns : capacity;

  const addTable = () => {
    const body = shape === "grid" ? { shape, rows, columns } : { shape, capacity };
    createTable({ eventId, body })
      .unwrap()
      .then((created) => setSelectedId(created.id))
      .catch(() => {});
  };

  const duplicate = (source: EventTableResponse) => {
    const x = Math.min(92, (source.position_x ?? 40) + 8);
    const y = Math.min(90, (source.position_y ?? 40) + 8);
    createTable({ eventId, body: duplicateBody(source) })
      .unwrap()
      .then((created) => {
        setSelectedId(created.id);
        return updateTable({ eventId, tableId: created.id, body: { position_x: x, position_y: y } }).unwrap();
      })
      .catch(() => {});
  };

  const fillPct = stats.seats ? Math.round((stats.taken / stats.seats) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900/60">
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Stat label="Tables" value={tables.length} />
          <Stat label="Seats" value={stats.seats} />
          <Stat label="Seated" value={stats.taken} accent />
          <Stat label="Open" value={stats.open} />
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${fillPct}%` }} />
          </div>
          <span className="text-xs tabular-nums text-slate-500">{fillPct}% filled</span>
        </div>
        {stats.unseated > 0 && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[var(--brand-amber)]">
            <UserRoundX className="size-3.5" />
            {stats.unseated} going {stats.unseated === 1 ? "guest hasn't" : "guests haven't"} picked a seat yet
            {stats.unseated > stats.open && ". Add more seats to fit them"}
          </p>
        )}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Sidebar: builder + list */}
        <aside className="space-y-5 lg:sticky lg:top-4">
          <form
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60"
            onSubmit={(e) => {
              e.preventDefault();
              addTable();
            }}
          >
            <p className="text-sm font-semibold text-[var(--brand-navy)] dark:text-white">Add to floor</p>
            <div role="radiogroup" aria-label="Table shape" className="grid grid-cols-3 gap-2">
              {SHAPES.map((s) => {
                const active = shape === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={s.hint}
                    onClick={() => setShape(s.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition ${
                      active
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:border-slate-700 dark:hover:text-white"
                    }`}
                  >
                    <ShapeGlyph shape={s.id} className="size-8" />
                    {s.label}
                  </button>
                );
              })}
            </div>
            {shape === "grid" ? (
              <div className="space-y-2">
                <Stepper label="Rows" value={rows} min={1} max={100} onChange={setRows} />
                <Stepper label="Seats per row" value={columns} min={1} max={100} onChange={setColumns} />
              </div>
            ) : (
              <Stepper label="Seats" value={capacity} min={1} max={50} onChange={setCapacity} />
            )}
            <Button type="submit" className="w-full rounded-xl" disabled={isCreating}>
              {isCreating ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              Add {shape === "grid" ? "seating area" : "table"} · {newSeats} seats
            </Button>
          </form>

          {sorted.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/60">
              <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-[var(--brand-navy)] dark:border-slate-800 dark:text-white">
                On the floor
              </p>
              <ul className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {sorted.map((t) => {
                  const taken = t.seats.filter((s) => s.invite_id != null).length;
                  const pct = t.capacity ? Math.min(100, (taken / t.capacity) * 100) : 0;
                  const active = selectedId === t.id;
                  return (
                    <li key={t.id} className={`group flex items-center gap-3 px-3 py-2.5 ${active ? "bg-primary/5" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}>
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        onClick={() => setSelectedId(active ? null : t.id)}
                      >
                        <ShapeGlyph shape={(t.shape || "round") as Shape} className={`size-6 shrink-0 ${active ? "text-primary" : "text-slate-400"}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">{t.name}</span>
                          <span className="mt-1 flex items-center gap-2">
                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                            </span>
                            <span className="text-[11px] tabular-nums text-slate-500">
                              {taken}/{t.capacity}
                            </span>
                          </span>
                        </span>
                      </button>
                      <span className="flex shrink-0 gap-0.5 opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                        <button
                          type="button"
                          className="flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                          onClick={() => duplicate(t)}
                          aria-label={`Duplicate ${t.name}`}
                          title="Duplicate"
                        >
                          <Copy className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          className="flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50"
                          onClick={() => onDeleteTable(t.id)}
                          aria-label={`Delete ${t.name}`}
                          title="Delete"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>

        {/* Floor plan */}
        {tables.length > 0 ? (
          <SeatingChartFloor
            tables={tables}
            showDelete
            selectedTableId={selectedId}
            onSelectTable={setSelectedId}
            seatGuestLabel={(seatId) => guestBySeat.get(seatId)}
            onDeleteTable={onDeleteTable}
            onDuplicateTable={duplicate}
            onPositionChange={(tableId, x, y) => {
              updateTable({ eventId, tableId, body: { position_x: x, position_y: y } }).catch(() => {});
            }}
          />
        ) : (
          <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <LayoutGrid className="size-6" />
            </div>
            <p className="mt-4 font-display text-lg font-semibold text-[var(--brand-navy)] dark:text-white">Your floor is empty</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Pick a table shape on the left and add it. Drag tables into place. Guests choose their seat when they RSVP.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

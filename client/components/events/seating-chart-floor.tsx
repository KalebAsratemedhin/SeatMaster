"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { EventTableResponse } from "@/lib/api/eventsApi";
import {
  FLOOR_TOP,
  PLAN_H,
  PLAN_W,
  SEAT_R,
  clampToFloor,
  footprintsOverlap,
  pctToPlan,
  planToPct,
  tableGeometry,
  type Point,
  type TableFootprint,
  type TableGeometry,
} from "@/lib/seatingLayout";

type SeatingChartFloorProps = {
  tables: EventTableResponse[];
  selectable?: boolean;
  selectedSeatIds?: string[];
  onSeatSelect?: (seatId: string) => void;
  currentInviteId?: string | null;
  showDelete?: boolean;
  onDeleteTable?: (tableId: string) => void;
  onPositionChange?: (tableId: string, x: number, y: number) => void;
  /** Duplicate a table (shape/capacity); parent creates via API. */
  onDuplicateTable?: (source: EventTableResponse) => void;
  /** Controlled table selection (optional; falls back to internal state). */
  selectedTableId?: string | null;
  onSelectTable?: (tableId: string | null) => void;
  /** Who sits in a seat (organizer view): shown as initials and on hover. */
  seatGuestLabel?: (seatId: string) => string | undefined;
};

type TableClipboard = {
  shape: EventTableResponse["shape"];
  capacity: number;
  rows?: number | null;
  columns?: number | null;
};

/** Live drag, in plan units. */
type DragState = {
  tableId: string;
  x: number;
  y: number;
  originX: number;
  originY: number;
  /** Table centre − pointer at grab, so tables don't jump to the cursor. */
  grabDX: number;
  grabDY: number;
  valid: boolean;
};

type Hover = { tableId: string; seatId: string };

/** Graph-paper cell, matching the landing page's floor plan. */
const GRID = 26;
/** Narrowest the plan is drawn, so seats stay tappable; narrower screens scroll. */
const MIN_RENDER_PX = 600;

function sortedSeats(t: EventTableResponse) {
  return [...t.seats].sort((a, b) => a.display_order - b.display_order);
}

function initials(name: string) {
  return name
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function fit(text: string, maxChars: number) {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

function geometryFor(t: EventTableResponse): TableGeometry {
  return tableGeometry(t.shape, t.seats.length || t.capacity, t.rows, t.columns);
}

export function SeatingChartFloor({
  tables,
  selectable = false,
  selectedSeatIds = [],
  onSeatSelect,
  currentInviteId = null,
  showDelete = false,
  onDeleteTable,
  onPositionChange,
  onDuplicateTable,
  selectedTableId: selectedTableIdProp,
  onSelectTable,
  seatGuestLabel,
}: SeatingChartFloorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const paperId = `seating-paper-${useId().replace(/:/g, "")}`;
  const [drag, setDrag] = useState<DragState | null>(null);
  /** Optimistic positions (stored %), until the server echoes them back. */
  const [positionOverrides, setPositionOverrides] = useState<Record<string, Point>>({});
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<TableClipboard | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  const canMove = showDelete && !!onPositionChange;
  const canEditLayout = showDelete && (!!onPositionChange || !!onDuplicateTable);

  const selectedTableId = selectedTableIdProp !== undefined ? selectedTableIdProp : internalSelectedId;
  const setSelectedTableId = useCallback(
    (tableId: string | null) => {
      setInternalSelectedId(tableId);
      onSelectTable?.(tableId);
    },
    [onSelectTable]
  );

  const dragRef = useRef<DragState | null>(null);
  const pendingDragRef = useRef<DragState | null>(null);
  const dragRafRef = useRef<number | null>(null);
  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  // Drop optimistic overrides once server positions catch up (queued to avoid sync setState-in-effect).
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setPositionOverrides((prev) => {
        let changed = false;
        const next = { ...prev };
        const ids = new Set(tables.map((t) => t.id));
        for (const t of tables) {
          const o = next[t.id];
          if (
            o &&
            t.position_x != null &&
            t.position_y != null &&
            Math.abs(t.position_x - o.x) < 0.05 &&
            Math.abs(t.position_y - o.y) < 0.05
          ) {
            delete next[t.id];
            changed = true;
          }
        }
        for (const id of Object.keys(next)) {
          if (!ids.has(id)) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [tables]);

  /** Tables at rest, with geometry and centre in plan units. */
  const baseItems = useMemo(() => {
    return [...tables]
      .sort((a, b) => a.display_order - b.display_order)
      .map((t, index) => {
        const geo = geometryFor(t);
        const override = positionOverrides[t.id];
        const hasPosition =
          t.position_x != null && t.position_y != null && (t.position_x !== 0 || t.position_y !== 0);
        const pct =
          override ??
          (hasPosition
            ? { x: t.position_x!, y: t.position_y! }
            : { x: 20 + (index % 4) * 22, y: 25 + Math.floor(index / 4) * 25 });
        const c = clampToFloor(pctToPlan(pct.x, pct.y), geo.w, geo.h);
        return { t, geo, x: c.x, y: c.y };
      });
  }, [tables, positionOverrides]);

  const items = useMemo(() => {
    if (!drag) return baseItems;
    return baseItems.map((item) => (item.t.id === drag.tableId ? { ...item, x: drag.x, y: drag.y } : item));
  }, [baseItems, drag]);

  const restingRef = useRef<Map<string, TableFootprint>>(new Map());
  useEffect(() => {
    restingRef.current = new Map(baseItems.map(({ t, geo, x, y }) => [t.id, { x, y, w: geo.w, h: geo.h }]));
  }, [baseItems]);

  const clientToPlan = useCallback((clientX: number, clientY: number): Point => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return { x: PLAN_W / 2, y: PLAN_H / 2 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, tableId: string, x: number, y: number) => {
      if (!canEditLayout) return;
      e.stopPropagation();
      setSelectedTableId(tableId);
      if (!canMove || e.button !== 0) return;
      e.preventDefault();
      const pointer = clientToPlan(e.clientX, e.clientY);
      setHover(null);
      setDrag({ tableId, x, y, originX: x, originY: y, grabDX: x - pointer.x, grabDY: y - pointer.y, valid: true });
    },
    [canEditLayout, canMove, clientToPlan, setSelectedTableId]
  );

  const copySelected = useCallback(() => {
    const t = tables.find((x) => x.id === selectedTableId);
    if (t) setClipboard({ shape: t.shape, capacity: t.capacity, rows: t.rows, columns: t.columns });
  }, [tables, selectedTableId]);

  const pasteClipboard = useCallback(() => {
    if (!clipboard || !onDuplicateTable) return;
    const source = tables.find((x) => x.id === selectedTableId) ?? tables[0];
    if (!source) return;
    onDuplicateTable({
      ...source,
      shape: clipboard.shape,
      capacity: clipboard.capacity,
      rows: clipboard.rows ?? undefined,
      columns: clipboard.columns ?? undefined,
    });
  }, [clipboard, onDuplicateTable, tables, selectedTableId]);

  useEffect(() => {
    if (!canEditLayout) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "Escape") {
        setSelectedTableId(null);
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "c") {
        e.preventDefault();
        copySelected();
      } else if (mod && key === "v") {
        e.preventDefault();
        pasteClipboard();
      } else if (mod && key === "d" && selectedTableId && onDuplicateTable) {
        e.preventDefault();
        const t = tables.find((x) => x.id === selectedTableId);
        if (t) onDuplicateTable(t);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEditLayout, copySelected, pasteClipboard, selectedTableId, setSelectedTableId, onDuplicateTable, tables]);

  const dragTableId = drag?.tableId ?? null;
  useEffect(() => {
    if (!dragTableId || !canMove) return;

    const overlaps = (tableId: string, x: number, y: number) => {
      const moving = restingRef.current.get(tableId);
      if (!moving) return false;
      const candidate = { ...moving, x, y };
      for (const [id, other] of restingRef.current) {
        if (id !== tableId && footprintsOverlap(candidate, other)) return true;
      }
      return false;
    };

    const flush = () => {
      dragRafRef.current = null;
      if (pendingDragRef.current) setDrag(pendingDragRef.current);
    };

    const onMove = (e: PointerEvent) => {
      const current = pendingDragRef.current ?? dragRef.current;
      const resting = current && restingRef.current.get(current.tableId);
      if (!current || !resting) return;
      const pointer = clientToPlan(e.clientX, e.clientY);
      const next = clampToFloor({ x: pointer.x + current.grabDX, y: pointer.y + current.grabDY }, resting.w, resting.h);
      pendingDragRef.current = { ...current, x: next.x, y: next.y, valid: !overlaps(current.tableId, next.x, next.y) };
      if (dragRafRef.current == null) dragRafRef.current = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (dragRafRef.current != null) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      const current = pendingDragRef.current ?? dragRef.current;
      pendingDragRef.current = null;
      setDrag(null);
      if (!current || !current.valid) return;
      if (Math.abs(current.x - current.originX) < 1 && Math.abs(current.y - current.originY) < 1) return;
      const pct = planToPct({ x: current.x, y: current.y });
      setPositionOverrides((prev) => ({ ...prev, [current.tableId]: pct }));
      onPositionChange?.(current.tableId, pct.x, pct.y);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (dragRafRef.current != null) cancelAnimationFrame(dragRafRef.current);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragTableId, canMove, clientToPlan, onPositionChange]);

  // Bring a table picked from outside the floor (e.g. a side list) into view.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selectedTableIdProp) return;
    const el = scrollRef.current?.querySelector(`[data-table-id="${CSS.escape(selectedTableIdProp)}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [selectedTableIdProp]);

  const selectedTable = tables.find((t) => t.id === selectedTableId) ?? null;

  type SeatState = "mine" | "taken" | "open";
  const seatState = (seat: EventTableResponse["seats"][number]): SeatState => {
    if (selectable && selectedSeatIds.includes(seat.id)) return "mine";
    if (currentInviteId != null && seat.invite_id === currentInviteId) {
      // While picking, the guest's old seat only counts as theirs if it's still selected.
      return selectable ? "open" : "mine";
    }
    return seat.invite_id != null ? "taken" : "open";
  };

  /** Hover label, drawn above the seat like on the landing page. */
  const tip = (() => {
    if (!hover || drag) return null;
    const item = items.find((i) => i.t.id === hover.tableId);
    if (!item) return null;
    const seats = sortedSeats(item.t);
    const idx = seats.findIndex((s) => s.id === hover.seatId);
    const seat = seats[idx];
    const pos = item.geo.seats[idx];
    if (!seat || !pos) return null;
    const state = seatState(seat);
    const who =
      state === "mine"
        ? selectable
          ? "Your pick"
          : "Your seat"
        : state === "taken"
          ? (seatGuestLabel?.(seat.id) ?? "Taken")
          : "Open seat";
    const text = `${who} · ${item.t.name}, seat ${seat.label}`;
    const width = text.length * 6.2 + 20;
    const x = Math.min(PLAN_W - width / 2 - 4, Math.max(width / 2 + 4, item.x + pos.x));
    const y = Math.max(28, item.y + pos.y - SEAT_R - 8);
    return { x, y, text, width, open: state === "open" };
  })();

  const renderSeats = (t: EventTableResponse, geo: TableGeometry) =>
    sortedSeats(t).map((seat, i) => {
      const p = geo.seats[i];
      if (!p) return null;
      const state = seatState(seat);
      const canPick = selectable && state !== "taken";
      const guest = state === "taken" ? seatGuestLabel?.(seat.id) : undefined;
      const isHover = hover?.seatId === seat.id;
      return (
        <g
          key={seat.id}
          role={canPick ? "button" : undefined}
          tabIndex={canPick ? 0 : undefined}
          aria-label={`${t.name}, seat ${seat.label}: ${state === "taken" ? "taken" : state === "mine" ? "selected" : "open"}`}
          aria-pressed={canPick ? state === "mine" : undefined}
          className={`outline-none ${canPick ? "cursor-pointer" : ""}`}
          onPointerEnter={() => setHover({ tableId: t.id, seatId: seat.id })}
          onPointerLeave={() => setHover((h) => (h?.seatId === seat.id ? null : h))}
          onFocus={() => setHover({ tableId: t.id, seatId: seat.id })}
          onBlur={() => setHover(null)}
          onClick={() => canPick && onSeatSelect?.(seat.id)}
          onKeyDown={(e) => {
            if (canPick && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              onSeatSelect?.(seat.id);
            }
          }}
        >
          {state === "mine" && (
            <circle cx={p.x} cy={p.y} r={SEAT_R + 4} strokeWidth={1.5} className="fp-ring fill-none stroke-[var(--brand-amber)]" />
          )}
          {isHover && state !== "mine" && (
            <circle
              cx={p.x}
              cy={p.y}
              r={SEAT_R + 4}
              strokeWidth={1.5}
              className={`fp-ring fill-none ${
                state === "open" ? "stroke-[var(--brand-amber)]" : "stroke-[var(--brand-navy)] dark:stroke-slate-200"
              }`}
            />
          )}
          <circle
            cx={p.x}
            cy={p.y}
            r={SEAT_R}
            strokeWidth={1}
            className={`transition-colors duration-200 ${
              state === "mine"
                ? "fill-[var(--brand-amber)] stroke-[var(--brand-amber)]"
                : state === "taken"
                  ? "fill-[var(--brand-navy)] stroke-[var(--brand-navy)] dark:fill-slate-300 dark:stroke-slate-300"
                  : isHover && canPick
                    ? "fill-white stroke-[var(--brand-amber)] dark:fill-slate-900"
                    : "fill-white stroke-slate-400 [stroke-dasharray:2_2] dark:fill-slate-900"
            }`}
          />
          {(guest || state === "mine") && (
            <text
              x={p.x}
              y={p.y + 2.8}
              textAnchor="middle"
              className={`pointer-events-none text-[7.5px] font-bold tracking-tight ${
                state === "mine" ? "fill-white" : "fill-white dark:fill-[var(--brand-navy)]"
              }`}
            >
              {state === "mine" ? (selectable ? "✓" : "You") : initials(guest!)}
            </text>
          )}
        </g>
      );
    });

  const renderTable = (t: EventTableResponse, geo: TableGeometry, isSelected: boolean, invalid: boolean) => {
    const taken = t.seats.filter((s) => s.invite_id != null).length;
    const surface = invalid
      ? "fill-red-50 stroke-red-400 dark:fill-red-950/40"
      : isSelected
        ? "fill-[var(--brand-amber-light)] stroke-[var(--brand-amber)]"
        : `fill-[var(--surface-warm)] stroke-slate-300 dark:stroke-slate-600 ${
            canEditLayout ? "group-hover/table:stroke-slate-500" : ""
          }`;
    const nameClass = `pointer-events-none font-display transition-colors ${
      isSelected ? "fill-[var(--brand-amber)]" : "fill-slate-600 dark:fill-slate-300"
    }`;
    const countClass = "pointer-events-none text-[9px] tabular-nums fill-slate-400";
    const strokeWidth = isSelected || invalid ? 1.5 : 1;

    if (geo.kind === "grid") {
      return (
        <>
          <rect
            x={-geo.w / 2}
            y={-geo.h / 2}
            width={geo.w}
            height={geo.h}
            rx={2}
            strokeWidth={strokeWidth}
            className={`${surface} transition-colors duration-300`}
          />
          <text x={-geo.w / 2 + 8} y={-geo.h / 2 + 15} className={`${nameClass} text-[12px]`}>
            {fit(t.name, Math.max(3, Math.floor((geo.w - 44) / 6.5)))}
          </text>
          <text x={geo.w / 2 - 8} y={-geo.h / 2 + 15} textAnchor="end" className={countClass}>
            {taken}/{t.capacity}
          </text>
        </>
      );
    }
    const labelWidth = geo.kind === "round" ? geo.tableR * 1.7 : geo.tableW - 12;
    return (
      <>
        {geo.kind === "round" ? (
          <circle r={geo.tableR} strokeWidth={strokeWidth} className={`${surface} transition-colors duration-300`} />
        ) : (
          <rect
            x={-geo.tableW / 2}
            y={-geo.tableH / 2}
            width={geo.tableW}
            height={geo.tableH}
            rx={2}
            strokeWidth={strokeWidth}
            className={`${surface} transition-colors duration-300`}
          />
        )}
        <text y={geo.kind === "round" ? 1 : 0} textAnchor="middle" className={`${nameClass} text-[13px]`}>
          {fit(t.name, Math.max(3, Math.floor(labelWidth / 7)))}
        </text>
        <text y={geo.kind === "round" ? 14 : 12} textAnchor="middle" className={countClass}>
          {taken}/{t.capacity}
        </text>
      </>
    );
  };

  const toolbarBtn =
    "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white";

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
      {canEditLayout && selectedTable && (
        <div className="absolute right-3 top-3 z-10 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white/95 p-0.5 shadow-md backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <span className="max-w-32 truncate px-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            {selectedTable.name}
          </span>
          <span className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-700" />
          {onDuplicateTable && (
            <>
              <button type="button" className={toolbarBtn} onClick={() => onDuplicateTable(selectedTable)}>
                Duplicate
              </button>
              <button type="button" className={toolbarBtn} onClick={copySelected}>
                Copy
              </button>
              <button type="button" className={toolbarBtn} disabled={!clipboard} onClick={pasteClipboard}>
                Paste
              </button>
            </>
          )}
          {onDeleteTable && (
            <button
              type="button"
              className={`${toolbarBtn} text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50`}
              onClick={() => onDeleteTable(selectedTable.id)}
            >
              Delete
            </button>
          )}
        </div>
      )}

      <div ref={scrollRef} className="scrollbar-thin overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${PLAN_W} ${PLAN_H}`}
          className={`block h-auto w-full select-none ${drag ? "cursor-grabbing" : ""}`}
          style={{ minWidth: MIN_RENDER_PX, touchAction: canMove ? "none" : undefined }}
          role="group"
          aria-label={selectable ? "Seating plan. Choose an open seat." : "Seating plan"}
          onPointerDown={(e) => {
            if (canEditLayout && !(e.target as Element).closest("[data-table-id]")) setSelectedTableId(null);
          }}
        >
          <defs>
            <pattern id={paperId} width={GRID} height={GRID} patternUnits="userSpaceOnUse">
              <path
                d={`M ${GRID} 0 L 0 0 0 ${GRID}`}
                fill="none"
                strokeWidth={1}
                className="stroke-slate-400/25 dark:stroke-slate-600/30"
              />
            </pattern>
          </defs>
          <rect width={PLAN_W} height={PLAN_H} fill={`url(#${paperId})`} />

          {/* Stage */}
          <rect
            x={PLAN_W / 2 - 90}
            y={(FLOOR_TOP - 26) / 2}
            width={180}
            height={26}
            rx={2}
            className="fill-[var(--brand-navy)] dark:fill-slate-700"
          />
          <text
            x={PLAN_W / 2}
            y={FLOOR_TOP / 2 + 4}
            textAnchor="middle"
            className="fill-white text-[10px] font-semibold tracking-[0.3em]"
          >
            STAGE
          </text>

          {items.map(({ t, geo, x, y }) => {
            const isDragging = drag?.tableId === t.id;
            const isSelected = canEditLayout && selectedTableId === t.id;
            return (
              <g
                key={t.id}
                data-table-id={t.id}
                transform={`translate(${x} ${y})`}
                className={`group/table ${canMove ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""}`}
                style={{ opacity: isDragging ? 0.92 : 1 }}
                onPointerDown={(e) => handlePointerDown(e, t.id, x, y)}
              >
                {/* Invisible hit area so the whole footprint is draggable. */}
                {canEditLayout && (
                  <rect x={-geo.w / 2} y={-geo.h / 2} width={geo.w} height={geo.h} fill="transparent" />
                )}
                {renderTable(t, geo, isSelected, isDragging && !(drag?.valid ?? true))}
                {renderSeats(t, geo)}
              </g>
            );
          })}

          {tip && (
            <g className="pointer-events-none" aria-hidden>
              <rect
                x={tip.x - tip.width / 2}
                y={tip.y - 20}
                width={tip.width}
                height={20}
                rx={2}
                className="fill-[var(--brand-navy)] dark:fill-slate-200"
              />
              <text
                x={tip.x}
                y={tip.y - 6.5}
                textAnchor="middle"
                className={`text-[11px] ${tip.open ? "italic" : "font-medium"} fill-white dark:fill-[var(--brand-navy)]`}
              >
                {tip.text}
              </text>
            </g>
          )}
        </svg>
        <p className="sr-only" aria-live="polite">
          {tip?.text ?? ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full bg-[var(--brand-navy)] dark:bg-slate-300" />
            Taken
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-3 rounded-full border border-dashed border-slate-400 bg-white dark:bg-slate-900" />
            Open
          </span>
          {(selectable || currentInviteId) && (
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-[var(--brand-amber)]" />
              {selectable ? "Your pick" : "Your seat"}
            </span>
          )}
        </div>
        {drag && !drag.valid ? (
          <p className="font-medium text-red-600">Too close to another table</p>
        ) : selectable ? (
          <p>Tap an open seat to choose it.</p>
        ) : canMove ? (
          <p>Drag tables to arrange · Esc to deselect · ⌘/Ctrl+D duplicates</p>
        ) : null}
      </div>
    </div>
  );
}

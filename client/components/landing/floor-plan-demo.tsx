"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

type Table = { x: number; y: number };
type Layout = { w: number; h: number; tables: Table[] };

const SEATS_PER_TABLE = 8;
const TABLE_R = 30;
const SEAT_ORBIT = 48;
const SEAT_R = 9;

/** Eight tables on wider screens, six on phones. */
const LAYOUTS: Record<"wide" | "narrow", Layout> = {
  wide: { w: 700, h: 380, tables: [140, 295].flatMap((y) => [101, 267, 433, 599].map((x) => ({ x, y }))) },
  narrow: { w: 520, h: 380, tables: [140, 295].flatMap((y) => [95, 260, 425].map((x) => ({ x, y }))) },
};

/**
 * On wide screens the panel stretches to the full section width, but tables keep the size they
 * have when the plan is drawn REFERENCE_PX wide: the extra width becomes empty floor on either side.
 */
const REFERENCE_PX = 920;

/** Top edge of the stage, in plan units. */
const STAGE_Y = 22;

/** Seats left open per table, so there's always somewhere to sit. */
const OPEN_PATTERN: number[][] = [[2, 6], [5], [1, 4], [3, 7], [6], [0, 5], [4], [1, 6]];
const openSeats = (t: number) => OPEN_PATTERN[t % OPEN_PATTERN.length];

const NAMES = [
  "Amara Okafor", "Liam Chen", "Sofia Rossi", "Noah Haile", "Maya Patel", "Ethan Brooks",
  "Zara Ahmed", "Lucas Meyer", "Hana Tesfaye", "Oliver Grant", "Leila Haddad", "Mateo Silva",
  "Ines Laurent", "Daniel Kim", "Ruth Alemu", "Felix Wagner", "Priya Nair", "Samuel Reed",
  "Yara Nasser", "Jonah Pike", "Clara Lind", "Tomas Novak", "Aisha Bello", "Henry Walsh",
  "Mira Sato", "Elias Berg", "Nora Quinn", "Kofi Mensah", "Lena Vogel", "Omar Farouk",
  "Grace Owens", "Dawit Bekele", "Elena Ruiz", "Isaac Moore", "Selam Girma", "Theo Park",
  "Ada Nwosu", "Victor Hale", "Marcus Bell", "Saba Yohannes", "Julien Moreau", "Keiko Tanaka",
  "Rafael Ortiz", "Abena Asante", "Nils Holm", "Farah Khan", "Chloe Martin", "Tariq Aziz",
  "Esme Clarke", "Bruno Costa", "Imani Brooks", "Arjun Rao",
];

type SeatRef = { table: number; seat: number };

function seatPos(table: Table, s: number) {
  const a = ((s * 360) / SEATS_PER_TABLE - 90) * (Math.PI / 180);
  return { x: table.x + SEAT_ORBIT * Math.cos(a), y: table.y + SEAT_ORBIT * Math.sin(a) };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

const DEFAULT_YOU: SeatRef = { table: 1, seat: openSeats(1)[0] };

export function FloorPlanDemo() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelPx, setPanelPx] = useState(REFERENCE_PX);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setPanelPx(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const base = wide ? LAYOUTS.wide : LAYOUTS.narrow;
  const h = base.h;
  const w = wide ? Math.max(base.w, (panelPx * base.w) / REFERENCE_PX) : base.w;
  const offsetX = (w - base.w) / 2;
  const tables = useMemo(() => base.tables.map((t) => ({ x: t.x + offsetX, y: t.y })), [base, offsetX]);

  /** occupant[t][s] = guest name, or null when the seat is open. */
  const occupant = useMemo(() => {
    let n = 0;
    return tables.map((_, t) =>
      Array.from({ length: SEATS_PER_TABLE }, (_, s) => (openSeats(t).includes(s) ? null : NAMES[n++ % NAMES.length]))
    );
  }, [tables]);

  const [youRaw, setYou] = useState<SeatRef>(DEFAULT_YOU);
  const you = youRaw.table < tables.length ? youRaw : DEFAULT_YOU;
  const [hover, setHover] = useState<SeatRef | null>(null);
  const [name, setName] = useState("");
  const displayName = name.trim();
  const isYou = (t: number, s: number) => you.table === t && you.seat === s;

  const moveToTable = (t: number) => {
    if (t !== you.table) setYou({ table: t, seat: openSeats(t)[0] });
  };

  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  /** Everyone at your table, or guests matching the search across the room. */
  const finderRows = useMemo(() => {
    if (!q) {
      return occupant[you.table]
        .map((guest, seat) => (guest ? { guest, table: you.table, seat } : null))
        .filter((r): r is { guest: string; table: number; seat: number } => r !== null);
    }
    const rows: { guest: string; table: number; seat: number }[] = [];
    occupant.forEach((seats, table) =>
      seats.forEach((guest, seat) => {
        if (guest && guest.toLowerCase().includes(q)) rows.push({ guest, table, seat });
      })
    );
    return rows.slice(0, 6);
  }, [q, occupant, you.table]);

  /** Small label drawn above the hovered seat. */
  const tip = (() => {
    if (!hover || hover.table >= tables.length) return null;
    const p = seatPos(tables[hover.table], hover.seat);
    const occ = occupant[hover.table][hover.seat];
    const text = isYou(hover.table, hover.seat) ? displayName || "You" : occ ?? "Open seat";
    const width = text.length * 6.6 + 20;
    const x = Math.min(w - width / 2 - 4, Math.max(width / 2 + 4, p.x));
    return { x, y: p.y - SEAT_R - 10, text, width, open: !occ && !isYou(hover.table, hover.seat) };
  })();

  /** Distance from the top of the plan to the top of the stage, so the place card can line up with it. */
  const stageTopPx = (STAGE_Y * panelPx) / w;

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-[minmax(0,920px)_minmax(0,1fr)] lg:gap-x-12"
      style={{ "--stage-top": `${stageTopPx}px` } as React.CSSProperties}
    >
      <div ref={panelRef} className="relative">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="block h-auto w-full select-none"
          role="group"
          aria-label="Interactive seating plan. Choose a table or an open seat to move your place card."
        >

          {/* Stage */}
          <rect x={w / 2 - 90} y={STAGE_Y} width="180" height="26" rx="2" className="fill-[var(--brand-navy)] dark:fill-slate-700" />
          <text x={w / 2} y="39.5" textAnchor="middle" className="fill-white text-[10px] font-semibold tracking-[0.3em]">
            STAGE
          </text>

          {tables.map((tb, t) => {
            const selected = t === you.table;
            return (
              <g key={t}>
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`Move to table ${t + 1}`}
                  aria-pressed={selected}
                  onClick={() => moveToTable(t)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      moveToTable(t);
                    }
                  }}
                  className="group/table cursor-pointer outline-none"
                >
                  <circle
                    cx={tb.x}
                    cy={tb.y}
                    r={TABLE_R}
                    strokeWidth={selected ? 1.5 : 1}
                    className={`transition-colors duration-300 ${
                      selected
                        ? "fill-[var(--brand-amber-light)] stroke-[var(--brand-amber)]"
                        : "fill-[var(--surface-warm)] stroke-slate-300 group-hover/table:stroke-slate-500 group-focus-visible/table:stroke-[var(--brand-amber)] dark:stroke-slate-600"
                    }`}
                  />
                  <text
                    x={tb.x}
                    y={tb.y + 6}
                    textAnchor="middle"
                    className={`pointer-events-none font-display text-[17px] transition-colors ${
                      selected ? "fill-[var(--brand-amber)]" : "fill-slate-500 dark:fill-slate-400"
                    }`}
                  >
                    {t + 1}
                  </text>
                </g>

                {Array.from({ length: SEATS_PER_TABLE }, (_, s) => {
                  const p = seatPos(tb, s);
                  const occ = occupant[t][s];
                  const mine = isYou(t, s);
                  const open = !occ && !mine;
                  return (
                    <g
                      key={s}
                      onMouseEnter={() => setHover({ table: t, seat: s })}
                      onMouseLeave={() => setHover(null)}
                      onClick={() => open && setYou({ table: t, seat: s })}
                      className={open ? "cursor-pointer" : "cursor-default"}
                    >
                      {hover?.table === t && hover?.seat === s && !mine && occ && (
                        <circle cx={p.x} cy={p.y} r={SEAT_R + 4} className="fp-ring fill-none stroke-[var(--brand-navy)] dark:stroke-slate-200" strokeWidth={1.5} />
                      )}
                      {mine && (
                        <circle key={`${t}-${s}`} cx={p.x} cy={p.y} r={SEAT_R + 4} className="fp-ring fill-none stroke-[var(--brand-amber)]" strokeWidth={1.5} />
                      )}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={SEAT_R}
                        strokeWidth={1}
                        className={`transition-all duration-200 ${
                          mine
                            ? "fill-[var(--brand-amber)] stroke-[var(--brand-amber)]"
                            : occ
                              ? "fill-[var(--brand-navy)] stroke-[var(--brand-navy)] dark:fill-slate-300 dark:stroke-slate-300"
                              : "fill-white stroke-slate-400 [stroke-dasharray:2_2] hover:stroke-[var(--brand-amber)] hover:[stroke-dasharray:none] dark:fill-slate-900"
                        }`}
                      />
                      {(occ || mine) && (
                        <text
                          x={p.x}
                          y={p.y + 2.8}
                          textAnchor="middle"
                          className={`pointer-events-none text-[7.5px] font-bold tracking-tight ${
                            mine ? "fill-white" : "fill-white dark:fill-[var(--brand-navy)]"
                          }`}
                        >
                          {mine ? (displayName ? initials(displayName) : "You") : initials(occ!)}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Hover label */}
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
          {tip ? tip.text : ""}
        </p>
      </div>

      {/* Place card: a folded tent card that follows your seat. Beside the plan on large screens, top level with the stage. */}
      <div className="mx-auto mt-10 flex w-[min(100%,20rem)] flex-col gap-10 self-start lg:mt-[var(--stage-top)] lg:w-72">
      <div className="-rotate-2 transition-transform duration-300 hover:rotate-0">
        <div className="relative border border-slate-300 bg-[var(--surface-warm)] px-6 pb-4 pt-5 shadow-[0_18px_30px_-18px_rgba(15,23,41,0.45)] dark:border-slate-600 dark:bg-slate-800">
          <div className="absolute inset-x-3 top-1.5 border-t border-dashed border-slate-300/80 dark:border-slate-600" aria-hidden />
          <p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-[0.25em] text-[var(--brand-amber)]">
            Table {you.table + 1} &middot; Seat {you.seat + 1}
          </p>
          <p
            className={`mt-1 truncate text-center font-display text-2xl italic leading-snug ${
              displayName ? "text-[var(--brand-navy)] dark:text-white" : "text-slate-400"
            }`}
          >
            {displayName || "Your name"}
          </p>
          <label className="mt-3 block">
            <span className="sr-only">Write your name on the place card</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={26}
              placeholder="Write your name here"
              className="w-full border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-center text-sm text-slate-700 placeholder:text-slate-400 focus:border-[var(--brand-amber)] focus:outline-none dark:border-slate-600 dark:text-slate-200"
            />
          </label>
        </div>
      </div>

      {/* Guest finder: your tablemates by default, or search the whole room */}
      <div className="border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <label className="flex items-center gap-2 border-b border-slate-200 px-4 dark:border-slate-700">
          <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
          <span className="sr-only">Find a guest</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a guest"
            className="h-11 w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 [&::-webkit-search-cancel-button]:appearance-none"
          />
        </label>
        <p className="px-4 pt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
          {q ? `${finderRows.length ? "Found" : "No match"}` : `At table ${you.table + 1} with you`}
        </p>
        {finderRows.length > 0 ? (
          <ul className="max-h-64 overflow-y-auto scrollbar-thin px-1.5 pb-2 pt-1" onMouseLeave={() => setHover(null)}>
            {finderRows.map((r) => {
              const active = hover?.table === r.table && hover?.seat === r.seat;
              return (
                <li key={`${r.table}-${r.seat}`}>
                  <button
                    type="button"
                    onMouseEnter={() => setHover({ table: r.table, seat: r.seat })}
                    onFocus={() => setHover({ table: r.table, seat: r.seat })}
                    onBlur={() => setHover(null)}
                    onClick={() => setHover({ table: r.table, seat: r.seat })}
                    className={`flex w-full items-center gap-3 rounded-sm px-2.5 py-1 text-left text-sm transition-colors ${
                      active ? "bg-slate-100 dark:bg-slate-800" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] text-[9px] font-bold text-white dark:bg-slate-300 dark:text-[var(--brand-navy)]">
                      {initials(r.guest)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{r.guest}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-400">
                      {q ? `T${r.table + 1} · ` : ""}Seat {r.seat + 1}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 pb-4 pt-1 text-sm text-slate-500">No one by that name on the list.</p>
        )}
      </div>
      </div>
    </div>
  );
}

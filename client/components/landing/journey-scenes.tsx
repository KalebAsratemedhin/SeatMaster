"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

/* ------------------------------------------------------------------ */
/* 01 Invite                                                           */
/* ------------------------------------------------------------------ */

const CARD_STYLES = [
  { id: "ivory", label: "Ivory", bg: "#fbf8f2", ink: "#0f1729", accent: "#b45309", rule: "#d6cfc3" },
  { id: "midnight", label: "Midnight", bg: "#0f1729", ink: "#f8f6f3", accent: "#f59e0b", rule: "#334155" },
  { id: "honey", label: "Honey", bg: "#fef3c7", ink: "#0f1729", accent: "#b45309", rule: "#e8cf8a" },
] as const;

const INVITE_TOTAL = 248;
const INVITE_BOUNCED = 3;

export function InviteScene() {
  const [styleId, setStyleId] = useState<(typeof CARD_STYLES)[number]["id"]>("ivory");
  const [sent, setSent] = useState(0);
  const [sending, setSending] = useState(false);
  const raf = useRef<number | null>(null);
  const s = CARD_STYLES.find((c) => c.id === styleId)!;
  const done = sent === INVITE_TOTAL;

  useEffect(() => () => {
    if (raf.current) cancelAnimationFrame(raf.current);
  }, []);

  const send = () => {
    if (sending) return;
    if (done) {
      setSent(0);
      return;
    }
    setSending(true);
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1400);
      const eased = 1 - Math.pow(1 - p, 3);
      setSent(Math.round(eased * INVITE_TOTAL));
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else setSending(false);
    };
    raf.current = requestAnimationFrame(tick);
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 sm:flex-row sm:gap-10">
      <div
        className="relative aspect-[5/7] w-52 shrink-0 shadow-[0_20px_40px_-20px_rgba(15,23,41,0.45)] transition-colors duration-500"
        style={{ backgroundColor: s.bg, color: s.ink }}
      >
        <div className="absolute inset-2.5 border transition-colors duration-500" style={{ borderColor: s.rule }} />
        <div className="absolute inset-3.5 border transition-colors duration-500" style={{ borderColor: s.rule }} />
        <div className="relative flex h-full flex-col items-center justify-center px-7 text-center">
          <p className="text-[8px] font-semibold uppercase tracking-[0.3em] opacity-70">The Harbor Arts Trust</p>
          <p className="mt-3 text-[9px] leading-relaxed opacity-80">requests the pleasure of your company at the</p>
          <p className="mt-2 font-display text-[26px] italic leading-none transition-colors duration-500" style={{ color: s.accent }}>
            Winter Gala
          </p>
          <div className="my-3 h-px w-8 transition-colors duration-500" style={{ backgroundColor: s.accent }} />
          <p className="text-[9px] leading-relaxed opacity-80">
            Saturday, the fourteenth of February
            <br />
            seven o&rsquo;clock in the evening
          </p>
          <p className="mt-3 font-display text-[11px]">Harbor Hall</p>
        </div>
      </div>

      <div className="flex w-full max-w-[15rem] flex-col gap-6">
        <fieldset>
          <legend className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Card stock</legend>
          <div className="mt-3 flex flex-col gap-1.5">
            {CARD_STYLES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setStyleId(c.id)}
                aria-pressed={styleId === c.id}
                className={`flex items-center gap-3 rounded-sm px-2 py-1.5 text-left text-sm transition-colors ${
                  styleId === c.id
                    ? "bg-slate-100 font-semibold text-[var(--brand-navy)] dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white"
                }`}
              >
                <span className="size-4 rounded-full border border-slate-300" style={{ backgroundColor: c.bg }} />
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="border-t border-slate-200 pt-5 dark:border-slate-700">
          <p className="font-mono text-xs text-slate-500">guests.xlsx &middot; {INVITE_TOTAL} rows</p>
          <div className="mt-2 h-1 w-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full bg-[var(--brand-navy)] dark:bg-[var(--brand-amber)]" style={{ width: `${(sent / INVITE_TOTAL) * 100}%` }} />
          </div>
          <p className="mt-2 min-h-10 text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
            {done ? (
              <>
                {INVITE_TOTAL - INVITE_BOUNCED} delivered.{" "}
                <span className="text-[var(--brand-amber)]">{INVITE_BOUNCED} bounced</span>, set aside for you to fix.
              </>
            ) : sending ? (
              `Sending ${sent} of ${INVITE_TOTAL}…`
            ) : (
              "Ready when you are."
            )}
          </p>
          <button
            type="button"
            onClick={send}
            disabled={sending}
            className="mt-3 text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 hover:decoration-[3px] disabled:opacity-50 dark:text-white"
          >
            {done ? "Start over" : "Send all invitations"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 02 Reply                                                            */
/* ------------------------------------------------------------------ */

type Reply = "yes" | "no" | "pending";
const NEXT: Record<Reply, Reply> = { pending: "yes", yes: "no", no: "pending" };
const REPLY_LABEL: Record<Reply, string> = { yes: "Attending", no: "Regrets", pending: "Awaiting" };

const INITIAL_REPLIES: { name: string; party: number; status: Reply }[] = [
  { name: "Amara Okafor", party: 2, status: "yes" },
  { name: "Liam Chen", party: 1, status: "pending" },
  { name: "Sofia Rossi", party: 2, status: "no" },
  { name: "Noah Haile", party: 4, status: "pending" },
  { name: "Maya Patel", party: 1, status: "yes" },
  { name: "Ethan Brooks", party: 3, status: "pending" },
];
/** The rest of the guest list, not shown individually. */
const OTHERS: Record<Reply, number> = { yes: 151, no: 19, pending: 72 };

export function RsvpScene() {
  const [rows, setRows] = useState(INITIAL_REPLIES);
  const counts = (["yes", "no", "pending"] as Reply[]).reduce(
    (acc, k) => ({ ...acc, [k]: OTHERS[k] + rows.filter((r) => r.status === k).length }),
    {} as Record<Reply, number>
  );
  const total = counts.yes + counts.no + counts.pending;

  return (
    <div className="flex h-full flex-col justify-center gap-6">
      <div>
        <div className="flex items-end justify-between gap-4">
          {(["yes", "no", "pending"] as Reply[]).map((k) => (
            <div key={k}>
              <p className="font-display text-4xl tabular-nums text-[var(--brand-navy)] dark:text-white">{counts[k]}</p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{REPLY_LABEL[k]}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-2 w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
          <div className="h-full bg-[var(--brand-navy)] transition-[width] duration-500 dark:bg-slate-200" style={{ width: `${(counts.yes / total) * 100}%` }} />
          <div className="h-full bg-slate-300 transition-[width] duration-500 dark:bg-slate-600" style={{ width: `${(counts.no / total) * 100}%` }} />
          <div className="h-full bg-[var(--brand-amber)] transition-[width] duration-500" style={{ width: `${(counts.pending / total) * 100}%` }} />
        </div>
      </div>

      <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-700 dark:border-slate-700">
        {rows.map((r, i) => (
          <li key={r.name}>
            <button
              type="button"
              onClick={() => setRows((prev) => prev.map((p, j) => (j === i ? { ...p, status: NEXT[p.status] } : p)))}
              className="flex w-full items-center justify-between gap-4 px-1 py-2.5 text-left text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <span className="text-slate-800 dark:text-slate-100">
                {r.name}
                {r.party > 1 && <span className="ml-2 text-slate-400">party of {r.party}</span>}
              </span>
              <span
                className={`text-[11px] font-semibold uppercase tracking-[0.15em] ${
                  r.status === "yes"
                    ? "text-[var(--brand-navy)] dark:text-white"
                    : r.status === "no"
                      ? "text-slate-400 line-through decoration-1"
                      : "text-[var(--brand-amber)]"
                }`}
              >
                {REPLY_LABEL[r.status]}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-400">Click a reply to change it.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 03 Seat                                                             */
/* ------------------------------------------------------------------ */

const SEAT_TABLES = [20, 50, 80];
const SEAT_GUESTS = [
  { id: "AO", party: 0 }, { id: "LC", party: 1 }, { id: "SR", party: 2 }, { id: "NH", party: 0 },
  { id: "MP", party: 2 }, { id: "EB", party: 1 }, { id: "ZA", party: 0 }, { id: "LM", party: 2 },
  { id: "HT", party: 1 }, { id: "OG", party: 0 }, { id: "LH", party: 1 }, { id: "MS", party: 2 },
];
const PARTY_CLASS = [
  "bg-[var(--brand-navy)] text-white dark:bg-slate-200 dark:text-[var(--brand-navy)]",
  "bg-[var(--brand-amber)] text-white",
  "bg-white text-slate-600 border border-slate-400 dark:bg-slate-900 dark:text-slate-300",
];
const PARTY_NAME = ["Okafor family", "College friends", "Studio team"];

export function SeatScene() {
  const [seated, setSeated] = useState(false);

  const position = (i: number) => {
    const g = SEAT_GUESTS[i];
    if (!seated) {
      const col = i % 6;
      return { left: `${8 + col * 16.8}%`, top: i < 6 ? "81%" : "93.5%" };
    }
    const nth = SEAT_GUESTS.slice(0, i).filter((x) => x.party === g.party).length;
    const a = ((nth * 90 + 45) * Math.PI) / 180;
    return {
      left: `calc(${SEAT_TABLES[g.party]}% + ${Math.cos(a) * 48}px)`,
      top: `calc(38% + ${Math.sin(a) * 48}px)`,
    };
  };

  return (
    <div className="flex h-full flex-col justify-center gap-6">
      <div className="relative h-72 w-full">
        {SEAT_TABLES.map((x, t) => (
          <div key={t} className="absolute -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${x}%`, top: "38%" }}>
            <div className="flex size-16 items-center justify-center rounded-full border border-slate-300 bg-[var(--surface-warm)] font-display text-lg text-slate-500 dark:border-slate-600">
              {t + 1}
            </div>
          </div>
        ))}
        {SEAT_TABLES.map((x, t) => (
          <p
            key={`label-${t}`}
            className={`absolute -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-500 transition-opacity duration-500 ${seated ? "opacity-100" : "opacity-0"}`}
            style={{ left: `${x}%`, top: "64%" }}
          >
            {PARTY_NAME[t]}
          </p>
        ))}
        <div className={`absolute inset-x-0 top-[69%] border-t border-dashed border-slate-300 transition-opacity dark:border-slate-600 ${seated ? "opacity-0" : "opacity-100"}`} />
        <p className={`absolute left-0 top-[70.5%] text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 transition-opacity ${seated ? "opacity-0" : "opacity-100"}`}>
          Unseated
        </p>

        {SEAT_GUESTS.map((g, i) => (
          <span
            key={g.id}
            className={`absolute flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] font-bold transition-[left,top] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${PARTY_CLASS[g.party]}`}
            style={{ ...position(i), transitionDelay: `${i * 35}ms` }}
          >
            {g.id}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-700">
        <p className="text-sm text-slate-500">
          {seated ? "Parties together. Adjust seat by seat from here." : "Twelve guests, three parties, no plan yet."}
        </p>
        <button
          type="button"
          onClick={() => setSeated((v) => !v)}
          className="shrink-0 text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 hover:decoration-[3px] dark:text-white"
        >
          {seated ? "Clear tables" : "Seat by party"}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 04 Arrive                                                           */
/* ------------------------------------------------------------------ */

const QUEUE = [
  { name: "Hana Tesfaye", table: 4, seat: 2, code: "WG-0412" },
  { name: "Oliver Grant", table: 2, seat: 7, code: "WG-0127" },
  { name: "Priya Nair", table: 6, seat: 1, code: "WG-0588" },
  { name: "Kofi Mensah", table: 1, seat: 5, code: "WG-0063" },
];
const EXPECTED = 212;

export function CheckinScene() {
  const [idx, setIdx] = useState(0);
  const [admitted, setAdmitted] = useState(false);
  const [arrived, setArrived] = useState(143);
  const [time, setTime] = useState("");
  const g = QUEUE[idx % QUEUE.length];

  const act = () => {
    if (admitted) {
      setAdmitted(false);
      setIdx((i) => i + 1);
      return;
    }
    const d = new Date(2026, 1, 14, 19, 4 + arrived - 143);
    setTime(d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    setAdmitted(true);
    setArrived((n) => Math.min(EXPECTED, n + 1));
  };

  return (
    <div className="flex h-full flex-col justify-center gap-7">
      <div className="relative flex overflow-hidden border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900">
        <div className="min-w-0 flex-1 p-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-slate-400">Winter Gala &middot; Admit one</p>
          <p className="mt-3 font-display text-2xl text-[var(--brand-navy)] dark:text-white">{g.name}</p>
          <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Table</dt>
              <dd className="font-display text-xl text-[var(--brand-amber)]">{g.table}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Seat</dt>
              <dd className="font-display text-xl text-[var(--brand-amber)]">{g.seat}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Ticket</dt>
              <dd className="font-mono text-sm leading-7 text-slate-600 dark:text-slate-300">{g.code}</dd>
            </div>
          </dl>
        </div>
        {/* Perforation */}
        <div className="relative w-px border-l border-dashed border-slate-300 dark:border-slate-600">
          <span className="absolute -top-2 -left-2 size-4 rounded-full border border-slate-300 bg-[var(--surface-warm)] dark:border-slate-600" />
          <span className="absolute -bottom-2 -left-2 size-4 rounded-full border border-slate-300 bg-[var(--surface-warm)] dark:border-slate-600" />
        </div>
        <div className="flex shrink-0 items-center justify-center p-4 sm:p-5 text-[var(--brand-navy)] dark:text-white">
          <QRCodeSVG value={`seatmaster:ticket:${g.code}`} size={76} bgColor="transparent" fgColor="currentColor" />
        </div>

        {admitted && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="stamp-in border-[3px] border-double border-[var(--brand-amber)] px-4 py-1.5 text-center text-[var(--brand-amber)]">
              <p className="text-lg font-bold uppercase tracking-[0.3em]">Admitted</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em]">{time}</p>
            </div>
          </div>
        )}
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            <span className="font-display text-2xl tabular-nums text-[var(--brand-navy)] dark:text-white">{arrived}</span> of {EXPECTED} through the door
          </p>
          <button
            type="button"
            onClick={act}
            className="text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-4 hover:decoration-[3px] dark:text-white"
          >
            {admitted ? "Next guest" : "Scan ticket"}
          </button>
        </div>
        <div className="mt-3 h-1 w-full bg-slate-200 dark:bg-slate-700">
          <div className="h-full bg-[var(--brand-navy)] transition-[width] duration-500 dark:bg-[var(--brand-amber)]" style={{ width: `${(arrived / EXPECTED) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

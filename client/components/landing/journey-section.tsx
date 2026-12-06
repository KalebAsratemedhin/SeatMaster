"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { CheckinScene, InviteScene, RsvpScene, SeatScene } from "./journey-scenes";

const STEPS: { kicker: string; title: string; body: string; Scene: ComponentType }[] = [
  {
    kicker: "Invite",
    title: "Design the card once.",
    body: "Lay out the invitation in the card studio, bring your guest list in from a spreadsheet, and send every card in one batch. Addresses that bounce come back to you to fix.",
    Scene: InviteScene,
  },
  {
    kicker: "Reply",
    title: "Know who is coming.",
    body: "Guests answer from their invitation. You see who's attending, who sent regrets, and who still owes you an answer, with party sizes counted for you.",
    Scene: RsvpScene,
  },
  {
    kicker: "Seat",
    title: "Put people where they belong.",
    body: "Build the room table by table. Keep families and friends together, then move people seat by seat until the plan reads right.",
    Scene: SeatScene,
  },
  {
    kicker: "Arrive",
    title: "Open the doors.",
    body: "Each confirmed guest gets a ticket with a QR code and their seat on it. Scan at the door, and the count of who's arrived keeps itself.",
    Scene: CheckinScene,
  },
];

export function JourneySection() {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" }
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <section id="how-it-works" className="border-t border-slate-200 bg-white px-6 py-24 dark:border-slate-800 dark:bg-slate-950 md:pl-[calc(5rem+2vw)] md:pr-20 md:py-32">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--brand-amber)]">How an evening comes together</p>
        <h2 className="mt-4 font-display text-4xl font-medium leading-tight tracking-tight text-[var(--brand-navy)] dark:text-white md:text-5xl">
          One event, in four acts.
        </h2>
        <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
          Scroll through the run of show. Everything in the panels is yours to click.
        </p>
      </div>

      <div className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-16 lg:mt-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-20">
        {/* Steps */}
        <div className="relative min-w-0">
          {/* Progress rail */}
          <div className="absolute left-0 top-0 hidden h-full w-px bg-slate-200 dark:bg-slate-800 lg:block" aria-hidden>
            <div
              className="w-px bg-[var(--brand-amber)] transition-[height] duration-500 ease-out"
              style={{ height: `${((active + 1) / STEPS.length) * 100}%` }}
            />
          </div>

          {STEPS.map(({ kicker, title, body, Scene }, i) => (
            <div
              key={kicker}
              ref={(el) => {
                refs.current[i] = el;
              }}
              data-index={i}
              className="flex flex-col justify-center py-6 lg:min-h-[80vh] lg:pl-12"
            >
              <div className={`transition-opacity duration-500 ${active === i ? "lg:opacity-100" : "lg:opacity-35"}`}>
                <p className="flex items-baseline gap-4">
                  <span className="font-display text-5xl italic text-[var(--brand-amber)] tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">{kicker}</span>
                </p>
                <h3 className="mt-4 font-display text-3xl font-medium tracking-tight text-[var(--brand-navy)] dark:text-white">{title}</h3>
                <p className="mt-3 max-w-md text-base leading-relaxed text-slate-600 dark:text-slate-300">{body}</p>
              </div>

              {/* Inline scene for small screens */}
              <div className="mt-10 border border-slate-200 bg-[var(--surface-warm)] p-5 sm:p-6 dark:border-slate-800 lg:hidden">
                <Scene />
              </div>
            </div>
          ))}
        </div>

        {/* Sticky stage for large screens */}
        <div className="hidden lg:block">
          <div className="sticky top-28 flex h-[calc(100vh-9rem)] max-h-[640px] items-center">
            <div className="relative h-[520px] w-full border border-slate-200 bg-[var(--surface-warm)] dark:border-slate-800">
              <p className="absolute left-6 top-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                {String(active + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")} &middot; {STEPS[active].kicker}
              </p>
              {STEPS.map(({ kicker, Scene }, i) => (
                <div
                  key={kicker}
                  aria-hidden={active !== i}
                  inert={active !== i}
                  className={`absolute inset-0 px-10 pb-8 pt-14 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none ${
                    active === i ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0 translate-y-3"
                  }`}
                >
                  <Scene />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

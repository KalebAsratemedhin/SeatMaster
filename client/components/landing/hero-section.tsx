import { FloorPlanDemo } from "./floor-plan-demo";
import { HeroActions } from "./hero-actions";

export function HeroSection() {
  return (
    <section
      id="hero"
      className="relative scroll-mt-20 overflow-hidden border-y border-slate-200 bg-white px-6 pt-16 pb-20 dark:border-slate-800 dark:bg-slate-950 md:pl-[calc(5rem+2vw)] md:pr-20 md:pt-24 md:pb-36"
      style={{
        // Graph paper across the whole section; the seating plan is drawn straight onto it.
        backgroundImage:
          "linear-gradient(to right, rgb(148 163 184 / 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgb(148 163 184 / 0.22) 1px, transparent 1px)",
        backgroundSize: "26px 26px",
        backgroundPosition: "-1px -1px",
      }}
    >
      <div className="flex flex-col gap-6">
        <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          {/* <span className="h-px w-10 bg-[var(--brand-amber)]" aria-hidden /> */}
          Invitations, replies, seating, the door
        </p>
        <h1 className="font-display text-5xl font-medium leading-[1.02] tracking-tight text-[var(--brand-navy)] dark:text-white sm:text-6xl">
          Every guest,<br className="md:hidden" />{" "}
          <em className="font-normal italic text-[var(--brand-amber)]">in their place.</em>
        </h1>
      </div>

      <div className="mt-12 md:mt-14">
        <FloorPlanDemo />
        {/* On large screens these live in the opener's left column instead */}
        <HeroActions className="mt-10 justify-center lg:hidden" />
      </div>
    </section>
  );
}

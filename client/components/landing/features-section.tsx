import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "./reveal";

const ITEMS = [
  {
    title: "Invitation studio",
    body: "A canvas for your cards: type, imagery and layout, previewed exactly as guests will see them.",
  },
  {
    title: "Spreadsheet imports",
    body: "Upload names and emails as .xlsx and invite everyone at once. Delivery problems are listed, not lost.",
  },
  {
    title: "Floor plans",
    body: "Round tables, long tables, any room. Drag guests into seats and see the whole plan at a glance.",
  },
  {
    title: "Guest conversation",
    body: "Comments and chat on the event page, so questions get answered once and everyone sees the answer.",
  },
  {
    title: "Venue maps",
    body: "Pin the venue and guests get the location and directions right on the event page.",
  },
  {
    title: "Attendance analytics",
    body: "Invited, confirmed, awaiting, declined and seats filled, with the latest responses, in one view for the organizer.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="px-6 py-24 md:pl-[calc(5rem+2vw)] md:pr-20 md:py-32">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:gap-20">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--brand-amber)]">Also in the box</p>
          <h2 className="mt-4 font-display text-4xl font-medium leading-tight tracking-tight text-[var(--brand-navy)] dark:text-white md:text-5xl">
            The details that usually live in five different tools.
          </h2>
          <Link
            href="/discover"
            className="mt-8 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand-navy)] underline decoration-[var(--brand-amber)] decoration-2 underline-offset-[6px] hover:decoration-[3px] dark:text-white"
          >
            See a public event page
            <ArrowUpRight className="size-4" />
          </Link>
        </Reveal>

        <ol className="border-t border-slate-300 dark:border-slate-700">
          {ITEMS.map((item, i) => (
            <li key={item.title} className="border-b border-slate-300 dark:border-slate-700">
              <Reveal delay={i * 60}>
                <div className="group relative isolate grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 gap-y-2 overflow-hidden px-2 py-7 sm:grid-cols-[3.5rem_minmax(0,0.9fr)_minmax(0,1.1fr)] sm:items-baseline sm:px-4">
                  {/* Ink wipe on hover */}
                  <span
                    aria-hidden
                    className="absolute inset-0 -z-10 origin-left scale-x-0 bg-[var(--brand-navy)] transition-transform duration-500 ease-[cubic-bezier(0.7,0,0.2,1)] group-hover:scale-x-100 motion-reduce:transition-none dark:bg-slate-800"
                  />
                  <span className="font-display text-lg italic text-slate-400 transition-colors duration-300 group-hover:text-[var(--brand-amber)] tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-display text-2xl font-medium tracking-tight text-[var(--brand-navy)] transition-colors duration-300 group-hover:text-white dark:text-white">
                    {item.title}
                  </h3>
                  <p className="col-start-2 text-[15px] leading-relaxed text-slate-600 transition-colors duration-300 group-hover:text-slate-300 dark:text-slate-400 sm:col-start-3">
                    {item.body}
                  </p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

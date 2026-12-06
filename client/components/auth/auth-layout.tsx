import Link from "next/link";
import { Calendar } from "lucide-react";

type AuthLayoutProps = {
  /** Shown in the navy panel on large screens. */
  aside: React.ReactNode;
  children: React.ReactNode;
};

function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="SeatMaster home">
      <span
        className={`flex size-8 items-center justify-center rounded-md ${
          light ? "bg-white/10 text-[#f59e0b]" : "bg-[var(--brand-navy)]/10 text-[var(--brand-navy)]"
        }`}
      >
        <Calendar className="size-4" />
      </span>
      <span className={`font-display text-xl font-semibold tracking-tight ${light ? "text-white" : "text-[var(--brand-navy)]"}`}>
        SeatMaster
      </span>
    </Link>
  );
}

export function AuthLayout({ aside, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen w-full bg-[var(--surface-warm)]">
      {/* Navy panel: a quiet floor-plan sheet with the guest card on it */}
      <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-[var(--brand-navy)] p-12 text-white lg:flex xl:p-16">
        <svg className="pointer-events-none absolute inset-0 h-full w-full text-white/[0.05]" aria-hidden>
          <defs>
            <pattern id="auth-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M28 0H0V28" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#auth-grid)" />
        </svg>
        {/* A few tables that draw themselves in, then one seat is taken */}
        <svg
          className="pointer-events-none absolute -bottom-32 -right-32 h-[520px] w-[520px] text-white/[0.12]"
          viewBox="0 0 420 420"
          aria-hidden
        >
          {[
            [110, 110],
            [300, 110],
            [110, 300],
            [300, 300],
          ].map(([cx, cy], t) => (
            <g key={`${cx}-${cy}`} fill="none" stroke="currentColor" strokeWidth="1.25">
              <circle
                cx={cx}
                cy={cy}
                r="44"
                pathLength={1}
                className="auth-draw"
                style={{ animationDelay: `${t * 180}ms` }}
              />
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i * Math.PI) / 4;
                return (
                  <circle
                    key={i}
                    cx={cx + 66 * Math.cos(a)}
                    cy={cy + 66 * Math.sin(a)}
                    r="10"
                    pathLength={1}
                    className="auth-draw"
                    style={{ animationDelay: `${500 + t * 180 + i * 60}ms`, animationDuration: "500ms" }}
                  />
                );
              })}
            </g>
          ))}
          {/* Your seat: table 1, seat at 3 o'clock */}
          <circle cx={176} cy={110} r="10" fill="#f59e0b" className="auth-seat" />
        </svg>

        <div className="relative">
          <Wordmark light />
        </div>
        <div className="relative">{aside}</div>
        <div className="relative flex gap-6 text-sm text-slate-400">
          <Link href="/privacy" className="transition-colors hover:text-white">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-white">
            Terms
          </Link>
          <Link href="/contact" className="transition-colors hover:text-white">
            Contact
          </Link>
        </div>
      </aside>

      {/* Form column */}
      <main className="flex flex-1 flex-col px-6 py-6 sm:px-12 lg:w-1/2 lg:flex-none lg:px-16 xl:px-24">
        <div className="flex items-center justify-between">
          <span className="lg:invisible">
            <Wordmark />
          </span>
          <Link
            href="/"
            className="text-sm font-medium text-slate-500 transition-colors hover:text-[var(--brand-navy)]"
          >
            Back to site
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
      </main>
    </div>
  );
}

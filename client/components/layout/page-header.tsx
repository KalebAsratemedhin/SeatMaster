import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Standard content width for app pages. Matches Discover and the event pages, so left
 * and right edges line up as you move around the app (the shell adds the outer padding).
 */
export const PAGE_CONTAINER = "mx-auto w-full max-w-7xl pb-10";

/** Page title block shared by app pages: optional kicker, display-font title, actions on the right. */
export function PageHeader({
  kicker,
  title,
  description,
  actions,
  className,
}: {
  kicker?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {kicker && (
          <p className="mb-1 text-sm text-slate-500 dark:text-slate-400">{kicker}</p>
        )}
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand-navy)] dark:text-white sm:text-4xl">
          {title}
        </h1>
        {description && <p className="mt-2 text-base text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Section title row: display-font heading with an optional link/action on the right. */
export function SectionHeading({ title, action, count }: { title: ReactNode; action?: ReactNode; count?: number }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 className="flex items-baseline gap-2 font-display text-xl font-medium tracking-tight text-[var(--brand-navy)] dark:text-white">
        {title}
        {count !== undefined && <span className="font-sans text-sm font-normal tabular-nums text-slate-400">{count}</span>}
      </h2>
      {action}
    </div>
  );
}

/** Quiet underlined text link for "See all" style actions. */
export const sectionLinkClass =
  "text-sm font-medium text-slate-600 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[var(--brand-navy)] hover:decoration-current dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-white";

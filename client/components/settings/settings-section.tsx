import type { ReactNode } from "react";

/**
 * One settings group: what it is on the left, the form on the right.
 * Stacks on small screens.
 */
export function SettingsSection({
  id,
  title,
  description,
  tone = "default",
  children,
}: {
  id: string;
  title: string;
  description: ReactNode;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  const danger = tone === "danger";
  return (
    <section
      id={id}
      className="grid scroll-mt-6 gap-5 border-t border-slate-200 py-8 first:border-t-0 first:pt-0 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-12 dark:border-slate-800"
    >
      <div>
        <h2
          className={`font-display text-xl font-medium tracking-tight ${
            danger ? "text-red-600 dark:text-red-400" : "text-[var(--brand-navy)] dark:text-white"
          }`}
        >
          {title}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <div
        className={`max-w-2xl rounded-2xl border bg-white p-5 sm:p-6 dark:bg-slate-900/60 ${
          danger ? "border-red-200 dark:border-red-900/60" : "border-slate-200 dark:border-slate-700"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

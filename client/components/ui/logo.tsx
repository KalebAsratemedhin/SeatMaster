import { Calendar } from "lucide-react";

/**
 * SeatMaster wordmark. `tone="light"` is for navy surfaces (the app sidebar);
 * `compact` drops the wordmark and keeps the mark.
 */
export function Logo({
  className,
  tone = "default",
  compact = false,
}: {
  className?: string;
  tone?: "default" | "light";
  compact?: boolean;
}) {
  const light = tone === "light";
  return (
    <div className={`flex items-center gap-2.5 ${className ?? ""}`}>
      <div
        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
          light ? "bg-white/10 text-white" : "bg-[var(--brand-navy)]/10 text-[var(--brand-navy)] dark:bg-[var(--brand-amber)]/20 dark:text-[var(--brand-amber)]"
        }`}
      >
        <Calendar className="size-4" />
      </div>
      {!compact && (
        <span
          className={`font-display text-xl font-semibold tracking-tight ${
            light ? "text-white" : "text-[var(--brand-navy)] dark:text-white"
          }`}
        >
          SeatMaster
        </span>
      )}
    </div>
  );
}

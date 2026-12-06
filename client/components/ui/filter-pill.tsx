"use client";

import { useState } from "react";
import { Check, ChevronDown, X, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** A pill that opens a small popover; navy with a clear (×) button while its filter is on. */
export function FilterPill({
  icon: Icon,
  label,
  active,
  onClear,
  children,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClear: () => void;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div
        className={`inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border text-sm font-medium transition-colors ${
          active
            ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white dark:border-white dark:bg-white dark:text-[var(--brand-navy)]"
            : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        }`}
      >
        <PopoverTrigger asChild>
          <button type="button" className={`inline-flex h-full items-center gap-1.5 ${active ? "pl-3.5 pr-1.5" : "px-3.5"}`}>
            <Icon className={`size-3.5 ${active ? "" : "text-slate-400"}`} aria-hidden />
            <span className="max-w-[10rem] truncate">{label}</span>
            {!active && <ChevronDown className="size-3.5 text-slate-400" aria-hidden />}
          </button>
        </PopoverTrigger>
        {active && (
          <button
            type="button"
            onClick={onClear}
            className="mr-1 inline-flex size-7 items-center justify-center rounded-full transition-colors hover:bg-white/15 dark:hover:bg-black/10"
            aria-label={`Clear ${label}`}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverContent align="start" className="w-60 p-1.5">
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

export function OptionList({
  options,
  value,
  onSelect,
}: {
  options: { value: string; label: string; count?: number }[];
  value: string;
  onSelect: (v: string) => void;
}) {
  return (
    <ul role="listbox" className="flex max-h-72 flex-col overflow-y-auto">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <li key={o.value}>
            <button
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => onSelect(o.value)}
              className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                selected ? "font-semibold text-[var(--brand-navy)] dark:text-white" : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Check className={`size-4 shrink-0 ${selected ? "text-[var(--brand-amber)]" : "invisible"}`} aria-hidden />
              <span className="flex-1 truncate">{o.label}</span>
              {o.count !== undefined && <span className="text-xs tabular-nums text-slate-400">{o.count}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

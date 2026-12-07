"use client";

import { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { INVITATION_FONTS } from "@/lib/invitationCardFonts";

export function hexOr(value: unknown, fallback: string): string {
  const s = String(value ?? "");
  return /^#([\da-f]{3}|[\da-f]{6})$/i.test(s) ? s : fallback;
}

/* ---------------------------------------------------------------- colour */

export function SwatchRow({
  palette,
  value,
  onPick,
  onCustom,
  onCustomCommit,
  size = "md",
}: {
  palette: string[];
  value: string;
  onPick: (color: string) => void;
  /** Live updates from the native picker. */
  onCustom: (color: string) => void;
  onCustomCommit: () => void;
  size?: "sm" | "md";
}) {
  const dim = size === "sm" ? "size-6" : "size-7";
  const current = value.toLowerCase();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {palette.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          aria-label={`Use ${c}`}
          onClick={() => onPick(c)}
          className={`${dim} rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)] transition-transform hover:scale-110 ${
            current === c ? "outline outline-2 outline-offset-2 outline-[var(--brand-navy)] dark:outline-white" : ""
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
      <label
        title="Custom colour"
        className={`${dim} relative flex cursor-pointer items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-500 hover:border-slate-500 dark:border-slate-600`}
      >
        <Plus className="size-3.5" />
        <input
          type="color"
          value={hexOr(value, "#000000")}
          onChange={(e) => onCustom(e.target.value)}
          onBlur={onCustomCommit}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Custom colour"
        />
      </label>
    </div>
  );
}

/** A round swatch that opens the card palette. */
export function ColorButton({
  label,
  value,
  palette,
  onChange,
  onCommit,
  ring,
}: {
  label: string;
  value: string;
  palette: string[];
  onChange: (color: string) => void;
  onCommit: () => void;
  /** Draw as an outline ring (for strokes). */
  ring?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onCommit();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title={label}
          aria-label={label}
          className="flex size-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <span
            className="size-5 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)]"
            style={ring ? { boxShadow: `inset 0 0 0 4px ${value}, inset 0 0 0 5px rgba(0,0,0,.15)` } : { backgroundColor: value }}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-60 p-3">
        <p className="mb-2.5 text-xs font-semibold text-slate-500">{label}</p>
        <SwatchRow
          palette={palette}
          value={value}
          onPick={(c) => {
            onChange(c);
            onCommit();
          }}
          onCustom={onChange}
          onCustomCommit={onCommit}
        />
      </PopoverContent>
    </Popover>
  );
}

/* ---------------------------------------------------------------- fonts */

export function FontPicker({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (family: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={`flex h-8 items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 text-[14px] text-[var(--brand-navy)] hover:border-slate-300 dark:border-slate-700 dark:text-white ${className}`}
          style={{ fontFamily: `"${value}", serif` }}
        >
          <span className="truncate">{value}</span>
          <ChevronDown className="size-3.5 shrink-0 text-slate-400" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 w-64 overflow-y-auto p-1.5">
        {INVITATION_FONTS.map((f) => (
          <button
            key={f.family}
            type="button"
            onClick={() => {
              onChange(f.family);
              setOpen(false);
            }}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <span className="truncate text-[17px] leading-snug" style={{ fontFamily: `"${f.family}", serif` }}>
              {f.label}
            </span>
            {f.family === value && <Check className="size-4 shrink-0 text-[var(--brand-amber)]" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/* ---------------------------------------------------------------- bits */

export function ToolbarButton({
  label,
  active,
  onClick,
  children,
  className = "",
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex size-8 items-center justify-center rounded-lg transition-colors ${
        active
          ? "bg-slate-100 text-[var(--brand-navy)] dark:bg-slate-800 dark:text-white"
          : "text-slate-600 hover:bg-slate-100 hover:text-[var(--brand-navy)] dark:text-slate-300 dark:hover:bg-slate-800"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" />;
}

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display?: string;
  onChange: (v: number) => void;
  onCommit: () => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
        <span>{label}</span>
        <span className="tabular-nums text-slate-500">{display ?? value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        className="mt-2 w-full accent-[var(--brand-navy)] dark:accent-white"
      />
    </label>
  );
}

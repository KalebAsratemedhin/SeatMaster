"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Palette, Table2, UserPlus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { EventResponse } from "@/lib/api/eventsApi";
import { cn } from "@/lib/utils";

const dismissKey = (id: string) => `seatmaster:setup-dismissed:${id}`;

type Item = {
  id: string;
  title: string;
  hint: string;
  doneHint: string;
  done: boolean;
  icon: LucideIcon;
  action: { label: string; href?: string; onClick?: () => void };
};

/**
 * "Get your event ready": the next steps after creating an event, each opening the tool that
 * already lives on the event page. Hidden once everything is done or the host dismisses it.
 */
export function EventSetupChecklist({
  event,
  invitesTotal,
  tablesCount,
  onInvite,
  onOpenSeating,
}: {
  event: EventResponse;
  invitesTotal: number;
  tablesCount: number;
  onInvite: () => void;
  onOpenSeating: () => void;
}) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(dismissKey(event.id)) === "1";
    } catch {
      return false;
    }
  });

  const items: Item[] = [
    {
      id: "card",
      title: "Design the invitation card",
      hint: "Pick a design and make it yours.",
      doneHint: "Your card is ready.",
      done: !!event.invitation_preview_url,
      icon: Palette,
      action: { label: event.invitation_preview_url ? "Edit card" : "Open the studio", href: `/events/${event.id}/invitation-card` },
    },
    {
      id: "guests",
      title: "Invite your guests",
      hint: "Paste emails, import a sheet or pick past guests.",
      doneHint: `${invitesTotal} ${invitesTotal === 1 ? "guest" : "guests"} invited.`,
      done: invitesTotal > 0,
      icon: UserPlus,
      action: { label: invitesTotal > 0 ? "Invite more" : "Invite guests", onClick: onInvite },
    },
    {
      id: "seating",
      title: "Set the tables",
      hint: "Add tables so guests can choose a seat.",
      doneHint: `${tablesCount} ${tablesCount === 1 ? "table" : "tables"} set.`,
      done: tablesCount > 0,
      icon: Table2,
      action: { label: tablesCount > 0 ? "Open seating" : "Add tables", onClick: onOpenSeating },
    },
  ];

  const doneCount = items.filter((i) => i.done).length;
  if (dismissed || doneCount === items.length) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(dismissKey(event.id), "1");
    } catch {
      /* ignore */
    }
  };

  return (
    <section
      aria-labelledby="setup-title"
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900/60"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="setup-title" className="font-display text-lg font-semibold text-[var(--brand-navy)] dark:text-white">
            Get your event ready
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {doneCount} of {items.length} done
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="flex size-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          title="Hide checklist"
          aria-label="Hide checklist"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-[var(--brand-amber)] transition-[width] duration-500"
          style={{ width: `${(doneCount / items.length) * 100}%` }}
        />
      </div>

      <ol className="mt-5 grid gap-3 md:grid-cols-3">
        {items.map((item, i) => {
          const Icon = item.icon;
          const actionClass = cn(
            "mt-4 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline",
            item.done ? "text-slate-500" : "text-[var(--brand-navy)] dark:text-white"
          );
          return (
            <li
              key={item.id}
              className={cn(
                "flex flex-col rounded-xl border p-4",
                item.done
                  ? "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40"
                  : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full",
                    item.done ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" : "bg-[var(--brand-amber-light)] text-[var(--brand-amber)]"
                  )}
                >
                  {item.done ? <Check className="size-4" /> : <Icon className="size-4" />}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Step {i + 1}</span>
              </div>
              <h3 className={cn("mt-3 text-[15px] font-semibold", item.done ? "text-slate-500 line-through decoration-slate-300" : "text-[var(--brand-navy)] dark:text-white")}>
                {item.title}
              </h3>
              <p className="mt-0.5 flex-1 text-[13px] text-slate-500">{item.done ? item.doneHint : item.hint}</p>
              {item.action.href ? (
                <Link href={item.action.href} className={actionClass}>
                  {item.action.label}
                  <ArrowRight className="size-3.5" />
                </Link>
              ) : (
                <button type="button" onClick={item.action.onClick} className={cn(actionClass, "self-start")}>
                  {item.action.label}
                  <ArrowRight className="size-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

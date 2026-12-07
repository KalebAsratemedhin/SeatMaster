"use client";

import Link from "next/link";
import { ChevronDown, ChevronLeft, Download, Eye, Loader2, PanelRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type StudioHeaderProps = {
  eventId: string;
  eventName: string;
  /** When opened from the create wizard, go back there instead of the event page. */
  backHref?: string | null;
  backLabel?: string;
  dirty: boolean;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onDownload: () => void;
  downloading: boolean;
  onSave: () => void;
  isSaving: boolean;
  ready: boolean;
};

export function StudioHeader({
  eventId,
  eventName,
  backHref,
  backLabel,
  dirty,
  inspectorOpen,
  onToggleInspector,
  onDownload,
  downloading,
  onSave,
  isSaving,
  ready,
}: StudioHeaderProps) {
  const eventBack = backHref?.startsWith("/") ? backHref : `/events/${eventId}`;
  const status = isSaving ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved";

  return (
    <header className="z-20 flex h-[60px] shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900">
      <Link
        href={eventBack}
        className="flex min-w-0 items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-amber)]/50"
        aria-label={`Back to ${backLabel || "event"}`}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
          <ChevronLeft className="size-4" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block text-[11px] text-slate-500">Invitation card</span>
          <span className="block max-w-[38vw] truncate text-sm font-semibold text-[var(--brand-navy)] sm:max-w-xs dark:text-white">
            {eventName}
          </span>
        </span>
      </Link>

      <span className="ml-2 hidden items-center gap-1.5 text-[13px] text-slate-500 md:inline-flex" aria-live="polite">
        <span className={`size-1.5 rounded-full ${dirty || isSaving ? "bg-amber-500" : "bg-emerald-500"}`} />
        {status}
      </span>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        <Button variant="ghost" size="sm" asChild className="hidden h-9 rounded-xl text-slate-700 lg:inline-flex dark:text-slate-200">
          <Link href={`/invite/${eventId}`} target="_blank">
            <Eye className="size-4" />
            Preview as guest
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled={downloading || !ready}>
              {downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
              <span className="hidden sm:inline">Download</span>
              <ChevronDown className="hidden size-3.5 text-slate-400 sm:block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={onDownload}>
              <Download className="size-4" />
              PNG image
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="lg:hidden">
              <Link href={`/invite/${eventId}`} target="_blank">
                <Eye className="size-4" />
                Preview as guest
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" className="h-9 rounded-xl px-4" onClick={onSave} disabled={isSaving || !ready}>
          {isSaving && <Loader2 className="size-4 animate-spin" />}
          Save card
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-xl lg:hidden"
          title={inspectorOpen ? "Hide settings" : "Show settings"}
          aria-pressed={inspectorOpen}
          onClick={onToggleInspector}
        >
          <PanelRight className="size-4" />
        </Button>
      </div>
    </header>
  );
}

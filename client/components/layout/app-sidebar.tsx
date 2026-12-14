"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { APP_NAV, isNavActive } from "@/components/layout/app-nav";
import type { InvitationAlerts } from "@/lib/hooks/useInvitationAlerts";
import { PanelLeftClose, PanelLeftOpen, Plus, X } from "lucide-react";

type AppSidebarProps = {
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** "rail": fixed desktop column. "drawer": mobile slide-over. */
  variant?: "rail" | "drawer";
  onClose?: () => void;
  /** From useInvitationAlerts in the app shell. */
  invitationAlerts?: InvitationAlerts;
};

/**
 * Navy app sidebar: flat, quiet, with the display-font wordmark.
 */
export function AppSidebar({
  collapsed = false,
  onToggleCollapsed,
  variant = "rail",
  onClose,
  invitationAlerts,
}: AppSidebarProps) {
  const pathname = usePathname() ?? "";
  const awaiting = invitationAlerts?.awaiting ?? 0;
  const unseen = invitationAlerts?.unseen ?? 0;
  const drawer = variant === "drawer";
  const narrow = collapsed && !drawer;

  return (
    <aside
      className={`flex flex-col overflow-hidden bg-[var(--brand-navy)] text-white ${
        drawer
          ? "relative h-full w-72 shadow-2xl"
          : `fixed inset-y-0 left-0 z-40 hidden border-r border-white/10 transition-[width] duration-200 ease-out lg:flex ${
              collapsed ? "w-[4.5rem]" : "w-72"
            }`
      }`}
      aria-label="App"
    >
      <div className={`relative flex h-16 shrink-0 items-center ${narrow ? "justify-center px-2" : "justify-between px-5"}`}>
        <Link
          href="/"
          aria-label="SeatMaster home"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Logo tone="light" compact={narrow} />
        </Link>
        {drawer && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Close menu"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className={`relative ${narrow ? "px-2" : "px-4"} pt-3`}>
        <Link
          href="/events/new"
          title={narrow ? "New event" : undefined}
          className={`flex h-10 items-center justify-center gap-2 rounded-lg border border-white/15 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
            narrow ? "w-10 mx-auto" : "w-full"
          }`}
        >
          <Plus className="size-4" />
          {!narrow && "New event"}
        </Link>
      </div>

      <nav className={`relative flex-1 overflow-y-auto pt-6 ${narrow ? "px-2" : "px-4"}`} aria-label="Main navigation">
        <ul className="space-y-1" role="list">
          {APP_NAV.map((item) => {
            const active = isNavActive(item, pathname);
            const Icon = item.icon;
            const isInvitations = item.href === "/invitations";
            const badge = isInvitations && awaiting > 0 ? awaiting : null;
            const showNewDot = isInvitations && unseen > 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  title={narrow ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`group relative flex h-10 items-center gap-3 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    narrow ? "justify-center" : "px-3"
                  } ${active ? "bg-white/10 font-medium text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
                >
                  <span className="relative shrink-0">
                    <Icon className="size-[18px]" aria-hidden />
                    {showNewDot && (
                      <span
                        className="absolute -right-1 -top-1 size-2 rounded-full bg-amber-400 ring-2 ring-[var(--brand-navy)]"
                        aria-hidden
                      />
                    )}
                  </span>
                  {showNewDot && (
                    <span className="sr-only">
                      {unseen} new invitation{unseen === 1 ? "" : "s"}
                    </span>
                  )}
                  {!narrow && <span className="flex-1">{item.label}</span>}
                  {badge != null &&
                    !showNewDot &&
                    (narrow ? (
                      <span className="absolute right-2 top-2 size-1.5 rounded-full bg-white/70" aria-label={`${badge} awaiting reply`} />
                    ) : (
                      <span className="text-xs tabular-nums text-white/50" aria-label={`${badge} awaiting reply`}>
                        {badge}
                      </span>
                    ))}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {!drawer && onToggleCollapsed && (
        <div className={`relative shrink-0 border-t border-white/10 p-3 ${narrow ? "px-2" : ""}`}>
          <button
            type="button"
            onClick={onToggleCollapsed}
            className={`flex h-10 w-full items-center gap-3 rounded-xl text-sm font-medium text-white/55 transition-colors hover:bg-white/5 hover:text-white ${
              narrow ? "justify-center" : "px-3"
            }`}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            {!narrow && "Collapse"}
          </button>
        </div>
      )}
    </aside>
  );
}

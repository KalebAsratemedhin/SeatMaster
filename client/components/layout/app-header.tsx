"use client";

import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { HeaderSearch } from "@/components/layout/site-header";
import { AccountMenu } from "@/components/layout/account-menu";
import { Menu } from "lucide-react";

/**
 * App top bar. Its contents sit in the same centred column as page content
 * (max-w-7xl, same side padding), so the search lines up with page headings.
 */
export function AppHeader({
  onOpenMenu,
  hasNewInvitations = false,
}: {
  onOpenMenu: () => void;
  /** Shows a dot on the mobile menu button (the sidebar, which has its own dot, is hidden there). */
  hasNewInvitations?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 shadow-[0_1px_0_rgba(15,23,41,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[var(--brand-navy)]/95">
      <div className="px-3 lg:px-4">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="relative -ml-1 flex size-10 shrink-0 items-center justify-center rounded-xl text-[var(--brand-navy)] hover:bg-slate-900/5 lg:hidden dark:text-white dark:hover:bg-white/10"
            aria-label={hasNewInvitations ? "Open menu (new invitations)" : "Open menu"}
          >
            <Menu className="size-5" />
            {hasNewInvitations && (
              <span
                className="absolute right-2 top-2 size-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-[var(--brand-navy)]"
                aria-hidden
              />
            )}
          </button>
          <Link href="/" className="shrink-0 lg:hidden" aria-label="SeatMaster home">
            <Logo compact className="sm:hidden" />
            <Logo className="hidden sm:flex" />
          </Link>
          <HeaderSearch placeholder="Search events…" className="ml-auto w-full min-w-0 max-w-md lg:ml-0" />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <AccountMenu />
          </div>
        </div>
      </div>
    </header>
  );
}

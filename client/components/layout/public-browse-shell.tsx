"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { InviteShell } from "@/components/layout/invite-header";
import { Logo } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";
import { HeaderSearch } from "@/components/layout/site-header";

/** Light chrome for guests browsing public events / RSVP (no app sidebar). */
export function PublicBrowseShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Invitations get the same focused frame as for signed-in guests.
  if (pathname?.startsWith("/invite/")) return <InviteShell>{children}</InviteShell>;
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--surface-warm)] dark:bg-[var(--brand-navy)] text-slate-800 dark:text-white">
      <header className="z-50 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm dark:border-slate-700/50 dark:bg-[var(--brand-navy)]/95 md:flex-nowrap md:gap-4 md:px-8">
        <Link href="/" className="shrink-0" aria-label="SeatMaster home">
          <Logo />
        </Link>
        <div className="order-last w-full md:order-none md:mx-auto md:flex md:min-w-0 md:max-w-xl md:flex-1 md:justify-center">
          <HeaderSearch placeholder="Search events..." className="w-full" />
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/discover">Events</Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="px-2 sm:px-3">
            <Link href="/auth?mode=signin">Sign in</Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="bg-primary font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Link href="/auth?mode=signup">Get started</Link>
          </Button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 lg:px-4 lg:py-5">
        {children}
      </main>
    </div>
  );
}

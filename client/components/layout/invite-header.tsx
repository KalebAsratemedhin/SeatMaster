"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { useGetEventQuery } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { hasInAppHistory } from "@/lib/navHistory";
import { Logo } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "@/components/layout/account-menu";
import { ArrowLeft, Eye, Pencil } from "lucide-react";

/** Event id from /invite/{id}. */
export function inviteEventId(pathname: string | null) {
  return pathname?.match(/^\/invite\/([^/]+)/)?.[1] ?? null;
}

/**
 * Slim header for the invitation page (guests) and its preview (hosts): no app
 * sidebar, just a way back, the brand, and the account.
 */
export function InviteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const eventId = inviteEventId(pathname);
  const token = useSelector((s: RootState) => s.auth.token);
  const user = useSelector((s: RootState) => s.auth.user);
  // Shares the page's cached request.
  const { data: event } = useGetEventQuery(eventId ?? "", { skip: !eventId });
  const isHost = Boolean(user && event && event.owner_id === user.id);

  const goBack = () => {
    if (isHost && eventId) router.push(`/events/${eventId}`);
    else if (hasInAppHistory()) router.back();
    else router.push(token ? "/invitations" : "/events/discover");
  };

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200 bg-white/95 shadow-[0_1px_0_rgba(15,23,41,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[var(--brand-navy)]/95">
      <div className="grid h-14 grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 sm:h-16 lg:px-6">
        <div>
          <button
            type="button"
            onClick={goBack}
            className="group inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white/80 pl-2.5 pr-3.5 text-sm font-semibold text-[var(--brand-navy)] transition-colors hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
          >
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">{isHost ? "Back to event" : "Back"}</span>
          </button>
        </div>

        <Link href="/" aria-label="SeatMaster home" className="justify-self-center">
          <Logo compact className="sm:hidden" />
          <Logo className="hidden sm:flex" />
        </Link>

        <div className="flex items-center justify-end gap-2">
          {isHost && eventId && (
            <>
              <span className="hidden items-center gap-1.5 text-xs text-slate-500 md:inline-flex dark:text-slate-400">
                <Eye className="size-3.5" />
                Guest preview
              </span>
              <Button asChild size="sm" variant="ghost" className="hidden rounded-full sm:inline-flex">
                <Link href={`/events/${eventId}/invitation-card`}>
                  <Pencil className="size-3.5" />
                  Edit card
                </Link>
              </Button>
            </>
          )}
          {token ? (
            <AccountMenu showDashboardLink />
          ) : (
            <Button asChild size="sm" className="rounded-full px-4 font-semibold">
              <Link href={`/auth?mode=signin${pathname ? `&redirect=${encodeURIComponent(pathname)}` : ""}`}>Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

/** Full-height frame for the invite page: slim header + the scrolling area the page expects. */
export function InviteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--surface-warm)] text-slate-800 dark:bg-[var(--brand-navy)] dark:text-white">
      <InviteHeader />
      {/* Same padding as the app's main area: the invite page bleeds over it for its backdrop. */}
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 lg:px-4 lg:py-5">{children}</main>
    </div>
  );
}

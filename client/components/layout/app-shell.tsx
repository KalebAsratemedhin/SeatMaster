"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { InviteShell } from "@/components/layout/invite-header";
import { useSelector } from "react-redux";
import type { RootState } from "@/lib/store";
import { useUserLiveUpdates } from "@/lib/hooks/useUserLiveUpdates";
import { useInvitationAlerts } from "@/lib/hooks/useInvitationAlerts";

const SIDEBAR_COLLAPSED_KEY = "sm-sidebar-collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const token = useSelector((s: RootState) => s.auth.token);
  // One live socket per signed-in user (invitations), on every page.
  useUserLiveUpdates(token);
  const invitationAlerts = useInvitationAlerts();
  // Invitation studio is a full-viewport editor — drop app sidebar + header chrome.
  const immersive = Boolean(pathname?.includes("/invitation-card"));
  // The guest invitation (and the host's preview of it) gets a focused frame without the sidebar.
  const invite = Boolean(pathname?.startsWith("/invite/"));
  // The shell only mounts on the client (after auth hydration), so storage is readable here.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Close the mobile drawer whenever the route changes.
  const [drawerPath, setDrawerPath] = useState(pathname);
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  if (immersive) {
    return (
      <div className="h-dvh overflow-hidden bg-[var(--surface-warm)] dark:bg-[var(--brand-navy)] text-slate-800 dark:text-white">
        {children}
      </div>
    );
  }

  if (invite) return <InviteShell>{children}</InviteShell>;

  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--surface-warm)] dark:bg-[var(--brand-navy)] text-slate-800 dark:text-white">
      <AppSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} invitationAlerts={invitationAlerts} />

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${drawerOpen ? "" : "pointer-events-none"}`}
        aria-hidden={!drawerOpen}
        inert={!drawerOpen}
      >
        <div
          className={`absolute inset-0 bg-[var(--brand-navy)]/40 backdrop-blur-[2px] transition-opacity duration-200 ${drawerOpen ? "opacity-100" : "opacity-0"}`}
          onClick={() => setDrawerOpen(false)}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={`absolute inset-y-0 left-0 transition-transform duration-200 ease-out ${drawerOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          <AppSidebar variant="drawer" onClose={() => setDrawerOpen(false)} invitationAlerts={invitationAlerts} />
        </div>
      </div>

      <div
        className={`flex min-h-0 min-w-0 flex-1 flex-col transition-[margin] duration-200 ease-out ${
          collapsed ? "lg:ml-[4.5rem]" : "lg:ml-72"
        }`}
      >
        <AppHeader onOpenMenu={() => setDrawerOpen(true)} hasNewInvitations={invitationAlerts.unseen > 0} />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 lg:px-4 lg:py-5">
          {children}
        </main>
      </div>
    </div>
  );
}

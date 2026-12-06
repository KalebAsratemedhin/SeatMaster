"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { EventsBrowser } from "@/components/events/events-browser";
import type { RootState } from "@/lib/store";

function AuthRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useSelector((state: RootState) => state.auth.token);
  const hasHydrated = useSelector((state: RootState) => state.auth.hasHydrated);

  useEffect(() => {
    if (!hasHydrated || !token) return;
    const qs = searchParams.toString();
    router.replace(qs ? `/events/discover?${qs}` : "/events/discover");
  }, [hasHydrated, token, router, searchParams]);

  return null;
}

export default function PublicDiscoverPage() {
  const token = useSelector((state: RootState) => state.auth.token);
  const hasHydrated = useSelector((state: RootState) => state.auth.hasHydrated);

  if (hasHydrated && token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--surface-warm)] dark:bg-[var(--brand-navy)]">
        <Suspense fallback={null}>
          <AuthRedirect />
        </Suspense>
        <p className="text-muted-foreground text-sm">Taking you to Events…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-warm)] text-slate-800 dark:text-slate-100">
      <Suspense fallback={null}>
        <AuthRedirect />
      </Suspense>
      <SiteHeader />
      <main className="flex flex-1 flex-col px-4 pt-6 lg:px-8 lg:pt-8">
        <Suspense fallback={null}>
          <EventsBrowser />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

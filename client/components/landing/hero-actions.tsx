"use client";

import Link from "next/link";
import { useSelector } from "react-redux";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { eventsBrowsePath } from "@/lib/eventsBrowsePath";
import type { RootState } from "@/lib/store";

/** Primary landing calls to action: create an event, or browse existing ones. */
export function HeroActions({ className = "" }: { className?: string }) {
  const token = useSelector((state: RootState) => state.auth.token);
  const browseHref = eventsBrowsePath(token);
  const createHref = token ? "/events/new" : "/auth?mode=signup";

  return (
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-4 ${className}`}>
      <Button
        asChild
        size="lg"
        className="h-12 rounded-md px-6 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
      >
        <Link href={createHref}>
          Plan an event
          <ArrowRight className="size-4" />
        </Link>
      </Button>
      <Link
        href={browseHref}
        className="text-sm font-semibold text-[var(--brand-navy)] dark:text-white underline decoration-[var(--brand-amber)] decoration-2 underline-offset-[6px] hover:decoration-[3px] transition-all"
      >
        {token ? "Browse events" : "Browse public events"}
      </Link>
    </div>
  );
}

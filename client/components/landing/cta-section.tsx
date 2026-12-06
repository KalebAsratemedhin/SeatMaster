"use client";

import Link from "next/link";
import { useSelector } from "react-redux";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RootState } from "@/lib/store";

export function CtaSection() {
  const token = useSelector((state: RootState) => state.auth.token);
  const createHref = token ? "/events/new" : "/auth?mode=signup";

  return (
    <section className="bg-[var(--brand-navy)] px-6 py-24 text-white md:pl-[calc(5rem+2vw)] md:pr-20 md:py-32">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
        <h2 className="font-display text-5xl font-medium leading-[1.02] tracking-tight sm:text-6xl xl:text-7xl">
          Save everyone
          <br />
          a seat<span className="text-[var(--brand-amber)]">.</span>
        </h2>

        <div className="flex flex-col gap-8 lg:pb-3">
          <p className="max-w-sm text-lg leading-relaxed text-slate-300">
            Start with the guest list you already have. The rest of the evening falls into place from there.
          </p>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <Button
              asChild
              size="lg"
              className="h-12 rounded-md bg-[#f59e0b] px-6 font-semibold text-[var(--brand-navy)] hover:bg-[#fbbf24]"
            >
              <Link href={createHref}>
                {token ? "Create an event" : "Create your account"}
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Link
              href="/contact"
              className="text-sm font-semibold text-white underline decoration-white/40 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f59e0b]"
            >
              Talk to us
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

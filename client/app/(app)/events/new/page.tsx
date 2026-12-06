"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSelector } from "react-redux";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCreateEventMutation } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  EMPTY_EVENT_FORM,
  EventDetailsForm,
  EventFormPreview,
  apiErrorMessage,
  eventPayload,
  validateEventForm,
  type EventFormErrors,
  type EventFormState,
} from "@/components/events/event-details-form";

function NewEvent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = useSelector((s: RootState) => s.auth.token);
  const [form, setForm] = useState<EventFormState>(EMPTY_EVENT_FORM);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createEvent, { isLoading }] = useCreateEventMutation();

  // Old wizard links (/events/new?eventId=…&step=…) now belong on the event page.
  const legacyEventId = searchParams.get("eventId");
  useEffect(() => {
    if (!token) router.replace("/auth?mode=signin");
    else if (legacyEventId) router.replace(`/events/${legacyEventId}`);
  }, [token, legacyEventId, router]);

  const update = (next: Partial<EventFormState>) => {
    setForm((prev) => ({ ...prev, ...next }));
    // Clear a field's error as soon as it is touched.
    setErrors((prev) => {
      const keys = Object.keys(next) as (keyof EventFormErrors)[];
      if (!keys.some((k) => prev[k])) return prev;
      const copy = { ...prev };
      keys.forEach((k) => delete copy[k]);
      return copy;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const found = validateEventForm(form);
    setErrors(found);
    const first = (["name", "message", "event_date"] as const).find((k) => found[k]);
    if (first) {
      document.getElementById(first === "event_date" ? "when" : "event")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const created = await createEvent(eventPayload(form)).unwrap();
      toast.success("Event created");
      router.push(`/events/${created.id}`);
    } catch (err) {
      setSubmitError(apiErrorMessage(err, "Couldn’t create the event. Try again."));
    }
  };

  if (!token || legacyEventId) return null;

  return (
    <form onSubmit={submit} noValidate className="mx-auto w-full max-w-7xl">
      <Link
        href="/events/discover?mine=1"
        className="inline-flex items-center gap-1.5 text-[13px] text-slate-500 transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white"
      >
        <ArrowLeft className="size-3.5" />
        My events
      </Link>
      <header className="mt-4">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand-navy)] md:text-[2.4rem] dark:text-white">
          New event
        </h1>
        <p className="mt-2 max-w-xl text-slate-600 dark:text-slate-400">
          Start with the essentials. You’ll design the card, invite guests and set the tables from the event page.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-10">
        <EventDetailsForm form={form} onChange={update} errors={errors} numbered />
        <aside className="hidden lg:sticky lg:top-6 lg:block">
          <EventFormPreview form={form} />
        </aside>
      </div>

      {/* Sticky action bar */}
      <div className="sticky -bottom-4 z-20 -mx-3 -mb-4 mt-8 border-t border-slate-200 bg-[var(--surface-warm)]/95 px-3 pb-7 pt-3 backdrop-blur lg:-bottom-5 lg:-mx-4 lg:-mb-5 lg:px-4 lg:pb-8 dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <p className="hidden min-w-0 flex-1 truncate text-sm text-slate-500 sm:block">
            {submitError ? (
              <span className="text-destructive">{submitError}</span>
            ) : (
              "Next: card, guests and seating, all from the event page."
            )}
          </p>
          <Button type="button" variant="ghost" asChild className="h-11 rounded-xl max-sm:flex-1">
            <Link href="/events/discover?mine=1">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isLoading} className="h-11 rounded-xl px-6 font-semibold max-sm:flex-1">
            {isLoading && <Loader2 className="size-4 animate-spin" />}
            Create event
          </Button>
        </div>
        {submitError && <p className="mt-2 text-sm text-destructive sm:hidden">{submitError}</p>}
      </div>
    </form>
  );
}

export default function NewEventPage() {
  return (
    <Suspense fallback={null}>
      <NewEvent />
    </Suspense>
  );
}

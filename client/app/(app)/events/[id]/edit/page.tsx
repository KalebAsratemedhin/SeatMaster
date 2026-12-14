"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDeleteEventMutation, useGetEventQuery, useUpdateEventMutation } from "@/lib/api/eventsApi";
import type { EventResponse } from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  EVENT_FORM_SECTIONS,
  EventDetailsForm,
  EventFormPreview,
  apiErrorMessage,
  eventPayload,
  formFromEvent,
  formsDiffer,
  validateEventForm,
  type EventFormErrors,
  type EventFormState,
} from "@/components/events/event-details-form";
import { cn } from "@/lib/utils";

const SECTIONS = [...EVENT_FORM_SECTIONS, { id: "danger", label: "Delete event" }];

function EditEventForm({ event }: { event: EventResponse }) {
  const router = useRouter();
  const saved = useMemo(() => formFromEvent(event), [event]);
  const [form, setForm] = useState<EventFormState>(saved);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  const [updateEvent, { isLoading: saving }] = useUpdateEventMutation();
  const [deleteEvent, { isLoading: deleting }] = useDeleteEventMutation();

  const dirty = formsDiffer(form, saved);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  // Highlight the section in view in the side menu.
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: "0px 0px -60% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const update = (next: Partial<EventFormState>) => {
    setForm((prev) => ({ ...prev, ...next }));
    setErrors((prev) => {
      const keys = Object.keys(next) as (keyof EventFormErrors)[];
      if (!keys.some((k) => prev[k])) return prev;
      const copy = { ...prev };
      keys.forEach((k) => delete copy[k]);
      return copy;
    });
  };

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitError(null);
    const found = validateEventForm(form, saved.event_date);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.event_date && !found.name && !found.message ? "when" : "event")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      await updateEvent({ id: event.id, ...eventPayload(form) }).unwrap();
      toast.success("Changes saved");
    } catch (err) {
      setSubmitError(apiErrorMessage(err, "Couldn’t save your changes. Try again."));
    }
  };

  const confirmDelete = async () => {
    try {
      await deleteEvent(event.id).unwrap();
      setDeleteOpen(false);
      toast.success("Event deleted");
      router.push("/events/discover?mine=1");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Couldn’t delete the event."));
    }
  };

  return (
    <form onSubmit={save} noValidate className="mx-auto w-full max-w-7xl">
      <Link
        href={`/events/${event.id}`}
        className="inline-flex max-w-full items-center gap-1.5 text-[13px] text-slate-500 transition-colors hover:text-[var(--brand-navy)] dark:hover:text-white"
      >
        <ArrowLeft className="size-3.5 shrink-0" />
        <span className="truncate">{event.name}</span>
      </Link>
      <header className="mt-4">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand-navy)] md:text-[2.4rem] dark:text-white">
          Event settings
        </h1>
        <p className="mt-2 max-w-xl text-slate-600 dark:text-slate-400">
          Changes show on the guests’ invitation page as soon as you save.
        </p>
      </header>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[170px_minmax(0,1fr)_300px] xl:gap-10">
        {/* Section menu */}
        <nav aria-label="Settings sections" className="hidden xl:sticky xl:top-6 xl:block">
          <ul className="space-y-0.5 border-l border-slate-200 dark:border-slate-800">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className={cn(
                    "-ml-px block border-l-2 py-1.5 pl-4 text-sm transition-colors",
                    active === s.id
                      ? "border-[var(--brand-navy)] font-semibold text-[var(--brand-navy)] dark:border-white dark:text-white"
                      : "border-transparent text-slate-500 hover:text-[var(--brand-navy)] dark:hover:text-white",
                    s.id === "danger" && active !== s.id && "text-slate-400"
                  )}
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-5">
          <EventDetailsForm form={form} onChange={update} errors={errors} />

          <section id="danger" className="scroll-mt-6 rounded-2xl border border-red-200 bg-white p-5 sm:p-6 dark:border-red-900/60 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--brand-navy)] dark:text-white">Delete event</h2>
                <p className="mt-0.5 max-w-md text-sm text-slate-500">
                  Removes the event, its invitations, replies, seating and messages. This can’t be undone.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteOpen(true)}
                className="h-10 rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900 dark:hover:bg-red-950"
              >
                <Trash2 className="size-4" />
                Delete event
              </Button>
            </div>
          </section>
        </div>

        <aside className="hidden lg:sticky lg:top-6 lg:block">
          <EventFormPreview form={form} />
        </aside>
      </div>

      {/* Save bar: only while there is something to save */}
      <div
        className={cn(
          "sticky bottom-0 z-20 mt-8 transition-all duration-200",
          dirty || submitError ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
        )}
        aria-hidden={!(dirty || submitError)}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-2.5 pl-5 shadow-[0_18px_40px_-20px_rgba(15,23,41,0.45)] backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            {submitError ? (
              <span className="truncate text-destructive">{submitError}</span>
            ) : (
              <>
                <span className="size-1.5 shrink-0 rounded-full bg-amber-500" />
                <span className="truncate text-[var(--brand-navy)] dark:text-white">Unsaved changes</span>
              </>
            )}
          </p>
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-xl"
            disabled={saving || !dirty}
            tabIndex={dirty ? 0 : -1}
            onClick={() => {
              setForm(saved);
              setErrors({});
              setSubmitError(null);
            }}
          >
            Discard
          </Button>
          <Button type="submit" className="h-10 rounded-xl px-5 font-semibold" disabled={saving || !dirty} tabIndex={dirty ? 0 : -1}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{event.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Guests will no longer be able to open their invitation. Replies, seating and messages are removed too.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep event</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={deleting}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {deleting && <Loader2 className="size-4 animate-spin" />}
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

export default function EditEventPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const token = useSelector((state: RootState) => state.auth.token);
  const user = useSelector((state: RootState) => state.auth.user);
  const { data: event, isLoading } = useGetEventQuery(id, { skip: !id || !token });

  useEffect(() => {
    if (!token) router.replace("/auth?mode=signin");
  }, [token, router]);

  useEffect(() => {
    if (event && user && event.owner_id !== user.id) router.replace(`/events/${id}`);
  }, [event, user, id, router]);

  if (!token) return null;
  if (isLoading || !event) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }
  if (user && event.owner_id !== user.id) return null;

  // Remount on a fresh copy of the event so the form starts from what was saved.
  return <EditEventForm key={event.updated_at || event.id} event={event} />;
}

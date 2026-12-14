"use client";

import dynamic from "next/dynamic";
import type { LucideIcon } from "lucide-react";
import {
  Award,
  Baby,
  Briefcase,
  Church,
  Flower2,
  Gem,
  Handshake,
  Lightbulb,
  Music,
  Presentation,
  Rocket,
  TreePine,
  Trophy,
  Users,
  Wine,
  Cake,
  Calendar,
  Clock,
  Globe2,
  GraduationCap,
  Heart,
  Lock,
  MapPin,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { EventResponse } from "@/lib/api/eventsApi";
import { formatEventDateLong, formatEventTimeRange } from "@/lib/eventDateTime";
import { eventCountdown } from "@/components/events/event-organizer-overview";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startOfToday } from "date-fns";
import { DatePicker } from "@/components/ui/date-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { cn } from "@/lib/utils";

const LocationPickerMap = dynamic(
  () => import("@/components/map/location-picker-map").then((m) => ({ default: m.LocationPickerMap })),
  { ssr: false, loading: () => <div className="h-[220px] animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" /> }
);

/* ------------------------------------------------------------------ form state */

export type EventFormState = {
  name: string;
  banner_url: string;
  visibility: string;
  event_type: string;
  message: string;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  latitude: number;
  longitude: number;
};

export const EMPTY_EVENT_FORM: EventFormState = {
  name: "",
  banner_url: "",
  visibility: "public",
  event_type: "",
  message: "",
  event_date: "",
  start_time: "18:00:00",
  end_time: "22:00:00",
  location: "",
  latitude: 9.03,
  longitude: 38.74,
};

export function formFromEvent(event: EventResponse): EventFormState {
  return {
    name: event.name,
    banner_url: event.banner_url || "",
    visibility: event.visibility || "public",
    event_type: event.event_type || "",
    message: event.message || "",
    event_date: event.event_date || "",
    start_time: event.start_time || "",
    end_time: event.end_time || "",
    location: event.location || "",
    latitude: event.latitude ?? EMPTY_EVENT_FORM.latitude,
    longitude: event.longitude ?? EMPTY_EVENT_FORM.longitude,
  };
}

export function eventPayload(form: EventFormState) {
  return {
    name: form.name.trim(),
    banner_url: form.banner_url || "",
    visibility: form.visibility,
    event_type: form.event_type || "other",
    message: form.message.trim(),
    event_date: form.event_date,
    start_time: form.start_time,
    end_time: form.end_time,
    location: form.location.trim(),
    latitude: form.latitude,
    longitude: form.longitude,
  };
}

export type EventFormErrors = Partial<Record<"name" | "message" | "event_date", string>>;

/** Today's date in the user's time zone, as YYYY-MM-DD. */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * `savedDate` is the event's current date when editing: an event that already
 * happened can still be edited as long as its date isn't moved.
 */
export function validateEventForm(form: EventFormState, savedDate?: string): EventFormErrors {
  const errors: EventFormErrors = {};
  if (!form.name.trim()) errors.name = "Give your event a name.";
  if (!form.event_date) errors.event_date = "Pick the date.";
  else if (form.event_date < todayISO() && form.event_date !== savedDate)
    errors.event_date = "Pick today or a later date.";
  if (!form.message.trim()) errors.message = "Add a short note for your guests.";
  return errors;
}

/** Whether two forms differ in anything that is saved. */
export function formsDiffer(a: EventFormState, b: EventFormState) {
  return JSON.stringify(eventPayload(a)) !== JSON.stringify(eventPayload(b));
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = error && typeof error === "object" && "data" in error ? (error as { data?: { error?: unknown } }).data : null;
  return typeof data?.error === "string" ? data.error : fallback;
}

/* ------------------------------------------------------------------ options */

const EVENT_TYPES: { value: string; label: string; icon: LucideIcon }[] = [
  { value: "wedding", label: "Wedding", icon: Heart },
  { value: "engagement", label: "Engagement", icon: Gem },
  { value: "party", label: "Birthday", icon: Cake },
  { value: "anniversary", label: "Anniversary", icon: Wine },
  { value: "baby_shower", label: "Baby shower", icon: Baby },
  { value: "graduation", label: "Graduation", icon: GraduationCap },
  { value: "dinner", label: "Dinner", icon: UtensilsCrossed },
  { value: "holiday", label: "Holiday party", icon: TreePine },
  { value: "reunion", label: "Reunion", icon: Users },
  { value: "religious", label: "Religious ceremony", icon: Church },
  { value: "memorial", label: "Memorial", icon: Flower2 },
  { value: "corporate", label: "Corporate", icon: Briefcase },
  { value: "conference", label: "Conference", icon: Presentation },
  { value: "workshop", label: "Workshop", icon: Lightbulb },
  { value: "networking", label: "Networking", icon: Handshake },
  { value: "launch", label: "Product launch", icon: Rocket },
  { value: "gala", label: "Gala / fundraiser", icon: Award },
  { value: "concert", label: "Concert", icon: Music },
  { value: "sports", label: "Sports", icon: Trophy },
  { value: "other", label: "Something else", icon: Sparkles },
];

const VISIBILITY: { value: string; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "private", label: "Private", hint: "Only people you invite can see it and reply.", icon: Lock },
  { value: "public", label: "Public", hint: "Listed in Discover. Anyone can see it and ask to come.", icon: Globe2 },
];

export const EVENT_FORM_SECTIONS = [
  { id: "event", label: "The event" },
  { id: "when", label: "When" },
  { id: "where", label: "Where" },
  { id: "visibility", label: "Who can see it" },
] as const;

/** "4 hours", "1 hr 30 min", or a note when the end is past midnight. */
function durationLabel(start: string, end: string): string | null {
  const mins = (t: string) => {
    const [h, m] = t.split(":").map((n) => parseInt(n, 10));
    return Number.isNaN(h) ? null : h * 60 + (m || 0);
  };
  const a = start ? mins(start) : null;
  const b = end ? mins(end) : null;
  if (a === null || b === null) return null;
  let d = b - a;
  const overnight = d <= 0;
  if (overnight) d += 24 * 60;
  const h = Math.floor(d / 60);
  const m = d % 60;
  const text = [h ? `${h} ${h === 1 ? "hour" : "hours"}` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
  return overnight ? `${text}, ends the next day` : text;
}

/* ------------------------------------------------------------------ pieces */

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none dark:border-slate-700 dark:bg-slate-900";

function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={htmlFor} className="text-sm font-medium text-[var(--brand-navy)] dark:text-white">
          {label}
        </Label>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
      {children}
      {error && <p className="text-[13px] text-destructive">{error}</p>}
    </div>
  );
}

function Section({
  id,
  index,
  title,
  description,
  children,
}: {
  id: string;
  index?: number;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900/60">
      <header className="mb-5 flex items-start gap-3">
        {index !== undefined && (
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--brand-navy)] text-[11px] font-semibold tabular-nums text-white dark:bg-white dark:text-[var(--brand-navy)]">
            {index}
          </span>
        )}
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--brand-navy)] dark:text-white">{title}</h2>
          <p className="mt-0.5 text-sm text-slate-500">{description}</p>
        </div>
      </header>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ the form */

export function EventDetailsForm({
  form,
  onChange,
  errors = {},
  numbered,
}: {
  form: EventFormState;
  onChange: (next: Partial<EventFormState>) => void;
  errors?: EventFormErrors;
  /** Number the sections (create); edit leaves them plain. */
  numbered?: boolean;
}) {
  // Saved types are free text ("Dinner", "dinner"); match the known ones without case.
  const currentType = form.event_type.trim().toLowerCase();
  const knownType = EVENT_TYPES.some((t) => t.value === currentType);
  const types = form.event_type && !knownType
    ? [...EVENT_TYPES.slice(0, -1), { value: form.event_type, label: form.event_type.charAt(0).toUpperCase() + form.event_type.slice(1), icon: Sparkles }, EVENT_TYPES[EVENT_TYPES.length - 1]]
    : EVENT_TYPES;
  const duration = durationLabel(form.start_time, form.end_time);
  const n = (i: number) => (numbered ? i : undefined);

  return (
    <div className="space-y-5">
      <Section id="event" index={n(1)} title="The event" description="What it is, and a few words for your guests.">
        <Field label="Event name" htmlFor="name" error={errors.name}>
          <Input
            id="name"
            placeholder="Summer garden party"
            value={form.name}
            onChange={(e) => onChange({ name: e.target.value })}
            aria-invalid={!!errors.name}
            className={cn(fieldClass, "text-base")}
          />
        </Field>

        <Field label="What kind of event?">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Event type">
            {types.map((t) => {
              const on = currentType === t.value.toLowerCase();
              const Icon = t.icon;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChange({ event_type: t.value })}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
                    on
                      ? "border-[var(--brand-navy)] bg-[var(--brand-navy)] text-white dark:border-white dark:bg-white dark:text-[var(--brand-navy)]"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-[var(--brand-navy)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  <Icon className={cn("size-3.5", on ? "" : "text-slate-400")} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="Note for your guests" htmlFor="message" hint={`${form.message.length} / 600`} error={errors.message}>
          <textarea
            id="message"
            rows={4}
            maxLength={600}
            placeholder="A quiet evening to close out the year. Dinner is served at seven; partners are welcome."
            value={form.message}
            onChange={(e) => onChange({ message: e.target.value })}
            aria-invalid={!!errors.message}
            className="flex w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base leading-relaxed placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-slate-700 dark:bg-slate-900"
          />
        </Field>
      </Section>

      <Section id="when" index={n(2)} title="When" description="The date and the hours guests should plan for.">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Field label="Date" htmlFor="event_date" error={errors.event_date}>
            <DatePicker id="event_date" minDate={startOfToday()} value={form.event_date} onChange={(event_date) => onChange({ event_date })} className={fieldClass} />
          </Field>
          <Field label="Starts" htmlFor="start_time">
            <TimePicker id="start_time" value={form.start_time} onChange={(start_time) => onChange({ start_time })} placeholder="Start" className={fieldClass} />
          </Field>
          <Field label="Ends" htmlFor="end_time" hint="Optional">
            <TimePicker id="end_time" value={form.end_time} onChange={(end_time) => onChange({ end_time })} placeholder="End" className={fieldClass} />
          </Field>
        </div>
        {duration && (
          <p className="inline-flex items-center gap-2 text-[13px] text-slate-500">
            <Clock className="size-3.5" />
            {duration}
          </p>
        )}
      </Section>

      <Section id="where" index={n(3)} title="Where" description="Search for the venue or drop the pin on the map.">
        <Field label="Venue" htmlFor="location" hint="Shown to guests">
          <Input
            id="location"
            placeholder="Kuriftu Resort & Spa, Bishoftu"
            value={form.location}
            onChange={(e) => onChange({ location: e.target.value })}
            className={fieldClass}
          />
        </Field>
        <div className="relative isolate z-0 overflow-hidden rounded-xl">
          <LocationPickerMap
            latitude={form.latitude}
            longitude={form.longitude}
            onLocationChange={(latitude, longitude, label) =>
              onChange({
                latitude,
                longitude,
                // Fill the venue from the search only while it is still empty.
                ...(label && !form.location.trim() ? { location: label.split(",").slice(0, 2).join(",").trim() } : {}),
              })
            }
            height="220px"
          />
        </div>
      </Section>

      <Section id="visibility" index={n(4)} title="Who can see it" description="You can change this later.">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Visibility">
          {VISIBILITY.map((v) => {
            const on = form.visibility === v.value;
            const Icon = v.icon;
            return (
              <button
                key={v.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ visibility: v.value })}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors",
                  on
                    ? "border-[var(--brand-navy)] bg-[var(--brand-navy)]/[0.03] ring-1 ring-[var(--brand-navy)] dark:border-white dark:ring-white"
                    : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                )}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full",
                    on ? "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[var(--brand-navy)] dark:text-white">{v.label}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-slate-500">{v.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

/* ------------------------------------------------------------------ live preview */

/** What guests will see at the top of their invitation page, updated as the host types. */
export function EventFormPreview({ form }: { form: EventFormState }) {
  const typeLabel = EVENT_TYPES.find((t) => t.value === form.event_type.trim().toLowerCase())?.label ?? form.event_type;
  const countdown = form.event_date ? eventCountdown(form.event_date) : null;
  const when = form.event_date ? formatEventDateLong(form.event_date) : "";
  const hours = formatEventTimeRange(form.start_time, form.end_time);

  return (
    <div>
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">What guests will see</p>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[var(--surface-warm)] shadow-[0_20px_40px_-28px_rgba(15,23,41,0.35)] dark:border-slate-700 dark:bg-slate-900">
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            {typeLabel && typeLabel !== "Something else" && (
              <span className="font-semibold uppercase tracking-[0.2em] text-[var(--brand-amber)]">{typeLabel}</span>
            )}
            {countdown && (
              <span className="rounded-full bg-[var(--brand-amber-light)] px-2 py-0.5 font-semibold text-[var(--brand-amber)]">{countdown}</span>
            )}
          </div>
          <h3 className={cn("mt-2 font-display text-2xl font-semibold leading-tight tracking-tight", form.name.trim() ? "text-[var(--brand-navy)] dark:text-white" : "text-slate-300")}>
            {form.name.trim() || "Your event’s name"}
          </h3>
          <ul className="mt-3 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
            <li className="flex items-center gap-2">
              <Calendar className="size-3.5 shrink-0 text-slate-400" />
              {when || <span className="text-slate-400">Date to come</span>}
            </li>
            {hours && (
              <li className="flex items-center gap-2">
                <Clock className="size-3.5 shrink-0 text-slate-400" />
                {hours}
              </li>
            )}
            <li className="flex items-center gap-2">
              <MapPin className="size-3.5 shrink-0 text-slate-400" />
              {form.location.trim() || <span className="text-slate-400">Venue to come</span>}
            </li>
          </ul>
          {form.message.trim() && (
            <blockquote className="mt-4 line-clamp-5 border-l-2 border-[var(--brand-amber)] pl-3 text-[13px] italic leading-relaxed text-slate-600 dark:text-slate-400">
              {form.message.trim()}
            </blockquote>
          )}
        </div>
      </div>
      <p className="mt-2.5 flex items-center gap-1.5 text-[12px] text-slate-500">
        {form.visibility === "private" ? <Lock className="size-3" /> : <Globe2 className="size-3" />}
        {form.visibility === "private" ? "Private: only invited guests can open it." : "Public: listed in Discover."}
      </p>
    </div>
  );
}

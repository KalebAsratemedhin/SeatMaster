"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import {
  useGetEventSeatingQuery,
  useGetMyInvitationsQuery,
  useRespondToInviteMutation,
  type EventResponse,
} from "@/lib/api/eventsApi";
import type { RootState } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/api/errors";
import { SeatingChartFloor } from "@/components/events/seating-chart-floor";
import { EventGuestTicketPanel } from "@/components/events/event-guest-ticket-panel";
import { ticketApi } from "@/lib/api/ticketApi";
import { Check, Loader2, PartyPopper, User, Users, X } from "lucide-react";
import { toast } from "sonner";

type AttendanceChoice = "confirmed" | "declined";

function RsvpFormFields({
  event,
  inviteId,
  inviteStatus,
  initialSeatIds,
  initialPlusOne,
}: {
  event: EventResponse;
  inviteId?: string;
  inviteStatus?: string;
  initialSeatIds: string[];
  initialPlusOne: boolean;
}) {
  const id = event.id;
  const router = useRouter();
  const dispatch = useDispatch();
  const token = useSelector((s: RootState) => s.auth.token);
  const { data: seating = [] } = useGetEventSeatingQuery(id, { skip: !id });

  const [attendance, setAttendance] = useState<AttendanceChoice | null>(() => {
    if (inviteStatus === "confirmed") return "confirmed";
    if (inviteStatus === "declined") return "declined";
    return null;
  });
  /** What the guest clicked; seats someone else has since taken are filtered out below. */
  const [pickedSeatIds, setSelectedSeatIds] = useState(initialSeatIds);
  const [plusOne, setPlusOne] = useState(initialPlusOne);
  const [dietary, setDietary] = useState("");
  const [justConfirmed, setJustConfirmed] = useState(false);
  const maxSeats = plusOne ? 2 : 1;
  const showTicket = inviteStatus === "confirmed" || justConfirmed;

  const [respondToInvite, { isLoading: isSubmitting, error: submitError }] =
    useRespondToInviteMutation();

  // Seating is live: a seat this guest picked but hasn't sent yet can be taken by someone
  // else. Such seats drop out of the selection, so they can't submit into a conflict.
  const takenByOthers = useMemo(() => {
    const ids = new Set<string>();
    for (const t of seating) {
      for (const s of t.seats) {
        if (s.invite_id && s.invite_id !== inviteId) ids.add(s.id);
      }
    }
    return ids;
  }, [seating, inviteId]);
  const selectedSeatIds = useMemo(
    () => pickedSeatIds.filter((sid) => !takenByOthers.has(sid)),
    [pickedSeatIds, takenByOthers]
  );

  // Tell the guest once per seat lost.
  const announcedLost = useRef(new Set<string>());
  useEffect(() => {
    const lost = pickedSeatIds.filter((sid) => takenByOthers.has(sid) && !announcedLost.current.has(sid));
    if (lost.length === 0) return;
    lost.forEach((sid) => announcedLost.current.add(sid));
    toast.info(
      lost.length === 1
        ? "Someone just took the seat you picked. Please choose another."
        : "Someone just took the seats you picked. Please choose again."
    );
  }, [pickedSeatIds, takenByOthers]);

  const handlePlusOneChange = (next: boolean) => {
    setPlusOne(next);
    if (!next) setSelectedSeatIds(selectedSeatIds.slice(0, 1));
  };

  const handleSeatSelect = (seatId: string) => {
    // Work from the effective selection so seats lost to other guests don't count.
    if (selectedSeatIds.includes(seatId)) setSelectedSeatIds(selectedSeatIds.filter((x) => x !== seatId));
    else if (selectedSeatIds.length < maxSeats) setSelectedSeatIds([...selectedSeatIds, seatId]);
    // All seats chosen: tapping another one moves the last pick there (with a plus-one,
    // that's the guest's seat; yours stays put).
    else setSelectedSeatIds([...selectedSeatIds.slice(0, maxSeats - 1), seatId]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (attendance === null) return;
    if (!token) {
      router.replace(
        `/auth?mode=signin&redirect=${encodeURIComponent(`/invite/${id}?tab=rsvp`)}`
      );
      return;
    }
    respondToInvite({
      eventId: id,
      status: attendance,
      seat_id: attendance === "confirmed" ? selectedSeatIds[0] ?? undefined : undefined,
      guest_seat_id: attendance === "confirmed" ? selectedSeatIds[1] ?? undefined : undefined,
    })
      .unwrap()
      .then(() => {
        if (attendance === "confirmed") {
          setJustConfirmed(true);
          dispatch(ticketApi.util.invalidateTags([{ type: "Ticket", id }]));
          toast.success("Confirmed");
        } else {
          setJustConfirmed(false);
          toast.success("Saved");
        }
      })
      .catch(() => {});
  };

  const isEventPast =
    event.event_date != null && event.event_date < new Date().toISOString().slice(0, 10);

  if (isEventPast) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">
        This event has already passed, so replies are closed.
      </p>
    );
  }

  const going = attendance === "confirmed";
  const seatLabels = selectedSeatIds.map((sid) => {
    for (const t of seating) {
      const seat = t.seats?.find((x) => x.id === sid);
      if (seat) return `${t.name} · Seat ${seat.label}`;
    }
    return "Seat";
  });
  const savedReply = inviteStatus === "confirmed" || inviteStatus === "declined" ? inviteStatus : null;
  const changed =
    attendance !== savedReply ||
    (going && (selectedSeatIds.join() !== initialSeatIds.join() || plusOne !== initialPlusOne));

  const summary =
    attendance === null
      ? "Choose whether you can come."
      : !going
        ? "You’re letting the host know you can’t come."
        : [plusOne ? "You and a guest" : "Just you", seatLabels.length ? seatLabels.join(", ") : null]
            .filter(Boolean)
            .join(" · ");

  let step = 0;

  return (
    <>
      {!token && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[var(--brand-amber)]/30 bg-[var(--brand-amber-light)]/60 px-5 py-4 text-sm text-[var(--brand-navy)] sm:flex-row sm:items-center sm:justify-between dark:text-white">
          <p>Sign in with the email your invitation was sent to, so the host knows it&apos;s you.</p>
          <Button asChild size="sm" className="shrink-0 rounded-xl">
            <Link href={`/auth?mode=signin&redirect=${encodeURIComponent(`/invite/${id}?tab=rsvp&continue=1`)}`}>
              Sign in
            </Link>
          </Button>
        </div>
      )}

      {savedReply && token && (
        <div
          className={`mb-7 flex items-center gap-3 rounded-2xl px-5 py-4 ${
            savedReply === "confirmed"
              ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          }`}
        >
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
              savedReply === "confirmed" ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
            }`}
          >
            {savedReply === "confirmed" ? <Check className="size-4" /> : <X className="size-4" />}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{savedReply === "confirmed" ? "You’re going." : "You’ve said you can’t make it."}</p>
            <p className="text-sm opacity-80">You can change your reply below at any time before the event.</p>
          </div>
        </div>
      )}

      {showTicket && token && (
        <div className="mb-8">
          <EventGuestTicketPanel eventId={id} />
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <Step n={++step} title="Can you come?">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Attendance">
            <ChoiceCard
              name="attendance"
              checked={attendance === "confirmed"}
              onSelect={() => setAttendance("confirmed")}
              icon={<PartyPopper className="size-5" />}
              title="Yes, I’ll be there"
              hint="Count me in"
              tone="yes"
            />
            <ChoiceCard
              name="attendance"
              checked={attendance === "declined"}
              onSelect={() => setAttendance("declined")}
              icon={<X className="size-5" />}
              title="Sorry, I can’t come"
              hint="Let the host know"
              tone="no"
            />
          </div>
        </Step>

        {going && (
          <Step n={++step} title="Who’s coming?">
            <div className="grid grid-cols-2 gap-3 sm:max-w-md" role="radiogroup" aria-label="Guests">
              <ChoiceCard
                name="party"
                checked={!plusOne}
                onSelect={() => handlePlusOneChange(false)}
                icon={<User className="size-5" />}
                title="Just me"
                compact
              />
              <ChoiceCard
                name="party"
                checked={plusOne}
                onSelect={() => handlePlusOneChange(true)}
                icon={<Users className="size-5" />}
                title="Me + 1"
                compact
              />
            </div>
          </Step>
        )}

        {going && seating.length > 0 && (
          <Step
            n={++step}
            title={plusOne ? "Pick two seats" : "Pick your seat"}
            aside={
              <span className="text-[13px] text-slate-500">
                {selectedSeatIds.length} of {maxSeats} chosen
              </span>
            }
          >
            <p className="-mt-1 mb-4 text-sm text-slate-500">
              {selectedSeatIds.length >= maxSeats
                ? "Tap another free seat to switch."
                : plusOne
                  ? "Tap a seat for you, then one for your guest."
                  : "Tap a free seat. You can change it later."}
            </p>
            <div className="relative isolate z-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900/60">
              <SeatingChartFloor
                tables={seating}
                selectable
                selectedSeatIds={selectedSeatIds}
                currentInviteId={inviteId}
                onSeatSelect={handleSeatSelect}
              />
            </div>
          </Step>
        )}

        {going && (
          <Step n={++step} title="Anything the host should know?" optional>
            <Textarea
              id="dietary"
              placeholder="Allergies, dietary needs, accessibility…"
              rows={3}
              value={dietary}
              onChange={(e) => setDietary(e.target.value)}
              className="w-full resize-none rounded-xl bg-white dark:bg-slate-900"
            />
          </Step>
        )}

        {submitError && (
          <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-400">
            {getErrorMessage(submitError)}
          </p>
        )}

        {/* Summary + send, pinned to the bottom while the form scrolls */}
        <div className="sticky bottom-0 z-10 -mx-1 mt-2 bg-[var(--surface-warm)]/95 px-1 pb-4 pt-3 backdrop-blur-sm">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-[0_10px_30px_-18px_rgba(15,23,41,0.35)] sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-900">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-500">Your reply</p>
              <p className="truncate text-sm font-medium text-[var(--brand-navy)] dark:text-white">{summary}</p>
            </div>
            <Button
              type="submit"
              disabled={attendance === null || isSubmitting || (!!savedReply && !changed)}
              className="h-11 shrink-0 rounded-xl px-6"
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {!token ? "Sign in to reply" : savedReply ? (changed ? "Update reply" : "Reply sent") : "Send reply"}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}

function Step({
  n,
  title,
  optional,
  aside,
  children,
}: {
  n: number;
  title: string;
  optional?: boolean;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="relative pb-8 pl-11">
      <span className="absolute left-0 top-0 flex size-7 items-center justify-center rounded-full bg-[var(--brand-navy)] text-xs font-semibold text-white dark:bg-white dark:text-[var(--brand-navy)]">
        {n}
      </span>
      <span aria-hidden className="absolute bottom-2 left-[13px] top-9 w-px bg-slate-200 dark:bg-slate-700" />
      <div className="mb-3.5 flex items-baseline justify-between gap-3 pt-0.5">
        <h3 className="text-[17px] font-semibold text-[var(--brand-navy)] dark:text-white">
          {title}
          {optional && <span className="ml-2 text-xs font-medium text-slate-400">Optional</span>}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ChoiceCard({
  name,
  checked,
  onSelect,
  icon,
  title,
  hint,
  tone = "neutral",
  compact,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  hint?: string;
  tone?: "yes" | "no" | "neutral";
  compact?: boolean;
}) {
  const on =
    tone === "yes"
      ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 dark:bg-emerald-950/40"
      : tone === "no"
        ? "border-slate-500 bg-slate-50 ring-1 ring-slate-500 dark:bg-slate-800"
        : "border-[var(--brand-navy)] bg-slate-50 ring-1 ring-[var(--brand-navy)] dark:border-white dark:bg-slate-800 dark:ring-white";
  const iconOn = tone === "yes" ? "bg-emerald-600 text-white" : tone === "no" ? "bg-slate-600 text-white" : "bg-[var(--brand-navy)] text-white dark:bg-white dark:text-[var(--brand-navy)]";
  return (
    <label
      className={`flex cursor-pointer items-center gap-3.5 rounded-2xl border bg-white transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-14px_rgba(15,23,41,0.4)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring dark:bg-slate-900 ${
        compact ? "px-4 py-3" : "px-5 py-4"
      } ${checked ? on : "border-slate-200 dark:border-slate-700"}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="sr-only" />
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-full transition-colors ${
          checked ? iconOn : "bg-slate-100 text-slate-500 dark:bg-slate-800"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-[var(--brand-navy)] dark:text-white">{title}</span>
        {hint && <span className="block text-[13px] text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

export function EventGuestRsvpForm({ event }: { event: EventResponse }) {
  const token = useSelector((s: RootState) => s.auth.token);
  const { data: invitationsData } = useGetMyInvitationsQuery(
    { limit: 100, offset: 0 },
    { skip: !token }
  );
  const invite = invitationsData?.items?.find((inv) => inv.event.id === event.id)?.invite;
  const initialSeatIds: string[] = [];
  if (invite?.seat_id != null) initialSeatIds.push(invite.seat_id);
  if (invite?.guest_seat_id != null) initialSeatIds.push(invite.guest_seat_id);

  return (
    <RsvpFormFields
      key={`${invite?.id ?? "none"}:${invite?.status ?? ""}:${invite?.seat_id ?? ""}:${invite?.guest_seat_id ?? ""}`}
      event={event}
      inviteId={invite?.id}
      inviteStatus={invite?.status}
      initialSeatIds={initialSeatIds}
      initialPlusOne={invite?.guest_seat_id != null}
    />
  );
}

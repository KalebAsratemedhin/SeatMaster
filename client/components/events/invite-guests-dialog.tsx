"use client";

import { useMemo, useRef, useState } from "react";
import { useBulkInviteToEventMutation, type EventInviteResponse } from "@/lib/api/eventsApi";
import { mergeGuestEmails, parseEmailsFromSpreadsheet, splitEmailCandidates } from "@/lib/parseGuestEmails";
import { rememberInviteJob } from "@/lib/inviteJobStore";
import { getInitialsFromEmail } from "@/lib/user-display";
import { GuestAttendeeRecommendations } from "@/components/events/guest-attendee-recommendations";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileSpreadsheet, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

function apiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "data" in error) {
    const msg = (error as { data?: { error?: string } }).data?.error;
    if (typeof msg === "string") return msg;
  }
  return fallback;
}

/**
 * Build a list of guest emails (paste, spreadsheet, or people you've invited before),
 * then send them in one background job.
 */
export function InviteGuestsDialog({
  eventId,
  invites,
  open,
  onOpenChange,
}: {
  eventId: string;
  /** Everyone already invited, so they aren't queued twice. */
  invites: EventInviteResponse[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [bulkInvite] = useBulkInviteToEventMutation();

  const invitedByEmail = useMemo(() => {
    const m = new Map<string, string>();
    for (const inv of invites) m.set(inv.email.toLowerCase(), inv.status);
    return m;
  }, [invites]);
  const invitedEmails = useMemo(() => new Set(invitedByEmail.keys()), [invitedByEmail]);

  const addEmails = (candidates: string[]) => {
    setError(null);
    const { added, skippedInvalid, skippedDuplicate } = mergeGuestEmails(pending, candidates, invitedEmails);
    if (added.length === 0) {
      if (skippedInvalid > 0 && skippedDuplicate === 0) setError("No valid email addresses found.");
      else if (skippedDuplicate > 0) setError("Those emails are already invited or in the list.");
      return false;
    }
    setPending((prev) => [...prev, ...added]);
    return true;
  };

  const addFromDraft = () => {
    const candidates = splitEmailCandidates(draft);
    if (!candidates.length) {
      setError("No valid email addresses found.");
      return;
    }
    if (addEmails(candidates)) setDraft("");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      addEmails(await parseEmailsFromSpreadsheet(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read spreadsheet");
    } finally {
      setImporting(false);
    }
  };

  const reset = () => {
    setDraft("");
    setPending([]);
    setError(null);
  };

  const handleSend = async () => {
    if (pending.length === 0) return;
    setSending(true);
    setError(null);
    try {
      const queued = await bulkInvite({ eventId, emails: pending }).unwrap();
      rememberInviteJob(eventId, queued.job_id);
      toast.success(queued.queued === 1 ? "Invitation sent" : `${queued.queued} invitations sent`);
      reset();
      onOpenChange(false);
    } catch (err) {
      setError(apiErrorMessage(err, "Failed to send invitations"));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setError(null);
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Invite guests</DialogTitle>
          <DialogDescription>
            Paste emails, import a spreadsheet, or search past guests and SeatMaster users. Invitations go out in the background.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <textarea
            rows={4}
            autoFocus
            placeholder={"guest@example.com, friend@example.com\nOne per line works too"}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) addFromDraft();
            }}
            className="flex w-full rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className="rounded-xl" disabled={!draft.trim()} onClick={addFromDraft}>
              <Plus className="size-4" />
              Add to list
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="ghost" className="rounded-xl" disabled={importing} onClick={() => fileRef.current?.click()}>
              {importing ? <Loader2 className="size-4 animate-spin" /> : <FileSpreadsheet className="size-4" />}
              Import Excel/CSV
            </Button>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        {pending.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">To invite · {pending.length}</p>
            <ul className="flex flex-wrap gap-1.5">
              {pending.map((email) => (
                <li
                  key={email}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-1 pr-1.5 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                    {getInitialsFromEmail(email)}
                  </span>
                  {email}
                  <button
                    type="button"
                    onClick={() => setPending((prev) => prev.filter((e) => e !== email))}
                    className="flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
                    aria-label={`Remove ${email}`}
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <GuestAttendeeRecommendations
          excludeEventId={eventId}
          alreadyQueued={new Set(pending.map((e) => e.toLowerCase()))}
          invitedByEmail={invitedByEmail}
          onAddEmails={addEmails}
        />

        <DialogFooter>
          <Button type="button" variant="ghost" className="rounded-xl" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" className="rounded-xl" disabled={sending || pending.length === 0} onClick={() => void handleSend()}>
            {sending && <Loader2 className="size-4 animate-spin" />}
            {pending.length > 0 ? `Send ${pending.length} invitation${pending.length === 1 ? "" : "s"}` : "Send invitations"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

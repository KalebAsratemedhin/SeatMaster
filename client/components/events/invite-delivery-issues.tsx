"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useBulkInviteToEventMutation,
  useLazyGetInviteJobQuery,
  type InviteJobStatusResponse,
} from "@/lib/api/eventsApi";
import {
  forgetInviteJob,
  INVITE_JOBS_CHANGED,
  listInviteJobs,
  rememberInviteJob,
} from "@/lib/inviteJobStore";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

type InviteDeliveryIssuesProps = {
  eventId: string;
  /** Bump when a new job is queued so we re-read localStorage. */
  refreshKey?: number;
};

/** Most jobs finish in a few seconds; only call it "still sending" after this long. */
const SLOW_AFTER_MS = 15_000;
/** Check quickly at first so a normal send clears before anyone notices, then ease off. */
const FAST_POLL_MS = 1_500;
const SLOW_POLL_MS = 4_000;

type FailureRow = {
  jobId: string;
  email: string;
  error: string;
};

export function InviteDeliveryIssues({ eventId, refreshKey = 0 }: InviteDeliveryIssuesProps) {
  const [fetchJob] = useLazyGetInviteJobQuery();
  const [bulkInvite, { isLoading: retrying }] = useBulkInviteToEventMutation();
  const [jobs, setJobs] = useState<InviteJobStatusResponse[]>([]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    // Last good status per job, so a failed poll (e.g. API briefly down) doesn't hide the banner.
    const lastKnown = new Map<string, InviteJobStatusResponse>();

    // Runs can overlap (a new send during a poll); only the newest one may update the banner.
    let latestRun = 0;

    const run = async () => {
      window.clearTimeout(timer);
      const runId = ++latestRun;
      const stored = listInviteJobs(eventId);
      if (stored.length === 0) {
        if (!cancelled) setJobs([]);
        return;
      }
      const results = await Promise.all(
        stored.map(async (s) => {
          try {
            const job = await fetchJob({ eventId, jobId: s.jobId }).unwrap();
            lastKnown.set(s.jobId, job);
            return job;
          } catch (err) {
            if ((err as { status?: unknown })?.status === 404) {
              forgetInviteJob(eventId, s.jobId);
              lastKnown.delete(s.jobId);
              return null;
            }
            return lastKnown.get(s.jobId) ?? null;
          }
        })
      );
      if (cancelled || runId !== latestRun) return;

      const now = Date.now();
      const visible: InviteJobStatusResponse[] = [];
      let sending = false;
      let oldestSendingAge = 0;
      results.forEach((job, i) => {
        if (!job) return;
        const done = job.status !== "queued" && job.status !== "running";
        if (done && (job.errors?.length ?? 0) === 0) {
          // Finished cleanly: nothing to show, stop tracking it.
          forgetInviteJob(eventId, job.job_id);
          lastKnown.delete(job.job_id);
          return;
        }
        if (!done) {
          sending = true;
          const queuedAt = Date.parse(stored[i].queuedAt);
          const age = Number.isNaN(queuedAt) ? Infinity : now - queuedAt;
          oldestSendingAge = Math.max(oldestSendingAge, age);
          // A job that's only just been queued is normal, not news.
          if (age < SLOW_AFTER_MS) return;
        }
        visible.push(job);
      });
      setJobs(visible);

      // Only keep polling while something is still sending.
      if (sending) {
        timer = window.setTimeout(
          () => void run(),
          oldestSendingAge < SLOW_AFTER_MS ? FAST_POLL_MS : SLOW_POLL_MS
        );
      }
    };

    void run();
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ eventId?: string }>).detail;
      if (!detail?.eventId || detail.eventId === eventId) void run();
    };
    window.addEventListener(INVITE_JOBS_CHANGED, onChanged);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(INVITE_JOBS_CHANGED, onChanged);
    };
  }, [eventId, fetchJob, refreshKey]);

  const failures = useMemo(() => {
    const rows: FailureRow[] = [];
    for (const job of jobs) {
      for (const err of job.errors ?? []) {
        if (!err.email) continue;
        rows.push({ jobId: job.job_id, email: err.email, error: err.error || "Send failed" });
      }
    }
    // Dedupe by email — keep latest error text
    const byEmail = new Map<string, FailureRow>();
    for (const row of rows) {
      byEmail.set(row.email.toLowerCase(), row);
    }
    return [...byEmail.values()];
  }, [jobs]);

  const inFlight = jobs.some((j) => j.status === "queued" || j.status === "running");

  if (failures.length === 0 && !inFlight) return null;

  const retryAll = async () => {
    const emails = failures.map((f) => f.email);
    if (emails.length === 0) return;
    try {
      const queued = await bulkInvite({ eventId, emails }).unwrap();
      for (const f of failures) forgetInviteJob(eventId, f.jobId);
      // Dispatches INVITE_JOBS_CHANGED, so the list re-reads after the old jobs are gone.
      rememberInviteJob(eventId, queued.job_id);
      toast.success("Retrying failed invitations");
    } catch {
      toast.error("Could not retry failed invitations");
    }
  };

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <div>
            <p className="text-sm font-medium text-foreground">
              {failures.length > 0
                ? `${failures.length} invite${failures.length === 1 ? "" : "s"} failed to send`
                : "Invites are still sending…"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {failures.length > 0
                ? "These addresses never received email. You can retry them."
                : "This clears once all invitations have gone out."}
            </p>
          </div>
        </div>
        {failures.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-lg"
            disabled={retrying}
            onClick={() => void retryAll()}
          >
            {retrying ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="mr-1.5 size-3.5" />
            )}
            Retry failed
          </Button>
        )}
      </div>
      {failures.length > 0 && (
        <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto text-sm">
          {failures.map((f) => (
            <li
              key={`${f.jobId}-${f.email}`}
              className="flex flex-wrap items-baseline justify-between gap-2 text-muted-foreground"
            >
              <span className="truncate font-medium text-foreground">{f.email}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

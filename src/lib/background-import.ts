/**
 * The ride import after login or consent, run in the background so the rider can look at
 * their profile while it fills up. The job (with the PubliBike token) waits in this tab's
 * sessionStorage, so a reload of /me picks it up again; the server knows where it got to
 * (`history_resume_at`), so starting over from the newest page costs one proof. Holds the
 * `pm-sync` lock so daily sync doesn't run beside it.
 */
import { proofErrorText, proveHistory } from './tlsn-browser';
import { logout, markSynced, settle } from './velospot-browser';

const RETRY_MS = 10 * 60_000;

const JOB_KEY = 'pm_import';

type Job = { token: string; keep: boolean; startOffset?: number };
export type ImportState =
  | { phase: 'running'; added: number }
  | { phase: 'done'; added: number; more: boolean }
  | { phase: 'failed'; added: number; message: string };

let state: ImportState | null = null;
let running = false;
const listeners = new Set<() => void>();

function set(s: ImportState) {
  state = s;
  for (const l of listeners) l();
}

export function subscribeImport(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const importState = () => state;

function savedJob(): Job | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(JOB_KEY) ?? 'null') as Partial<Job> | null;
    return typeof v?.token === 'string'
      ? { token: v.token, keep: v.keep !== false, startOffset: v.startOffset ?? undefined }
      : null;
  } catch {
    return null;
  }
}

function clearJob() {
  try {
    sessionStorage.removeItem(JOB_KEY);
  } catch {}
}

/** Queues an import for this tab; `resumeImport` (on /me) runs it. */
export function queueImport(job: Job) {
  try {
    sessionStorage.setItem(JOB_KEY, JSON.stringify(job));
  } catch {
    // No storage: run it straight away, it lives as long as this page does.
    void run(job);
  }
}

/** Runs the queued import, if there is one and it isn't running yet. */
export function resumeImport(onProgress: () => void) {
  const job = savedJob();
  if (!job || running) return;
  void run(job, onProgress);
}

async function run(job: Job, onProgress?: () => void) {
  running = true;
  set({ phase: 'running', added: 0 });
  const go = async () => {
    const r = await proveHistory(job.token, {
      pagesPerProof: 5,
      maxProofs: 40,
      startOffset: job.startOffset,
      onProgress: (added) => {
        set({ phase: 'running', added });
        onProgress?.();
      },
    });
    clearJob();
    if (r.ok) {
      await settle(job.token, job.keep);
      if (r.more) markSynced(RETRY_MS); // daily sync carries on soon
      set({ phase: 'done', added: r.added, more: r.more });
    } else if (job.keep && r.error !== 'expired') {
      // Keep the login, so daily sync tries again on a visit in a few minutes.
      await settle(job.token, true);
      markSynced(RETRY_MS);
      set({ phase: 'failed', added: state?.added ?? 0, message: proofErrorText(r.error) });
    } else {
      await logout(job.token);
      set({ phase: 'failed', added: state?.added ?? 0, message: proofErrorText(r.error) });
    }
    onProgress?.();
  };
  try {
    if (navigator.locks) await navigator.locks.request('pm-sync', go);
    else await go();
  } finally {
    running = false;
  }
}

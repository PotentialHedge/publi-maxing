/**
 * The ride import after login or consent, run in the background so the rider can look at
 * their profile while it fills up. The job (with the PubliBike token) waits in this tab's
 * sessionStorage, so a reload of /me picks it up again; the server knows where it got to
 * (`history_resume_at`), so starting over from the newest page costs one proof. Holds the
 * `pm-sync` lock so daily sync doesn't run beside it.
 */
import { proofErrorText, proveHistory } from './tlsn-browser';
import { keepForSync, markSynced } from './velospot-browser';

const RETRY_MS = 10 * 60_000;

const JOB_KEY = 'pm_import';

type Job = { token: string; startOffset?: number };
export type ImportState =
  | { phase: 'running'; added: number }
  | { phase: 'done'; added: number; more: boolean }
  | { phase: 'failed'; added: number; message: string };

let state: ImportState | null = null;
let running = false;
/** Refreshes the page as rides come in; set by `ImportRunner`, which stays mounted on every page. */
let onProgress: (() => void) | undefined;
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
    return typeof v?.token === 'string' ? { token: v.token, startOffset: v.startOffset ?? undefined } : null;
  } catch {
    return null;
  }
}

function clearJob() {
  try {
    sessionStorage.removeItem(JOB_KEY);
  } catch {}
}

/**
 * Starts an import for this tab right away, so the rider sees it running as soon as login
 * moves them on. It's also kept in sessionStorage, so a reload picks it up (`resumeImport`).
 */
export function queueImport(job: Job) {
  try {
    sessionStorage.setItem(JOB_KEY, JSON.stringify(job));
  } catch {
    // No storage: it lives as long as this page does.
  }
  if (!running) void run(job);
}

/** Runs the import saved in this tab (after a reload), if there is one and it isn't running yet. */
export function resumeImport(refresh: () => void) {
  onProgress = refresh;
  const job = savedJob();
  if (!job || running) return;
  void run(job);
}

async function run(job: Job) {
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
      keepForSync(job.token);
      if (r.more) markSynced(RETRY_MS); // daily sync carries on soon
      set({ phase: 'done', added: r.added, more: r.more });
    } else {
      // Keep the login (unless PubliBike dropped it): daily sync tries again in a few minutes.
      if (r.error !== 'expired') {
        keepForSync(job.token);
        markSynced(RETRY_MS);
      }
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

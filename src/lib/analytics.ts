/**
 * Page analytics: a self-hosted Umami instance, website "publimaxxing".
 * Constants, not env: the image build sees no `.env*`. Neither is a secret; both ship in every page.
 */
export const UMAMI_SCRIPT = 'https://analytics.potentialhedge.com/script.js';
export const UMAMI_WEBSITE_ID = 'f8bff169-461b-43fe-8fef-8e67f9534fa9';
/** Only hits from this host count, so `npm run dev` loads the script and records nothing. */
export const UMAMI_DOMAIN = 'publi.potentialhedge.com';

/** Query parameters analytics may see: the board window and the two stations of a route. */
const KEPT_PARAMS: ReadonlySet<string> = new Set([
  'w',
  'from',
  'to',
  'ref',
  'utm_source',
  'utm_medium',
  'utm_campaign',
]);

/**
 * `url` as analytics may record it: our own URLs keep their path and the parameters above, other sites' only
 * origin and path, and never a hash. An allowlist, so a parameter added later stays out until someone decides.
 */
export function analyticsUrl(url: string, origin: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url, origin);
  } catch {
    return '';
  }
  parsed.hash = '';
  parsed.username = '';
  parsed.password = '';
  if (parsed.origin !== new URL(origin).origin) {
    parsed.search = '';
    return parsed.toString();
  }
  const kept = new URLSearchParams();
  for (const [key, value] of parsed.searchParams) if (KEPT_PARAMS.has(key)) kept.append(key, value);
  parsed.search = kept.toString();
  return parsed.toString();
}

/** Steps we count, to see where sign-in and sharing get stuck. A fixed list: nothing free-form reaches Umami. */
export type AnalyticsEvent =
  | 'login-code-sent'
  | 'login-failed'
  | 'login-proved'
  | 'consent-agreed'
  | 'sync-done'
  | 'sync-failed'
  | 'wrapped-video-made'
  | 'wrapped-shared'
  | 'wrapped-downloaded';

/**
 * Count one event. `data` holds only short fixed labels (a step, an error code, a video mode), never anything
 * about the rider. Before the tracker loads, or with it blocked, nothing happens.
 */
export function track(event: AnalyticsEvent, data?: Record<string, string>): void {
  try {
    (window as unknown as { umami?: { track(e: string, d?: Record<string, string>): void } }).umami?.track(event, data);
  } catch {
    // analytics never breaks the page
  }
}

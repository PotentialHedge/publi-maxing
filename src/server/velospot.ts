/**
 * The few read-only velospot calls publimaxxing makes (docs/velospot-api.md).
 * Nothing here may rent, unlock, pay or change an account.
 */
import { z } from 'zod';

const BASE = 'https://velospot.info/customer/public/api/pbvsng';
const UA = 'publimaxxing/0.1 (+https://publi.potentialhedge.com/about)';

export class VelospotError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('User-Agent', UA);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (init.token) headers.set('AuthenticationToken', init.token);
  const res = await fetch(BASE + path, { ...init, headers, signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  const text = await res.text();
  if (!res.ok) throw new VelospotError(`velospot ${path}: ${res.status} ${text.slice(0, 200)}`, res.status);
  return text ? JSON.parse(text) : null;
}

export async function startLogin(phoneNumber: string): Promise<string> {
  const r = z
    .object({ loginToken: z.string().min(1) })
    .parse(await call('/loginProcess', { method: 'POST', body: JSON.stringify({ phoneNumber }) }));
  return r.loginToken;
}

export async function verifyOtp(loginToken: string, otpCode: number): Promise<string> {
  const r = z
    .object({ authenticationToken: z.string().min(1) })
    .parse(await call('/verifyOtpCode', { method: 'POST', body: JSON.stringify({ otpCode, loginToken }) }));
  return r.authenticationToken;
}

/** Only the id: the rest of the profile is never read into our process's data. */
export async function userId(token: string): Promise<string> {
  const r = z.object({ id: z.union([z.string(), z.number()]) }).parse(await call('/getUserDetails', { token }));
  return String(r.id);
}

export const RideSchema = z.object({
  id: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  durationInMinute: z.number().nullish(),
  startStation: z.string().nullish(),
  endStation: z.string().nullish(),
  endStationId: z.union([z.string(), z.number()]).nullish(),
  status: z.string().nullish(),
  vehicleType: z.number().nullish(),
  usedSubscription: z.string().nullish(),
  /** Minutes the subscription covered. */
  usedDurationIncluded: z.number().nullish(),
  /** CHF charged for the ride on top of the subscription (the "overdraft"). */
  creditUsed: z.number().nullish(),
});
export type VelospotRide = z.infer<typeof RideSchema>;

export async function* rideHistory(token: string, pageSize = 100): AsyncGenerator<VelospotRide[]> {
  for (let offset = 0; ; offset += pageSize) {
    const page = z
      .array(z.unknown())
      .parse(await call(`/getUserRideHistory?paginationOffset=${offset}&paginationLimit=${pageSize}`, { token }));
    const rides = page.flatMap((r) => {
      const p = RideSchema.safeParse(r);
      return p.success ? [p.data] : [];
    });
    yield rides;
    if (page.length < pageSize) return;
    await new Promise((r) => setTimeout(r, 300));
  }
}

export async function logout(token: string): Promise<void> {
  await call('/logoutProcess', { method: 'POST', token }).catch(() => {});
}

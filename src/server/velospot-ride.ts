/**
 * The shape of one velospot ride, as `getUserRideHistory` returns it (docs/velospot-api.md).
 * Our server never calls velospot itself: rides reach us inside a TLSNotary proof that the
 * rider's browser made (services/tlsn-verifier), or from a saved dump in dev.
 */
import { z } from 'zod';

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

/** The rides that parse; the rest are skipped, as before. */
export function parseRides(raw: unknown[]): VelospotRide[] {
  return raw.flatMap((r) => {
    const p = RideSchema.safeParse(r);
    return p.success ? [p.data] : [];
  });
}

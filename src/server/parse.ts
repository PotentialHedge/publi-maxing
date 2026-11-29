import { haversineM } from '@/lib/geo';
import { parseZurich } from '@/lib/time';
import type { VelospotRide } from './velospot-ride';

export type StationLite = { id: string; name: string; lat: number; lon: number };
export type StationIndex = { byId: Map<string, StationLite>; byName: Map<string, StationLite> };

export function indexStations(list: StationLite[]): StationIndex {
  return { byId: new Map(list.map((s) => [s.id, s])), byName: new Map(list.map((s) => [s.name, s])) };
}

/** Faster than this in a straight line between stations is not a ride we believe. */
export const MAX_PLAUSIBLE_KMH = 40;
export const MIN_RIDE_S = 60;

export type ParsedRide = {
  pbRideId: string;
  startStationId: string | null;
  endStationId: string | null;
  startStationName: string;
  endStationName: string;
  startedAt: Date;
  endedAt: Date;
  durationS: number;
  vehicleType: number | null;
  distanceM: number | null;
  implausible: boolean;
  /** creditUsed in Rappen: what PubliBike charged on top of the subscription. */
  feeRappen: number;
  raw: Record<string, unknown>;
};

export function parseRide(r: VelospotRide, st: StationIndex): ParsedRide | null {
  if (r.status && r.status !== 'completed') return null;
  const startedAt = parseZurich(r.startDate);
  const endedAt = parseZurich(r.endDate);
  const durationS = Math.round((endedAt.getTime() - startedAt.getTime()) / 1000);
  if (!(durationS > 0)) return null;
  const startName = (r.startStation ?? '').trim();
  const endName = (r.endStation ?? '').trim();
  const start = st.byName.get(startName) ?? null;
  const end =
    (r.endStationId != null ? st.byId.get(String(r.endStationId)) : undefined) ?? st.byName.get(endName) ?? null;
  const distanceM = start && end ? Math.round(haversineM(start.lat, start.lon, end.lat, end.lon)) : null;
  const kmh = distanceM != null ? distanceM / 1000 / (durationS / 3600) : 0;
  const implausible = !start || !end || start.id === end.id || durationS < MIN_RIDE_S || kmh > MAX_PLAUSIBLE_KMH;
  return {
    pbRideId: r.id,
    startStationId: start?.id ?? null,
    endStationId: end?.id ?? (r.endStationId != null ? String(r.endStationId) : null),
    startStationName: startName,
    endStationName: endName,
    startedAt,
    endedAt,
    durationS,
    vehicleType: r.vehicleType ?? null,
    distanceM,
    implausible,
    feeRappen: Math.max(0, Math.round((r.creditUsed ?? 0) * 100)),
    // Keep what we parse from; drop vehicle and invoice identifiers.
    raw: {
      startDate: r.startDate,
      endDate: r.endDate,
      durationInMinute: r.durationInMinute,
      startStation: r.startStation,
      endStation: r.endStation,
      endStationId: r.endStationId,
      vehicleType: r.vehicleType,
      usedDurationIncluded: r.usedDurationIncluded,
      creditUsed: r.creditUsed,
    },
  };
}

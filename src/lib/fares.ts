/**
 * What the same trips would roughly have cost on local trams and buses instead, at the
 * fares of the city each ride starts in.
 *
 * An estimate, and labelled as one wherever it is shown. Prices are single tickets, 2nd
 * class, full fare, for a trip inside the town. Update them here when a network changes
 * its fares (usually in December).
 */

export type Ticket = { rappen: number; validS: number; label: string };
export type FareTable = {
  /** The fare network, as riders know it ("ZVV", "Libero"). */
  network: string;
  /** A short-hop ticket, used for trips up to `maxM` (straight line) that fit its validity. */
  short: (Ticket & { maxM: number }) | null;
  /** The ordinary single ticket for a trip in town. */
  hour: Ticket;
  /** The day ticket for the same zones, a cap on a busy day. */
  day: { rappen: number; label: string } | null;
  /** Where the prices come from. */
  source: string;
};

/** Straight-line station-to-station distance up to which a trip counts as a short hop. */
export const SHORT_TRIP_M = 1500;
/** Shorter rides are false starts (a bike that wouldn't unlock, a swap), not trips. */
export const MIN_TRIP_S = 60;

/**
 * Fares per city (GBFS region id, src/lib/cities.ts), valid until 12 Dec 2026. A city without
 * one is not priced: Andermatt (no local network, free town bus in winter) and Hochrhein
 * (German network, prices in EUR). Where a short-hop ticket is defined by stops rather than
 * distance, SHORT_TRIP_M stands in for it.
 */
const LIBERO_BERN: FareTable = {
  network: 'Libero',
  short: { rappen: 300, validS: 30 * 60, label: 'Kurzstrecke', maxM: SHORT_TRIP_M },
  hour: { rappen: 520, validS: 60 * 60, label: '1–2 zones' },
  day: { rappen: 1040, label: 'Tageskarte 1–2 zones' },
  source: 'https://www.mylibero.ch/sites/default/files/2025-12/Libero-Prospekt-2026.pdf',
};
const A_WELLE: FareTable = {
  network: 'A-Welle',
  short: { rappen: 290, validS: 30 * 60, label: 'Kurzstrecke', maxM: SHORT_TRIP_M },
  hour: { rappen: 380, validS: 30 * 60, label: '1 zone, 30 min' },
  day: { rappen: 1060, label: 'Tageskarte 1–2 zones' },
  source: 'https://www.a-welle.ch/billette-und-abos/zonenbillette/einzelbillette',
};

export const FARES: Record<string, FareTable> = {
  // Zürich: zone 110, which counts as two zones. ZVV's Kurzstrecke is a list of stops.
  '36': {
    network: 'ZVV',
    short: { rappen: 280, validS: 30 * 60, label: 'Kurzstrecke', maxM: SHORT_TRIP_M },
    hour: { rappen: 470, validS: 60 * 60, label: '1 h, zone 110' },
    day: { rappen: 940, label: '24 h, zone 110' },
    source:
      'https://www.zh.ch/bin/zhweb/publish/regierungsratsbeschluss-unterlagen./2025/987/RRB-2025-0987_ZVV-Verbundtarif_2026.pdf',
  },
  '41': LIBERO_BERN,
  '40': LIBERO_BERN,
  // Biel: local zone 300, where the Kurzstrecke is not sold.
  '6': {
    network: 'Libero',
    short: null,
    hour: { rappen: 400, validS: 45 * 60, label: 'Lokalzone 300' },
    day: { rappen: 800, label: 'Tageskarte Lokalzone' },
    source: 'https://www.mylibero.ch/sites/default/files/2025-12/Libero-Prospekt-2026.pdf',
  },
  // Basel: zone 10. The Kurzstrecke is up to four stops.
  '19': {
    network: 'TNW',
    short: { rappen: 260, validS: 30 * 60, label: 'Kurzstrecke', maxM: SHORT_TRIP_M },
    hour: { rappen: 420, validS: 60 * 60, label: '1 zone' },
    day: { rappen: 1070, label: 'Tageskarte «Basel»' },
    source: 'https://www.tnw.ch/tickets-preise/billette/einzelbillette',
  },
  // Ticino: the urban zones (Lugano 10, Bellinzona 20, Locarno 30, Mendrisio 40).
  '35': {
    network: 'Arcobaleno',
    short: null,
    hour: { rappen: 260, validS: 60 * 60, label: '1 urban zone' },
    day: { rappen: 520, label: 'Carta giornaliera 1 zone' },
    source: 'https://arcobaleno.ch/en/tariffe27',
  },
  // Valais central: Sion's local tariff (most of the stations); Sierre's is a little dearer.
  '27': {
    network: 'Isireso (Sion)',
    short: null,
    hour: { rappen: 280, validS: 60 * 60, label: '1 zone' },
    day: { rappen: 700, label: 'Carte journalière 1 zone' },
    source: 'https://www.allianceswisspass.ch/fr/asp/Telechargements?download=20929',
  },
  // Martigny: local tariff, no day ticket.
  '10': {
    network: 'Martigny local tariff',
    short: null,
    hour: { rappen: 320, validS: 60 * 60, label: 'Billet simple' },
    day: null,
    source: 'https://www.allianceswisspass.ch/fr/asp/Telechargements?download=20929',
  },
  // Fribourg: zone 10.
  '32': {
    network: 'Frimobil',
    short: null,
    hour: { rappen: 300, validS: 60 * 60, label: '1 zone' },
    day: { rappen: 900, label: 'Carte journalière 1 zone' },
    source: 'https://frimobil.ch/fileadmin/user_upload/public/Abonnement/GRILLE_TARIFAIRE_FRIMOBIL_2024.pdf',
  },
  '29': A_WELLE,
  '8': A_WELLE,
  // Riviera: Vevey to Montreux crosses zones, so two.
  '7': {
    network: 'Mobilis',
    short: null,
    hour: { rappen: 390, validS: 60 * 60, label: '2 zones' },
    day: { rappen: 980, label: 'Carte journalière 2 zones' },
    source: 'https://www.mobilis-vaud.ch/fr/tarifs/',
  },
  '24': {
    network: 'Mobilis',
    short: null,
    hour: { rappen: 320, validS: 60 * 60, label: '1 zone' },
    day: { rappen: 920, label: 'Carte journalière 1 zone' },
    source: 'https://www.mobilis-vaud.ch/fr/tarifs/',
  },
  // La Chaux-de-Fonds: urban zone 20.
  '9': {
    network: 'Onde Verte',
    short: null,
    hour: { rappen: 240, validS: 45 * 60, label: 'Zone urbaine' },
    day: { rappen: 840, label: 'Carte journalière zone urbaine' },
    source: 'https://www.ondeverte.ch/billets/billets-individuels-et-court-parcours',
  },
};

export type FareRide = {
  startedAt: Date;
  endedAt: Date;
  durationS: number;
  distanceM: number | null;
  /** Started and ended at the same station: a loop, not a trip a tram would replace. */
  roundTrip: boolean;
  /** Europe/Zurich calendar day, YYYY-MM-DD. */
  day: string;
};

export type TicketEstimate = {
  /** Rides that replaced a tram or bus trip. */
  trips: number;
  /** Tickets those trips would have needed (a ticket can cover several rides). */
  tickets: number;
  short: number;
  hour: number;
  /** Days where a day ticket would have been the cheaper buy. */
  dayPasses: number;
  rappen: number;
};

/**
 * Walks the rides in order and buys the cheapest ticket a rider would plausibly
 * have bought for each trip: a short-hop ticket for short hops, otherwise a single
 * ticket, reusing a still-valid ticket for a trip that ends before it runs out, and
 * capping each day at the price of a day ticket.
 */
export function estimateTickets(rides: FareRide[], fares: FareTable = FARES['36']): TicketEstimate {
  const trips = rides
    .filter((r) => !r.roundTrip && r.durationS >= MIN_TRIP_S)
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const byDay = new Map<string, { short: number; hour: number; rappen: number }>();
  let validUntil = 0;
  for (const r of trips) {
    if (r.endedAt.getTime() <= validUntil) continue;
    const d = byDay.get(r.day) ?? { short: 0, hour: 0, rappen: 0 };
    const s = fares.short;
    const short = s != null && r.distanceM != null && r.distanceM <= s.maxM && r.durationS <= s.validS;
    const f = short ? s : fares.hour;
    if (short) d.short++;
    else d.hour++;
    d.rappen += f.rappen;
    validUntil = r.startedAt.getTime() + f.validS * 1000;
    byDay.set(r.day, d);
  }
  const out: TicketEstimate = { trips: trips.length, tickets: 0, short: 0, hour: 0, dayPasses: 0, rappen: 0 };
  for (const d of byDay.values()) {
    if (fares.day && d.rappen > fares.day.rappen) {
      out.dayPasses++;
      out.tickets++;
      out.rappen += fares.day.rappen;
    } else {
      out.short += d.short;
      out.hour += d.hour;
      out.tickets += d.short + d.hour;
      out.rappen += d.rappen;
    }
  }
  return out;
}

export type CityTickets = TicketEstimate & { cityId: string };

/**
 * The estimate per city (each at its own fares), and their sum. Rides that start where we
 * have no fares (no station, or a town without a table) are left out.
 */
export function estimateTicketsByCity(
  rides: (FareRide & { cityId: string | null })[],
): TicketEstimate & { cities: CityTickets[] } {
  const groups = new Map<string, FareRide[]>();
  for (const r of rides) {
    if (!r.cityId || !FARES[r.cityId]) continue;
    const list = groups.get(r.cityId);
    if (list) list.push(r);
    else groups.set(r.cityId, [r]);
  }
  const cities = [...groups].map(([cityId, list]) => ({ cityId, ...estimateTickets(list, FARES[cityId]) }));
  cities.sort((a, b) => b.trips - a.trips);
  const sum = (k: keyof TicketEstimate) => cities.reduce((s, c) => s + c[k], 0);
  return {
    trips: sum('trips'),
    tickets: sum('tickets'),
    short: sum('short'),
    hour: sum('hour'),
    dayPasses: sum('dayPasses'),
    rappen: sum('rappen'),
    cities,
  };
}

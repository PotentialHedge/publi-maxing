import { sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/** One PubliBike account that has logged in here. */
export const riders = pgTable(
  'riders',
  {
    id: text('id').primaryKey(),
    /** velospot `getUserDetails.id`: the only thing we keep from their profile. */
    pbUserId: text('pb_user_id').notNull().unique(),
    /** HMAC of the E.164 phone number (APP_SECRET), to recognise a returning rider. */
    phoneHash: text('phone_hash').notNull(),
    nickname: text('nickname').notNull(),
    /** Shown on leaderboards and at /u/<nickname>. Opt-in on the consent screen. */
    isPublic: boolean('is_public').notNull().default(false),
    /** Also listed on the route boards (/map). Only matters when isPublic. */
    showOnRoutes: boolean('show_on_routes').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastImportAt: timestamp('last_import_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('riders_nickname_lower').on(sql`lower(${t.nickname})`)],
);

export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie value; the raw value never touches the database. */
    idHash: text('id_hash').primaryKey(),
    riderId: text('rider_id')
      .notNull()
      .references(() => riders.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('sessions_rider').on(t.riderId)],
);

/** What the rider agreed to, and when. A new row per change; the latest wins. */
export const consents = pgTable(
  'consents',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    riderId: text('rider_id')
      .notNull()
      .references(() => riders.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    isPublic: boolean('is_public').notNull(),
    resync: boolean('resync').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('consents_rider').on(t.riderId)],
);

/** Only for riders who opted into nightly re-sync. AES-256-GCM under APP_SECRET. */
export const pbTokens = pgTable('pb_tokens', {
  riderId: text('rider_id')
    .primaryKey()
    .references(() => riders.id, { onDelete: 'cascade' }),
  tokenEnc: text('token_enc').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** Set when velospot rejects the token; the rider has to log in again. */
  invalidAt: timestamp('invalid_at', { withTimezone: true }),
});

/** From GBFS station_information. Zürich is region 36. */
export const stations = pgTable(
  'stations',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    lat: doublePrecision('lat').notNull(),
    lon: doublePrecision('lon').notNull(),
    regionId: text('region_id'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('stations_name').on(t.name), index('stations_region').on(t.regionId)],
);

export const rides = pgTable(
  'rides',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    riderId: text('rider_id')
      .notNull()
      .references(() => riders.id, { onDelete: 'cascade' }),
    /** velospot ride id; unique, so imports are idempotent. */
    pbRideId: text('pb_ride_id').notNull().unique(),
    startStationId: text('start_station_id'),
    endStationId: text('end_station_id'),
    startStationName: text('start_station_name').notNull(),
    endStationName: text('end_station_name').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
    durationS: integer('duration_s').notNull(),
    /** 1 bike, 2 e-bike, 5 e-scooter. */
    vehicleType: smallint('vehicle_type'),
    /** Straight-line distance between the stations, metres. Null when a station is unknown. */
    distanceM: integer('distance_m'),
    /** Excluded from route records (same station, too fast, too short). */
    implausible: boolean('implausible').notNull().default(false),
    /** What PubliBike charged on top of the subscription (velospot creditUsed), Rappen. */
    feeRappen: integer('fee_rappen').notNull().default(0),
    /** The ride as velospot returned it, minus vehicle and invoice ids. */
    raw: jsonb('raw').notNull(),
  },
  (t) => [
    index('rides_started').on(t.startedAt),
    index('rides_rider_started').on(t.riderId, t.startedAt),
    index('rides_route').on(t.startStationId, t.endStationId, t.durationS),
  ],
);

export const importRuns = pgTable(
  'import_runs',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    riderId: text('rider_id')
      .notNull()
      .references(() => riders.id, { onDelete: 'cascade' }),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    ridesSeen: integer('rides_seen'),
    ridesNew: integer('rides_new'),
    error: text('error'),
  },
  (t) => [index('import_runs_rider').on(t.riderId)],
);

/**
 * Bike routes on the road network between two stations, from an OSRM bike router.
 * Precomputed for every Zürich pair by scripts/precompute-paths.ts; filled on demand otherwise.
 */
export const roadPaths = pgTable(
  'road_paths',
  {
    fromId: text('from_id').notNull(),
    toId: text('to_id').notNull(),
    /** Encoded polyline, precision 5 (src/lib/polyline.ts), simplified to 3 m. */
    polyline: text('polyline').notNull(),
    distanceM: integer('distance_m').notNull(),
    durationS: integer('duration_s').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('road_paths_pair').on(t.fromId, t.toId)],
);

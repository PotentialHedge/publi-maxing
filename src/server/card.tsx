/**
 * The share card: a 1200×630 PNG of a public rider's headline numbers, used as the Open Graph image of
 * /u/<nickname> and offered for download from the Share dialog. Public aggregates only (no times of day,
 * stations, routes or fees), and the not-affiliated line is on every card.
 */
import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { db, schema } from '@/db';
import { int } from '@/lib/format';
import { leaderboard, publicView, riderStats } from './stats';

export const CARD_SIZE = { width: 1200, height: 630 };

const C = {
  bg: '#0a0308',
  surface: '#1f0e1a',
  line: '#3a2133',
  ink: '#f8ecf4',
  muted: '#b59cad',
  accent: '#ff4fb8',
  accentInk: '#22000f',
  gold: '#ffc54d',
};

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[]> | null = null;
function loadFonts() {
  fonts ??= Promise.all(
    (['Regular', 'Bold'] as const).map(async (w) => ({
      name: 'Hind',
      data: await readFile(join(process.cwd(), 'public/fonts', `Hind-${w}.ttf`)),
      weight: w === 'Bold' ? (700 as const) : (400 as const),
      style: 'normal' as const,
    })),
  );
  return fonts;
}

export async function publicRiderByNickname(nickname: string) {
  const [r] = await db()
    .select()
    .from(schema.riders)
    .where(sql`lower(${schema.riders.nickname}) = lower(${nickname}) and ${schema.riders.isPublic}`);
  return r ?? null;
}

function hoursMinutes(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return { h: int(h), m: String(m).padStart(2, '0') };
}

function Mark() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <svg width="56" height="56" viewBox="0 0 32 32">
        <rect width="32" height="32" rx="7" fill={C.accent} />
        <path
          d="M8 21l8-7 8 7M8 14.5l8-7 8 7"
          fill="none"
          stroke={C.accentInk}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 30, lineHeight: 0.95, fontWeight: 700 }}>
        <span style={{ color: '#ffffff' }}>publi</span>
        <span style={{ color: C.accent }}>maxxing</span>
      </div>
    </div>
  );
}

function Tile({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        padding: '22px 26px',
        borderRadius: 20,
        background: C.surface,
        border: `2px solid ${C.line}`,
      }}
    >
      <span style={{ fontSize: 24, color: C.muted }}>{label}</span>
      <span
        style={{ fontSize: 46, fontWeight: 700, lineHeight: 1.1, whiteSpace: 'nowrap', color: gold ? C.gold : C.ink }}
      >
        {value}
      </span>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '52px 64px 44px',
        background: C.bg,
        color: C.ink,
        fontFamily: 'Hind',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Mark />
        <span style={{ fontSize: 22, color: C.muted }}>Unofficial · not affiliated with PubliBike</span>
      </div>
      {children}
    </div>
  );
}

export async function riderCard(nickname: string): Promise<ImageResponse | null> {
  const rider = await publicRiderByNickname(nickname);
  if (!rider) return null;
  const [s, board] = await Promise.all([riderStats(rider.id).then(publicView), leaderboard('all', 'time')]);
  const rank = board.rows.find((r) => r.riderId === rider.id)?.rank;
  const t = hoursMinutes(s.totals.totalS);
  return new ImageResponse(
    <Frame>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <span style={{ fontSize: 64, fontWeight: 700 }}>{rider.nickname}</span>
          {rank ? (
            <span
              style={{
                fontSize: 30,
                fontWeight: 700,
                padding: '6px 20px 2px',
                borderRadius: 999,
                background: rank === 1 ? C.gold : C.surface,
                color: rank === 1 ? '#000000' : C.ink,
                border: rank === 1 ? 'none' : `2px solid ${C.line}`,
              }}
            >
              #{rank} of {board.totals.riders} riders
            </span>
          ) : null}
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, marginTop: -6 }}>
          <span style={{ fontSize: 150, fontWeight: 700, lineHeight: 1, color: C.accent, letterSpacing: -4 }}>
            {t.h}h {t.m}m
          </span>
          <span style={{ fontSize: 34, color: C.muted }}>on PubliBike</span>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 20 }}>
        <Tile label="Rides" value={int(s.totals.rides)} />
        <Tile label="Distance" value={`${int(Math.round(s.totals.distanceM / 1000))} km`} />
        <Tile label="Best streak" value={`${s.streak?.best ?? 0} days`} />
        <Tile label="Tickets saved" value={`CHF ${int(Math.round(s.tickets.rappen / 100))}`} gold />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, color: C.muted }}>
        <span>publi.potentialhedge.com/u/{rider.nickname}</span>
        <span>≈ {int(s.tickets.tickets)} tram tickets not bought · estimate</span>
      </div>
    </Frame>,
    { ...CARD_SIZE, fonts: await loadFonts() },
  );
}

/** For the home page and anything without a rider. */
export async function siteCard(): Promise<ImageResponse> {
  const b = await leaderboard('all', 'time');
  const t = hoursMinutes(b.totals.totalS);
  return new ImageResponse(
    <Frame>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 96, fontWeight: 700, lineHeight: 1.05 }}>
          Who&rsquo;s <span style={{ color: C.accent, marginLeft: 22 }}>maxxing</span>
        </span>
        <span style={{ fontSize: 96, fontWeight: 700, lineHeight: 1.05 }}>PubliBike?</span>
      </div>
      <div style={{ display: 'flex', gap: 20 }}>
        <Tile label="Riders" value={int(b.totals.riders)} />
        <Tile label="Rides" value={int(b.totals.rides)} />
        <Tile label="Time in the saddle" value={`${t.h}h`} gold />
      </div>
      <div style={{ display: 'flex', fontSize: 24, color: C.muted }}>
        <span>PubliBike leaderboards, route records and personal stats · publi.potentialhedge.com</span>
      </div>
    </Frame>,
    { ...CARD_SIZE, fonts: await loadFonts() },
  );
}

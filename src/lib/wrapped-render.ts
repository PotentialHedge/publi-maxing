/**
 * Draws the "year on Publi" story on a 1080×1920 canvas, frame by frame, from a time in
 * seconds. The player on /wrapped and the exported video both call `drawFrame`, so what the
 * rider previews is exactly what they share. Flat like the rest of the site: solid fills only.
 */
import { chfAmount, clock } from './format';
import type { WrappedData } from './wrapped';
import { TRAIN_ZH_GE_S, ZH_BE_M, type WrappedStrings } from './wrapped-strings';

export const W = 1080;
export const H = 1920;
export const FPS = 30;
const PAD = 96;
const MAXW = W - 2 * PAD;
const SWIPE_S = 0.4;
/** Stat slides sit this far below the top: Instagram covers the top and bottom of a story. */
const SHIFT = 130;

const C = {
  black: '#0a0308',
  aub: '#2b0f23',
  mag: '#ff4fb8',
  magInk: '#22000f',
  gold: '#ffc54d',
  lime: '#b8f04a',
  pink: '#f7dcec',
  red: '#e0334f',
  white: '#ffffff',
  cream: '#f8ecf4',
  mauve: '#b59cad',
};

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Slide = { id: string; dur: number; draw: (c: Ctx, t: number) => void };

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
/** 0 → 1 over `dur` seconds from `at`. */
const inn = (t: number, at: number, dur = 0.5) => ease((t - at) / dur);
const num = (x: number) => new Intl.NumberFormat('de-CH').format(Math.round(x));

type TextOpts = {
  size: number;
  color: string;
  weight?: number;
  alpha?: number;
  maxW?: number;
  align?: CanvasTextAlign;
};

function makePainter(c: Ctx, family: string, shift: number) {
  const font = (size: number, weight = 700) => `${weight} ${size}px ${family}`;
  /** One line, shrunk until it fits `maxW`. Returns the size used. */
  function text(s: string, x: number, y: number, o: TextOpts) {
    let size = o.size;
    c.font = font(size, o.weight);
    const maxW = o.maxW ?? MAXW;
    while (size > 12 && c.measureText(s).width > maxW) {
      size = Math.floor(size * 0.94);
      c.font = font(size, o.weight);
    }
    c.globalAlpha = o.alpha ?? 1;
    c.fillStyle = o.color;
    c.textAlign = o.align ?? 'left';
    c.textBaseline = 'alphabetic';
    c.fillText(s, x, y);
    c.globalAlpha = 1;
    return size;
  }
  /** Word-wrapped; returns the baseline of the last line. */
  function wrap(s: string, x: number, y: number, o: TextOpts & { lineH?: number }) {
    c.font = font(o.size, o.weight);
    const maxW = o.maxW ?? MAXW;
    const lines: string[] = [];
    let line = '';
    for (const word of s.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > maxW) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    const lh = o.size * (o.lineH ?? 1.18);
    lines.forEach((l, i) => text(l, x, y + i * lh, o));
    return y + (lines.length - 1) * lh;
  }
  /** Fades and rises into place, starting at `at`. */
  function rise(fn: (dy: number, alpha: number) => void, t: number, at: number) {
    const k = inn(t, at, 0.55);
    if (k > 0) fn((1 - k) * 70, k);
  }
  return { text, wrap, rise, shift };
}

/** The logo's rank chevrons. */
function chevrons(c: Ctx, x: number, y: number, size: number, color: string, lw: number) {
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const dy of [0, -0.4]) {
    c.beginPath();
    c.moveTo(x - size / 2, y + size * (dy + 0.2));
    c.lineTo(x, y + size * (dy - 0.2));
    c.lineTo(x + size / 2, y + size * (dy + 0.2));
    c.stroke();
  }
}

function mark(c: Ctx, p: ReturnType<typeof makePainter>, color: string, tile: string, tileInk: string) {
  // Pinned to the bottom, whatever the slide's shift.
  const y = H - 150 - p.shift;
  c.fillStyle = tile;
  c.beginPath();
  c.roundRect(PAD, y, 64, 64, 14);
  c.fill();
  chevrons(c, PAD + 32, y + 40, 32, tileInk, 6);
  p.text('publimaxxing', PAD + 88, y + 46, { size: 40, color });
}

/** A column of chevrons drifting up the right edge: the rank-up motif on every slide. */
function drift(c: Ctx, t: number, color: string) {
  c.globalAlpha = 0.22;
  for (let i = 0; i < 7; i++) {
    const y = ((((i * 300 - t * 140) % 2100) + 2100) % 2100) - 90;
    chevrons(c, W - 130, y, 120, color, 18);
  }
  c.globalAlpha = 1;
}

export type BuildOpts = { family: string; hideStations: boolean; url: string };

export function buildSlides(d: WrappedData, s: WrappedStrings, o: BuildOpts): Slide[] {
  const slides: Slide[] = [];
  const add = (
    id: string,
    dur: number,
    bg: string,
    draw: (c: Ctx, t: number, p: ReturnType<typeof makePainter>) => void,
    shift = SHIFT,
  ) =>
    slides.push({
      id,
      dur,
      draw: (c, t) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, W, H);
        c.save();
        c.translate(0, shift);
        draw(c, t, makePainter(c, o.family, shift));
        c.restore();
      },
    });
  const count = (t: number, target: number, at = 0.5) => target * ease((t - at) / 1.4);
  const EY = 420;
  const BIG = 860;

  add(
    'intro',
    3.2,
    C.mag,
    (c, t, p) => {
      const k = inn(t, 0, 0.8);
      chevrons(c, W / 2, 520 - (1 - k) * 200, 300 * k, C.magInk, 44);
      p.rise(
        (dy, a) => p.text(s.intro.your, W / 2, 920 + dy, { size: 150, color: C.magInk, alpha: a, align: 'center' }),
        t,
        0.4,
      );
      p.rise(
        (dy, a) => p.text(String(d.year), W / 2, 1290 + dy, { size: 420, color: C.white, alpha: a, align: 'center' }),
        t,
        0.7,
      );
      p.rise(
        (dy, a) => p.text(s.intro.on, W / 2, 1440 + dy, { size: 120, color: C.magInk, alpha: a, align: 'center' }),
        t,
        1,
      );
      p.rise(
        (dy, a) => p.text(`@${d.nickname}`, W / 2, 1640 + dy, { size: 60, color: C.white, alpha: a, align: 'center' }),
        t,
        1.4,
      );
      p.text(s.intro.eyebrow.toUpperCase(), W / 2, H - 110, { size: 36, color: C.magInk, align: 'center' });
    },
    0,
  );

  add('time', 3.4, C.black, (c, t, p) => {
    drift(c, t, C.mag);
    p.text(s.time.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.mauve });
    p.text(s.duration(count(t, d.totalS, 0.2)), PAD, BIG, { size: 220, color: C.mag });
    const trains = d.totalS / TRAIN_ZH_GE_S;
    p.rise(
      (dy, a) =>
        p.wrap(trains >= 1 ? s.time.trains(trains) : s.time.none, PAD, 1100 + dy, {
          size: 66,
          color: C.cream,
          alpha: a,
        }),
      t,
      1.6,
    );
    mark(c, p, C.cream, C.mag, C.magInk);
  });

  add('distance', 3.4, C.lime, (c, t, p) => {
    const km = d.distanceM / 1000;
    const v = count(t, km, 0.2);
    p.text(s.distance.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.black });
    p.text(`${km < 10 ? v.toFixed(1) : num(v)} km`, PAD, BIG, { size: 260, color: C.black });
    // A road being drawn across the slide.
    c.strokeStyle = C.black;
    c.lineWidth = 16;
    c.lineCap = 'round';
    c.setLineDash([2, 40]);
    c.beginPath();
    const e = ease((t - 0.2) / 1.8);
    c.moveTo(PAD, 1500);
    c.bezierCurveTo(400, 1250, 700, 1750, PAD + MAXW * e, 1450 + 50 * Math.sin(e * 3));
    c.stroke();
    c.setLineDash([]);
    p.rise(
      (dy, a) => p.wrap(s.distance.sub, PAD, 1020 + dy, { size: 56, color: C.black, alpha: a, weight: 400 }),
      t,
      1.2,
    );
    p.rise(
      (dy, a) => p.wrap(s.distance.bern(d.distanceM / ZH_BE_M), PAD, 1190 + dy, { size: 66, color: C.black, alpha: a }),
      t,
      1.7,
    );
    mark(c, p, C.black, C.black, C.lime);
  });

  add('rides', 3.4, C.aub, (c, t, p) => {
    drift(c, t, C.gold);
    p.text(s.rides.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.mauve });
    p.text(num(count(t, d.rides, 0.2)), PAD, BIG, { size: 300, color: C.gold });
    p.text(s.rides.unit(d.rides), PAD, BIG + 120, { size: 90, color: C.gold });
    p.rise(
      (dy, a) => p.text(s.rides.days(d.activeDays), PAD, 1230 + dy, { size: 70, color: C.cream, alpha: a }),
      t,
      1.3,
    );
    p.rise(
      (dy, a) =>
        p.wrap(s.rides.perDay(d.rides / d.daysInYear), PAD, 1340 + dy, {
          size: 60,
          color: C.cream,
          alpha: a,
          weight: 400,
        }),
      t,
      1.7,
    );
    mark(c, p, C.cream, C.gold, C.black);
  });

  add('streak', 3.4, C.gold, (c, t, p) => {
    p.text(s.streak.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.black });
    p.text(num(d.bestStreak), PAD, BIG, { size: 320, color: C.black });
    p.text(s.streak.unit(d.bestStreak), PAD, BIG + 120, { size: 86, color: C.black });
    // One square per day of the streak (up to three weeks), a week per row, ticking in.
    const shown = Math.min(d.bestStreak, 21);
    const cell = 96;
    const lit = Math.floor(shown * ease((t - 0.4) / 1.6));
    for (let i = 0; i < shown; i++) {
      const x = PAD + (i % 7) * (cell + 30);
      const y = 1120 + Math.floor(i / 7) * (cell + 30);
      c.fillStyle = i < lit ? C.black : 'rgba(10,3,8,0.15)';
      c.beginPath();
      c.roundRect(x, y, cell, cell, 18);
      c.fill();
    }
    const rows = Math.ceil(shown / 7);
    p.rise(
      (dy, a) =>
        p.text(s.streak.sub(d.bestStreak), PAD, 1120 + rows * 126 + 90 + dy, { size: 64, color: C.black, alpha: a }),
      t,
      2,
    );
    mark(c, p, C.black, C.black, C.gold);
  });

  add('rank', 3.6, C.black, (c, t, p) => {
    drift(c, t, C.gold);
    p.text(s.rank.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.mauve });
    if (!d.rank) {
      p.text(s.rank.none, PAD, BIG, { size: 120, color: C.gold });
    } else {
      // Climbs from last place to where you are.
      const r = Math.round(d.rank.of - (d.rank.of - d.rank.rank) * ease((t - 0.2) / 1.4));
      p.text(`#${num(r)}`, PAD, BIG, { size: 340, color: C.gold });
      p.rise((dy, a) => p.wrap(s.rank.of(d.rank!.of), PAD, 1040 + dy, { size: 66, color: C.cream, alpha: a }), t, 1.4);
      const pct = Math.max(1, Math.ceil((d.rank.rank / d.rank.of) * 100));
      if (d.rank.of >= 10 && pct <= 50)
        p.rise((dy, a) => p.text(s.rank.top(pct), PAD, 1330 + dy, { size: 130, color: C.mag, alpha: a }), t, 1.9);
      if (!d.rank.isPublic)
        p.rise(
          (dy, a) => p.wrap(s.rank.hidden, PAD, 1500 + dy, { size: 50, color: C.mauve, alpha: a, weight: 400 }),
          t,
          2.1,
        );
    }
    mark(c, p, C.cream, C.gold, C.black);
  });

  add('route', 3.8, C.mag, (c, t, p) => {
    const r = d.fastestRoute;
    p.text((r?.rank === 1 ? s.route.eyebrowFirst : s.route.eyebrowBest).toUpperCase(), PAD, EY, {
      size: 54,
      color: C.magInk,
    });
    if (!r) {
      p.wrap(s.route.none, PAD, BIG, { size: 110, color: C.magInk });
    } else {
      p.text(clock(Math.round(count(t, r.bestS, 0.2))), PAD, 760, { size: 280, color: C.white });
      // Two stations and the line between them.
      const e = ease((t - 0.3) / 1.2);
      c.strokeStyle = C.magInk;
      c.lineWidth = 14;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(PAD + 30, 900);
      c.lineTo(PAD + 30, 900 + 260 * e);
      c.stroke();
      for (const [y, k] of [
        [900, 1],
        [1160, e],
      ] as const) {
        c.fillStyle = C.magInk;
        c.beginPath();
        c.arc(PAD + 30, y, 30 * k, 0, Math.PI * 2);
        c.fill();
      }
      const names = o.hideStations ? [s.route.hidden, ''] : [r.from, r.to];
      p.rise(
        (dy, a) => p.text(names[0], PAD + 100, 922 + dy, { size: 70, color: C.magInk, alpha: a, maxW: MAXW - 100 }),
        t,
        0.5,
      );
      if (names[1])
        p.rise(
          (dy, a) => p.text(names[1], PAD + 100, 1182 + dy, { size: 70, color: C.magInk, alpha: a, maxW: MAXW - 100 }),
          t,
          1.1,
        );
      const line =
        r.rank === 1 ? (r.riders <= 1 ? s.route.alone : s.route.fastestOf(r.riders)) : s.route.rankOf(r.rank, r.riders);
      p.rise(
        (dy, a) => p.wrap(line, PAD, 1400 + dy, { size: r.rank === 1 ? 66 : 120, color: C.white, alpha: a }),
        t,
        1.7,
      );
    }
    mark(c, p, C.magInk, C.magInk, C.mag);
  });

  if (d.longest) {
    const l = d.longest;
    add('longest', 3.4, C.aub, (c, t, p) => {
      drift(c, t, C.lime);
      p.text(s.longest.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.mauve });
      p.text(s.duration(count(t, l.durationS, 0.2)), PAD, BIG, { size: 230, color: C.lime });
      if (!o.hideStations)
        p.rise(
          (dy, a) => p.wrap(`${l.from} → ${l.to}`, PAD, 1060 + dy, { size: 66, color: C.cream, alpha: a }),
          t,
          1.2,
        );
      p.rise(
        (dy, a) =>
          p.text(s.longest.inMonth(s.months[l.month - 1]), PAD, (o.hideStations ? 1060 : 1320) + dy, {
            size: 66,
            color: C.mauve,
            alpha: a,
          }),
        t,
        1.6,
      );
      mark(c, p, C.cream, C.lime, C.black);
    });
  }

  const saved = Math.max(0, d.ticketRappen - d.feeRappen);
  add('money', 3.4, C.pink, (c, t, p) => {
    p.text(s.money.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: C.aub });
    p.text('CHF', PAD, 640, { size: 100, color: C.aub });
    p.text(chfAmount(count(t, saved, 0.2)), PAD, BIG, { size: 250, color: C.aub });
    p.rise((dy, a) => p.wrap(s.money.sub, PAD, 1040 + dy, { size: 56, color: C.aub, alpha: a, weight: 400 }), t, 1.3);
    p.rise(
      (dy, a) =>
        p.text(s.money.tickets(chfAmount(d.ticketRappen)), PAD, 1330 + dy, { size: 66, color: C.aub, alpha: a }),
      t,
      1.8,
    );
    mark(c, p, C.aub, C.aub, C.pink);
  });

  add('fees', 3.4, d.feeRappen ? C.red : C.lime, (c, t, p) => {
    const ink = d.feeRappen ? C.white : C.black;
    p.text(s.fees.eyebrow.toUpperCase(), PAD, EY, { size: 54, color: ink });
    p.text('CHF', PAD, 640, { size: 100, color: ink });
    p.text(chfAmount(count(t, d.feeRappen, 0.2)), PAD, BIG, { size: 250, color: ink });
    const lines = d.feeRappen ? [s.fees.on(d.feeRides)] : [s.fees.zero, s.fees.zeroSub];
    lines.forEach((l, i) =>
      p.rise((dy, a) => p.wrap(l, PAD, 1060 + i * 110 + dy, { size: 70, color: ink, alpha: a }), t, 1.3 + i * 0.4),
    );
    mark(c, p, ink, ink, d.feeRappen ? C.red : C.lime);
  });

  add(
    'outro',
    5.5,
    C.black,
    (c, t, p) => {
      p.text(s.outro.title, PAD, 330, { size: 92, color: C.white });
      p.text(`@${d.nickname} · ${d.year}`, PAD, 420, { size: 50, color: C.mauve, weight: 400 });
      const rows: [string, string, string][] = [
        [s.outro.time, s.duration(d.totalS), C.mag],
        [s.outro.rides, num(d.rides), C.gold],
        [s.outro.distance, `${num(d.distanceM / 1000)} km`, C.lime],
        [s.outro.saved, `CHF ${chfAmount(saved)}`, C.pink],
        ...(d.rank ? [[s.outro.rank, `#${num(d.rank.rank)}`, C.gold] as [string, string, string]] : []),
      ];
      rows.forEach(([label, value, color], i) =>
        p.rise(
          (dy, a) => {
            const y = 600 + i * 150 + dy;
            p.text(label, PAD, y, { size: 56, color: C.mauve, alpha: a, weight: 400 });
            p.text(value, W - PAD, y, { size: 80, color, alpha: a, align: 'right', maxW: 560 });
          },
          t,
          0.2 + i * 0.18,
        ),
      );
      const k = inn(t, 1.4, 0.6);
      if (k > 0) {
        const y = 1380 + (1 - k) * 80;
        c.globalAlpha = k;
        c.fillStyle = C.mag;
        c.beginPath();
        c.roundRect(PAD, y, MAXW, 300, 44);
        c.fill();
        c.globalAlpha = 1;
        p.text(s.outro.cta, W / 2, y + 125, { size: 80, color: C.magInk, alpha: k, align: 'center', maxW: MAXW - 80 });
        p.text(o.url, W / 2, y + 225, { size: 56, color: C.white, alpha: k, align: 'center', maxW: MAXW - 80 });
      }
      mark(c, p, C.cream, C.mag, C.magInk);
    },
    0,
  );

  return slides;
}

export function totalDuration(slides: Slide[]) {
  return slides.reduce((s, x) => s + x.dur, 0);
}

/** Which slide `time` falls in, and how far into it. */
export function slideAt(slides: Slide[], time: number) {
  let start = 0;
  for (let i = 0; i < slides.length; i++) {
    if (time < start + slides[i].dur || i === slides.length - 1) return { index: i, t: time - start, start };
    start += slides[i].dur;
  }
  return { index: 0, t: 0, start: 0 };
}

/** One frame at `time` seconds; a slide swipes up over the one before it. */
export function drawFrame(c: Ctx, slides: Slide[], time: number) {
  const { index, t } = slideAt(slides, Math.max(0, time));
  if (index > 0 && t < SWIPE_S) {
    slides[index - 1].draw(c, slides[index - 1].dur);
    const h = H * ease(t / SWIPE_S);
    c.save();
    c.beginPath();
    c.rect(0, H - h, W, h);
    c.clip();
    c.translate(0, H - h);
    slides[index].draw(c, t);
    c.restore();
  } else {
    slides[index].draw(c, t);
  }
}

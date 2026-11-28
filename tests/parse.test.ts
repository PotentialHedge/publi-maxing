import { describe, expect, it } from 'vitest';
import { indexStations, parseRide } from '@/server/parse';
import { parseZurich } from '@/lib/time';
import { formatPhoneInput, normalizePhone } from '@/lib/phone';
import { NICKNAME_RE } from '@/lib/nickname';
import { clock, hms } from '@/lib/format';

const st = indexStations([
  { id: '1243', name: 'Bahnhof Stettbach - Zürich', lat: 47.3973, lon: 8.5961 },
  { id: '1278', name: 'Flugplatz Dübendorf - Zürich', lat: 47.4036, lon: 8.6283 },
]);

const ride = {
  id: 'abc',
  startDate: '2026-11-28 13:28:05',
  endDate: '2026-11-28 13:38:58',
  durationInMinute: 11,
  startStation: 'Bahnhof Stettbach - Zürich',
  endStation: 'Flugplatz Dübendorf - Zürich',
  endStationId: '1278',
  status: 'completed',
  vehicleType: 2,
};

describe('parseZurich', () => {
  it('reads winter time as UTC+1', () => {
    expect(parseZurich('2026-11-28 13:28:05').toISOString()).toBe('2026-11-28T12:28:05.000Z');
  });
  it('reads summer time as UTC+2', () => {
    expect(parseZurich('2026-07-01 08:00:00').toISOString()).toBe('2026-07-01T06:00:00.000Z');
  });
  it('rejects junk', () => {
    expect(() => parseZurich('yesterday')).toThrow();
  });
});

describe('parseRide', () => {
  it('matches stations by name and id, computes seconds and distance', () => {
    const p = parseRide(ride, st)!;
    expect(p.startStationId).toBe('1243');
    expect(p.endStationId).toBe('1278');
    expect(p.durationS).toBe(653);
    expect(p.distanceM).toBeGreaterThan(2000);
    expect(p.implausible).toBe(false);
    expect(p.raw).not.toHaveProperty('vehicleId');
  });
  it('flags same-station and impossibly fast rides', () => {
    expect(parseRide({ ...ride, endStation: ride.startStation, endStationId: '1243' }, st)!.implausible).toBe(true);
    expect(parseRide({ ...ride, endDate: '2026-11-28 13:29:05' }, st)!.implausible).toBe(true); // 2.5 km in 60 s
  });
  it('keeps rides at unknown stations but never counts them as records', () => {
    const p = parseRide({ ...ride, startStation: 'Free floating station' }, st)!;
    expect(p.startStationId).toBeNull();
    expect(p.implausible).toBe(true);
  });
  it('skips rides that are not completed or have no duration', () => {
    expect(parseRide({ ...ride, status: 'ongoing' }, st)).toBeNull();
    expect(parseRide({ ...ride, endDate: ride.startDate }, st)).toBeNull();
  });
});

describe('normalizePhone', () => {
  it.each([
    ['078 123 45 67', '+41781234567'],
    ['+41 78 123 45 67', '+41781234567'],
    ['0041781234567', '+41781234567'],
    ['+49 151 2345678', '+491512345678'],
    ['78 123 45 67', '+41781234567'],
    ['41781234567', '+41781234567'],
  ])('%s', (input, out) => expect(normalizePhone(input)).toBe(out));
  it('rejects junk', () => expect(normalizePhone('hello')).toBeNull());
});

describe('formatPhoneInput', () => {
  it.each([
    ['0781234567', '078 123 45 67'],
    ['078', '078'],
    ['0781', '078 1'],
    ['7', '07'],
    ['781234567', '078 123 45 67'],
    ['78 123 45 67', '078 123 45 67'],
    ['079 123 45 67 8', '079 123 45 67'],
    ['+41781234567', '+41 78 123 45 67'],
    ['+410781234567', '+41 78 123 45 67'],
    ['+41', '+41'],
    ['+49 151 2345678', '+49 151 2345678'],
    ['', ''],
  ])('%s → %s', (input, out) => expect(formatPhoneInput(input)).toBe(out));
});

describe('nicknames and formatting', () => {
  it('accepts sane nicknames only', () => {
    expect(NICKNAME_RE.test('turbo-otter-42')).toBe(true);
    expect(NICKNAME_RE.test('a')).toBe(false);
    expect(NICKNAME_RE.test('<script>')).toBe(false);
  });
  it('formats durations', () => {
    expect(hms(3725)).toBe('1h 02m');
    expect(clock(425)).toBe('7:05');
    expect(clock(3723)).toBe('1:02:03');
  });
});

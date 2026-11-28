export function hms(totalS: number): string {
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  const s = totalS % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

/** Stopwatch style for route records: 7:05 or 1:02:03. */
export function clock(totalS: number): string {
  const h = Math.floor(totalS / 3600);
  const m = Math.floor((totalS % 3600) / 60);
  const s = totalS % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function km(m: number): string {
  return m >= 10_000 ? `${Math.round(m / 1000)} km` : `${(m / 1000).toFixed(1)} km`;
}

export function int(n: number): string {
  return new Intl.NumberFormat('de-CH').format(n);
}

/** "Bahnhof Stettbach - Zürich" → "Bahnhof Stettbach". */
export function stationShort(name: string): string {
  return name.replace(/\s+-\s+Zürich$/, '');
}

export const VEHICLE: Record<number, string> = { 1: 'Bike', 2: 'E-bike', 3: 'Bike', 4: 'Cargo', 5: 'E-scooter' };

const chfFmt = new Intl.NumberFormat('de-CH', { style: 'currency', currency: 'CHF', minimumFractionDigits: 2 });
const amountFmt = new Intl.NumberFormat('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 188280 → "1'882.80": the amount without the currency, for a separate "CHF" label. */
export function chfAmount(rappen: number): string {
  return amountFmt.format(rappen / 100);
}

/** 26810 → "CHF 268.10". */
export function chf(rappen: number): string {
  return chfFmt.format(rappen / 100);
}

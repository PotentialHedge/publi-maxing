/**
 * The bike-share regions we show, keyed by their GBFS `region_id` (sharedmobility.ch,
 * velospot). Since PubliBike moved onto velospot, one login covers all of them.
 *
 * Left out on purpose: region 34 (single stations scattered over unrelated towns), 26 and
 * stations without a region (test stations). Rides there still count on the national board.
 */
export type City = {
  /** GBFS region_id. */
  id: string;
  /** In URLs: /?city=bern, /map?city=bern. */
  slug: string;
  name: string;
};

export const CITIES: readonly City[] = [
  { id: '19', slug: 'basel', name: 'Basel' },
  { id: '41', slug: 'bern', name: 'Bern' },
  { id: '6', slug: 'biel', name: 'Biel/Bienne' },
  { id: '29', slug: 'aarau', name: 'Aarau' },
  { id: '24', slug: 'aigle', name: 'Aigle' },
  { id: '33', slug: 'andermatt', name: 'Andermatt' },
  { id: '40', slug: 'erlach', name: 'Erlach' },
  { id: '32', slug: 'fribourg', name: 'Fribourg' },
  { id: '46', slug: 'hochrhein', name: 'Hochrhein' },
  { id: '9', slug: 'la-chaux-de-fonds', name: 'La Chaux-de-Fonds' },
  { id: '10', slug: 'martigny', name: 'Martigny' },
  { id: '7', slug: 'riviera', name: 'Riviera (Vevey, Montreux)' },
  { id: '35', slug: 'ticino', name: 'Ticino' },
  { id: '27', slug: 'valais', name: 'Valais central (Sion, Sierre)' },
  { id: '8', slug: 'villigen', name: 'Villigen, Würenlingen' },
  { id: '36', slug: 'zurich', name: 'Zürich' },
].sort((a, b) => a.name.localeCompare(b.name, 'de'));

export const DEFAULT_CITY = CITIES.find((c) => c.slug === 'zurich')!;
export const CITY_IDS = CITIES.map((c) => c.id);

export function cityBySlug(slug: unknown): City | null {
  return CITIES.find((c) => c.slug === slug) ?? null;
}

export function cityById(id: string | null | undefined): City | null {
  return CITIES.find((c) => c.id === id) ?? null;
}

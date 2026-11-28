/** How many of the most ridden routes the map can draw at once (0 = none). */
export const TOP_CHOICES = [0, 10, 20, 30] as const;
export type Top = (typeof TOP_CHOICES)[number];
export const TOP_MAX = 30;

export function parseTop(v: unknown): Top {
  const n = Number(v);
  return (TOP_CHOICES as readonly number[]).includes(n) ? (n as Top) : 0;
}

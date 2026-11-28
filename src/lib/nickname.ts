export const NICKNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,18}[A-Za-z0-9]$/;
export const NICKNAME_HINT = '3–20 letters, digits, dots, dashes or underscores.';

const ADJ = ['turbo', 'feral', 'sneaky', 'rapid', 'electric', 'midnight', 'uphill', 'rogue', 'velvet', 'chaotic'];
const NOUN = ['pedal', 'spoke', 'saddle', 'crank', 'cadence', 'sprinter', 'commuter', 'gremlin', 'falcon', 'otter'];

export function randomNickname(): string {
  const p = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  return `${p(ADJ)}-${p(NOUN)}-${Math.floor(Math.random() * 90 + 10)}`;
}

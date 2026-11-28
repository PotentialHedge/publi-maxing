/**
 * Swiss-first: "078 123 45 67", "78 123 45 67", "0041 78…", "+41 78…", "41 78…" →
 * "+41781234567". Other countries need a "+" or "00".
 */
export function normalizePhone(input: string): string | null {
  let s = input.replace(/[\s\-()./]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  else if (s.startsWith('0')) s = '+41' + s.slice(1);
  // Swiss numbers typed without the leading 0 ("78 123 45 67") or with 41 but no "+".
  else if (/^[1-9]\d{8}$/.test(s)) s = '+41' + s;
  else if (/^41[1-9]\d{8}$/.test(s)) s = '+' + s;
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

/** "0781234567" → "078 123 45 67" (groups 3 3 2 2), also while it is still incomplete. */
function groupSwiss(national: string): string {
  return [national.slice(0, 3), national.slice(3, 6), national.slice(6, 8), national.slice(8, 10)]
    .filter(Boolean)
    .join(' ');
}

/**
 * Formats a phone number as it is typed. Swiss numbers get their usual grouping, and a
 * Swiss mobile typed without its leading 0 ("78…", "79…") gets one. International numbers
 * ("+49…") are left as typed, apart from "+41", which is grouped like a Swiss number.
 */
export function formatPhoneInput(input: string): string {
  const raw = input.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '');
  if (raw.startsWith('+41') || raw.startsWith('0041')) {
    const rest = raw.slice(raw.startsWith('+') ? 3 : 4).replace(/^0/, '');
    const g = groupSwiss('0' + rest).slice(1); // "78 123 45 67"
    return rest ? `+41 ${g.trimStart()}` : raw.startsWith('+') ? '+41' : '0041';
  }
  if (raw.startsWith('+') || raw.startsWith('00')) return input;
  if (/^7/.test(raw)) return groupSwiss('0' + raw.slice(0, 9));
  if (raw.startsWith('0')) return groupSwiss(raw.slice(0, 10));
  return input;
}

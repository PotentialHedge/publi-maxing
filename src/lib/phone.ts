/** Swiss-first: "078 123 45 67", "0041 78…", "+41 78…" → "+41781234567". Other countries need a "+". */
export function normalizePhone(input: string): string | null {
  let s = input.replace(/[\s\-()./]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  else if (s.startsWith('0')) s = '+41' + s.slice(1);
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

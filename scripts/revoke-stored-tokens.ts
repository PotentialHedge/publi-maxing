/**
 * One-off, before migration 0003 drops `pb_tokens`: logs every stored re-sync token out at
 * PubliBike and deletes it, so nothing we ever kept still works.
 *   npm run tokens:revoke
 * Safe to run again; does nothing once the table is gone.
 */
import 'dotenv/config';
import { pool } from '@/db';
import { unseal } from '@/server/crypto';

/** The one place outside the browser that still calls velospot: logging out tokens we used to keep. */
async function logout(token: string) {
  await fetch('https://velospot.info/customer/public/api/pbvsng/logoutProcess', {
    method: 'POST',
    headers: { Accept: 'application/json', AuthenticationToken: token },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => {});
}

async function main() {
  const p = pool();
  const { rows: t } = await p.query<{ exists: boolean }>(
    `select to_regclass('public.pb_tokens') is not null as exists`,
  );
  if (!t[0]?.exists) return console.log('pb_tokens is gone: nothing to do');
  const { rows } = await p.query<{ rider_id: string; token_enc: string }>('select rider_id, token_enc from pb_tokens');
  for (const r of rows) {
    const token = unseal(r.token_enc, 'pb-token');
    if (token) await logout(token);
    await p.query('delete from pb_tokens where rider_id = $1', [r.rider_id]);
    await new Promise((res) => setTimeout(res, 500));
  }
  console.log(`revoked ${rows.length} stored tokens`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool().end());

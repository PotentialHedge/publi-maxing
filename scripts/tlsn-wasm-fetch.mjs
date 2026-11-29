// Puts the TLSNotary browser package (tlsn-wasm, built by .github/workflows/tlsn-wasm.yml
// with our patch) into public/tlsn/<tag>, checked against the sha256 pinned in
// src/lib/tlsn-wasm.json. Runs before `next dev` and `next build`; does nothing when the
// pinned version is already there. The path has the tag in it, so it is cached for good.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pin = JSON.parse(readFileSync(new URL('../src/lib/tlsn-wasm.json', import.meta.url), 'utf8'));
const TAG = pin.tag;
const SHA256 = pin.sha256;
const SRC = `https://github.com/PotentialHedge/publi-maxing/releases/download/${TAG}/tlsn-wasm.tgz`;
const root = new URL('../public/tlsn/', import.meta.url).pathname;
const dest = join(root, TAG);

if (existsSync(join(dest, '.tag')) && readFileSync(join(dest, '.tag'), 'utf8').trim() === TAG) process.exit(0);

let res;
for (let i = 0; ; i++) {
  res = await fetch(SRC).catch((e) => e);
  if (res instanceof Response && res.ok) break;
  if (i === 2) throw new Error(`tlsn-wasm: download failed (${res?.status ?? res})`);
  await new Promise((r) => setTimeout(r, 2000));
}
const buf = Buffer.from(await res.arrayBuffer());
const got = createHash('sha256').update(buf).digest('hex');
if (got !== SHA256) throw new Error(`tlsn-wasm: checksum mismatch for ${TAG}`);

const tgz = join(tmpdir(), `${TAG}.tgz`);
writeFileSync(tgz, buf);
// Only the pinned version is kept.
rmSync(root, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
execFileSync('tar', ['-xzf', tgz, '-C', dest]);
rmSync(tgz);
for (const f of ['.gitignore', 'README.md', 'package.json', 'tlsn_wasm.d.ts', 'tlsn_wasm_bg.wasm.d.ts'])
  rmSync(join(dest, f), { force: true });
const readable = (p) => {
  const dir = statSync(p).isDirectory();
  chmodSync(p, dir ? 0o755 : 0o644);
  if (dir) for (const f of readdirSync(p)) readable(join(p, f));
};
readable(dest);
writeFileSync(join(dest, '.tag'), `${TAG}\n`);
console.log(`tlsn-wasm: ${TAG} in public/tlsn/${TAG}`);

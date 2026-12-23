// Fuehrt alle Browser-Tests nacheinander aus. `--long` schliesst die 2-Minuten-Laeufe ein.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const long = process.argv.includes('--long');
const runs = [['roles.mjs'], ['pair.mjs'], ['live.mjs'], ['delay.mjs', ...(long ? ['--long'] : [])], ['reconnect.mjs'], ['review.mjs'], ['draw.mjs'], ['record.mjs'], ['peerjs-local.mjs'], ['spike-delay.mjs', ...(long ? ['--long'] : [])]];
let failed = 0;
for (const [file, ...args] of runs) {
  console.log(`\n=== ${file} ${args.join(' ')}`);
  const r = spawnSync(process.execPath, [path.join(dir, file), ...args], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} Testdatei(en) fehlgeschlagen` : '\nAlle Browser-Tests bestanden');
process.exit(failed ? 1 : 0);

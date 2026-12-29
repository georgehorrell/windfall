/* The bus stands for 40 s in the bend from Ferry Road into Manor Road, where a player's bus was touched and trapped, then drives on.
   node tools/cars_bendtest.mjs [seeds=6]   Fails if a vehicle moves against the standing bus or keeps it from leaving within 90 s.
   'brushed' is only listed: the stand-in driver does not steer round or brake for a standing car beside its line, the real drive code does. */
import { execFileSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const T = path.dirname(fileURLToPath(import.meta.url)), n = +(process.argv.find(a => a.startsWith('seeds=')) || 'seeds=6').slice(6); let bad = 0;
for (let k = 0; k < n; k++) { const hold = [6084, 6089, 6094][k % 3], off = [0, .5, -.3][(k / 3 | 0) % 3];
  const r = JSON.parse(execFileSync('node', [T + '/cars_simcheck.mjs', 'minutes=4', 'at=6040', 'hold=' + hold, 'secs=40', 'to=6130', 'off=' + off, 'n=60', 'seed=' + (20 + k)], { encoding: 'utf8' }).trim().split('\n').pop());
  const ok = !r.touches.length && r.busHeldMax < 90 && r.clearedAfter !== null; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', 'stands at', hold, 'offset', off, '| touches', r.touches.join('; ') || 0, '| brushed', r.busCollisions, '| cleared', r.clearedAfter, 's | held', r.busHeldMax, 's by', r.busHeldBy, '| reversed', r.reversed); }
process.exit(bad ? 1 : 0);

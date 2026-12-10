// Compares the vector copies with the Will It Fit app's main branch, so a copy that falls behind
// the app says so. Run: node willitfit/tests/vectors/check-upstream.mjs (needs the network).
// Exit 1 when a file differs: copy the app's file here and update SOURCE.json.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const source = JSON.parse(readFileSync(new URL('./SOURCE.json', import.meta.url), 'utf8'));
let drift = 0;
for (const [name, record] of Object.entries(source.files)) {
  const url = `https://raw.githubusercontent.com/ThomasGorisse/will-it-fit/main/testdata/${name}`;
  const response = await fetch(url);
  if (!response.ok) { console.log(`${name}: the app answered HTTP ${response.status}`); drift++; continue; }
  const sha256 = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  if (sha256 === record.sha256) console.log(`${name}: same as the app (${record.commit})`);
  else { console.log(`${name}: the app changed it since ${record.commit}`); drift++; }
}
process.exit(drift ? 1 : 0);

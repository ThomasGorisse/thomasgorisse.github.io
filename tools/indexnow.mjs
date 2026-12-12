// Sends every sitemap URL to IndexNow (Bing, Yandex, Seznam, Naver share it). No account: the key is
// public by design and proven by the file /<key>.txt at the site root.
// Usage: node tools/indexnow.mjs [--dry]   (run after the site is deployed)
import { readFileSync, readdirSync } from 'node:fs';
const ORIGIN = 'https://thomasgorisse.github.io';
const key = readdirSync('.').find(f => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, -4);
if (!key || readFileSync(`${key}.txt`, 'utf8').trim() !== key) throw new Error('no IndexNow key file at the root');
const urlList = [...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const body = { host: 'thomasgorisse.github.io', key, keyLocation: `${ORIGIN}/${key}.txt`, urlList };
if (process.argv.includes('--dry')) { console.log(`${urlList.length} URLs, key file ${body.keyLocation}`); process.exit(0); }
const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
console.log(`IndexNow: HTTP ${res.status} for ${urlList.length} URLs`);

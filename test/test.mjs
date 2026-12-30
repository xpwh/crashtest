// node test/test.mjs: Die kaputte Seite muss auffallen, die robuste muss sauber durchkommen.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const here = import.meta.dirname;
const run = promisify(execFile);
const temp = mkdtempSync(join(tmpdir(), 'crashtest-test-'));
const serve = (page) => new Promise((done) => {
  const server = createServer((req, res) => {
    if (req.url.split('?')[0] === '/') return res.setHeader('content-type', 'text/html').end(readFileSync(join(here, page)));
    if (page === 'kaputt.html' && req.url === '/zwei') return res.setHeader('content-type', 'text/html').end('<h1>Shop</h1><script>gibtsNicht()</script>');
    if (page === 'kaputt.html' && req.url === '/.env') return res.end('PASSWORT=geheim');
    res.statusCode = req.url.startsWith('/api/') || req.url === '/favicon.ico' ? 200 : 404; res.end('{"name":"Kim"}');
  }).listen(0, '127.0.0.1', () => done(server));
});
async function check(page, ...args) {
  const server = await serve(page);
  try {
    const out = mkdtempSync(join(temp, 'lauf-'));
    const { stdout } = await run('node', [join(here, '../scripts/web.mjs'), `http://127.0.0.1:${server.address().port}/`, '--sekunden', '5', '--out', out, ...args]);
    if (process.argv.includes('--laut')) console.log(page, stdout);
    const result = JSON.parse(readFileSync(join(out, 'lauf-1/ergebnis.json'), 'utf8'));
    await run('node', [join(here, '../scripts/bericht.mjs'), join(out, 'lauf-1')]);
    return result;
  } finally { server.closeAllConnections(); server.close(); }
}
try {
  const [bad, good, frozen] = await Promise.all([check('kaputt.html'), check('heil.html'), check('endlos.html', '--nur', 'klicks')]);
  const titles = bad.funde.map(({ titel }) => titel).join('\n');
  for (const part of [/als Code ausgeführt/, /sendet mehrfach/, /Fehlerseite 404/, /Failed to fetch/, /SyntaxError/, /sprengt das Layout/, /Speicher wächst/, /gibtsNicht/, /Link kann fremden Code/, /leitet auf fremde/, /\.env lesen/, /AWS-Schlüssel/, /steht „undefined“/, /reading 'x'/, /Speicher voll/, /Zugriff verboten/, /mehrfach übereinander/, /winzig/, /wo die Tastatur/, /nur mit der Maus/, /Bild schwarz/]) assert.match(titles, part);
  assert.deepEqual(good.funde.map(({ titel, beleg }) => `${titel}: ${beleg}`), []);
  assert.deepEqual(good.tests.filter(({ ergebnis }) => ergebnis !== 'ok'), []);
  assert.match(frozen.funde[0].titel, /friert ein/);
  await assert.rejects(run('node', [join(here, '../scripts/web.mjs'), 'https://example.com']), /nicht lokal/);
  console.log('alles bestanden');
} finally { rmSync(temp, { recursive: true, force: true }); }

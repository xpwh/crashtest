// node test/test.mjs [kaputt] [heil] [klein]: Die kaputte Seite muss auffallen, die robuste muss sauber durchkommen. Ohne Angabe läuft alles.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const here = import.meta.dirname;
const run = promisify(execFile);
const temp = mkdtempSync(join(tmpdir(), 'crashtest-test-'));
const serve = (page) => new Promise((done) => {
  let visits = 0;
  const server = createServer((req, res) => {
    if (page === 'kaputt.html') res.setHeader('cache-control', 'max-age=86400');
    if (req.url.split('?')[0] === '/') return res.setHeader('content-type', 'text/html').end(readFileSync(join(here, page)));
    if (page === 'kaputt.html' && req.url === '/zwei') return res.setHeader('content-type', 'text/html').end('<h1>Shop</h1><script>gibtsNicht()</script>');
    if (req.url === '/einmal.js') return res.setHeader('content-type', 'text/javascript').end(visits++ ? '' : 'nurEinmal()');
    if (req.url === '/gross.js') return res.setHeader('content-type', 'text/javascript').end(`//${'x'.repeat(400000)}`);
    if (req.url === '/analytics.js' || req.url.startsWith('/level2.js')) return res.setHeader('content-type', 'text/javascript').end('window.zaehler = () => {};');
    if (page === 'kaputt.html' && req.url === '/.env') return res.end('PASSWORT=geheim');
    res.statusCode = req.url.startsWith('/api/') || req.url === '/favicon.ico' ? 200 : 404; res.end('{"name":"Kim"}');
  }).listen(0, '127.0.0.1', () => done(server));
});
async function check(page, ...args) {
  const server = await serve(page);
  try {
    const out = mkdtempSync(join(temp, 'lauf-'));
    const { stdout } = await run('node', [join(here, '../scripts/web.mjs'), `http://127.0.0.1:${server.address().port}/`, '--sekunden', '5', '--regeln', join(here, 'regeln.txt'), '--out', out, ...args], { env: { CRASHTEST_BROWSER: '3', ...process.env } });
    if (process.argv.includes('--laut')) console.log(page, stdout);
    const result = JSON.parse(readFileSync(join(out, 'lauf-1/ergebnis.json'), 'utf8'));
    await run('node', [join(here, '../scripts/bericht.mjs'), join(out, 'lauf-1')]);
    return { ...result, html: readFileSync(join(out, 'lauf-1/bericht.html'), 'utf8') };
  } finally { server.closeAllConnections(); server.close(); }
}
// Ein fremder Server, der zählt, was trotz Schreibsperre bei ihm ankommt.
async function leaks() {
  const count = (list) => (server) => { server.on('request', (req) => { if (req.method === 'POST') list.push(req.url); }).on('upgrade', (req, socket) => {
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    socket.on('error', () => {}).on('data', (data) => { if ((data[0] & 15) < 8) list.push(req.url); }); }); return server; };
  const foreign = []; const own = [];
  const [far, near] = [count(foreign)(await serve('heil.html')), count(own)(await serve('sperre.html'))];
  try {
    const out = mkdtempSync(join(temp, 'lauf-'));
    await run('node', [join(here, '../scripts/web.mjs'), `http://127.0.0.1:${near.address().port}/?fremd=127.0.0.1:${far.address().port}`, '--nur', 'klicks', '--out', out]);
    return { foreign, own, tests: JSON.parse(readFileSync(join(out, 'lauf-1/ergebnis.json'), 'utf8')).tests };
  } finally { for (const server of [far, near]) { server.closeAllConnections(); server.close(); } }
}
const PARTS = {
  async kaputt() {
    const bad = await check('kaputt.html');
    assert.ok(!/<img src=data:,/.test(bad.html), 'Belege der Seite dürfen im Bericht nicht als HTML landen');
    assert.match(bad.html, /Der Code benutzt „imRahmen“, das gibt es aber nicht/);
    const titles = bad.funde.map(({ titel }) => titel).join('\n');
    for (const part of [/als Code ausgeführt/, /sendet mehrfach/, /Fehlerseite 404/, /Failed to fetch/, /SyntaxError/, /sprengt das Layout/, /Speicher wächst/, /gibtsNicht/, /Link kann fremden Code/, /leitet auf fremde/, /\.env lesen/, /AWS-Schlüssel/, /steht „undefined“/, /reading 'x'/, /Speicher voll/, /Zugriff verboten/, /mehrfach übereinander/, /winzig/, /wo die Tastatur/, /nur mit der Maus/, /Bild schwarz/, /imRahmen/, /imSchatten/, /nichtDa/, /Kein Tonausgang/, /reading 'symbol'/, /reading 'length'/, /reading 'axes'/, /Spielfeld weg/, /URI malformed/, /reading 'leben'/, /langsamem Netz/, /zaehler is not defined/, /Vom Nutzer abgelehnt: Kamera/, /Countdown läuft ins Minus/, /noch die alte Seite/, /dynamically imported module/, /Regel gebrochen: Münzen nie unter 0/]) assert.match(titles, part);
    assert.ok(!/Totalausfall|Seite hat Inhalt/.test(titles), 'eingehaltene Regeln dürfen nicht gemeldet werden');
  },
  async heil() {
    const good = await check('heil.html');
    assert.deepEqual(good.funde.map(({ titel, beleg }) => `${titel}: ${beleg}`), []);
    assert.deepEqual(good.tests.filter(({ ergebnis }) => ergebnis !== 'ok'), []);
  },
  async klein() {
    const [frozen, lock, flicker, quick] = await Promise.all([check('endlos.html', '--nur', 'klicks'), leaks(), check('flacker.html', '--nur', 'laden'), check('heil.html', '--schnell')]);
    assert.match(frozen.funde[0].titel, /friert ein/);
    assert.equal(frozen.funde[0].wiederholt, true);
    const twice = (name) => { const { wiederholt, sicher } = flicker.funde.find(({ titel }) => titel.includes(name)); return [wiederholt, sicher]; };
    assert.deepEqual([twice('nurEinmal'), twice('immerKaputt')], [[false, false], [true, true]]);
    assert.deepEqual(quick.funde, []);
    assert.deepEqual(quick.tests.filter(({ id, ergebnis }) => ergebnis === 'ok' && /^(kalender|speicher|last)$/.test(id)), []);
    assert.equal(quick.tests.filter(({ ergebnis }) => ergebnis === 'ok').length, 13);
    assert.deepEqual(lock.foreign, []);
    assert.ok(lock.own.includes('/funk'), 'eigene WebSockets müssen weiter senden');
    assert.match(lock.tests.find(({ id }) => id === 'blockiert').info, /neuer Tab/);
    await assert.rejects(run('node', [join(here, '../scripts/web.mjs'), join(here, 'heil.html'), '--regeln', join(here, 'test.mjs')]), /keine Regel/);
    await assert.rejects(run('node', [join(here, '../scripts/web.mjs'), join(here, 'heil.html'), '--schnell', '--krass']), /schließen sich aus/);
    await assert.rejects(run('node', [join(here, '../scripts/web.mjs'), 'https://example.com']), /nicht lokal/);
  },
};
try {
  const chosen = process.argv.slice(2).filter((name) => PARTS[name]);
  const names = chosen.length ? chosen : Object.keys(PARTS);
  const first = names.filter((name) => name !== 'klein').map((name) => PARTS[name]());
  // kaputt und heil laufen parallel, klein erst danach: zu viele Browser gleichzeitig lassen gesunde Seiten einfrieren.
  await Promise.all(first);
  if (names.includes('klein')) await PARTS.klein();
  console.log(`bestanden: ${names.join(', ')}`);
} finally { rmSync(temp, { recursive: true, force: true }); }

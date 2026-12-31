#!/usr/bin/env node
// Stresstest für Websites und Browserspiele: node web.mjs <URL oder Datei> [Optionen], siehe SKILL.md.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { openBrowser, pickBrowser } from './browser.mjs';
import { Frozen, sleep } from './chrome.mjs';

const { values: opt, positionals: [target] } = parseArgs({ allowPositionals: true, options: {
  'eigene-seite': { type: 'boolean' }, schreiben: { type: 'boolean' }, zeigen: { type: 'boolean' }, start: { type: 'string' }, browser: { type: 'string' },
  krass: { type: 'boolean' }, schnell: { type: 'boolean' }, arbeiter: { type: 'string' }, suche: { type: 'string' }, platz: { type: 'string', default: '0' },
  seed: { type: 'string', default: '1' }, sekunden: { type: 'string' }, regeln: { type: 'string' }, nur: { type: 'string' }, out: { type: 'string', default: 'crashtest-bericht' } } });
const stop = (text) => { console.error(`crashtest: ${text}`); process.exit(2); };
if (!target) stop('Aufruf: web.mjs <URL oder Datei> [--schnell | --krass] [--zeigen] [--nur klicks,formulare] [--seed 1] [--sekunden 15] [--start "<js>"] [--regeln crashtest-regeln.txt] [--browser brave] [--eigene-seite] [--schreiben]');
const url = /^https?:/.test(target) ? new URL(target) : pathToFileURL(resolve(target));
const isFile = url.protocol === 'file:';
if (isFile && !existsSync(resolve(target))) stop(`${target} gibt es nicht`);
const local = isFile || /^(localhost|127\.0\.0\.1|\[::1\]|.+\.localhost)$/.test(url.hostname);
if (!local && !opt['eigene-seite']) stop(`${url.hostname} ist nicht lokal. Nur testen, was dem Nutzer gehört. Nach seiner Bestätigung mit --eigene-seite starten.`);
if (opt.schnell && opt.krass) stop('--schnell und --krass schließen sich aus');
const seconds = Number(opt.sekunden ?? (opt.krass ? 60 : opt.schnell ? 5 : 15));
if (!(seconds > 0 && seconds <= 600)) stop('--sekunden muss zwischen 1 und 600 liegen');

// Spielregeln des Nutzers, eine je Zeile: „Münzen nie unter 0“, „Fehler nie sichtbar“ oder „Name = JavaScript, das stimmen muss“.
const rulesFile = opt.regeln ?? 'crashtest-regeln.txt';
if (opt.regeln && !existsSync(opt.regeln)) stop(`${opt.regeln} gibt es nicht`);
const rules = (existsSync(rulesFile) ? readFileSync(rulesFile, 'utf8') : '').replace(/^\uFEFF/, '').split(/\r?\n/).flatMap((line, i) => {
  const text = line.trim();
  if (!text || text.startsWith('#')) return [];
  const limit = /^(.+?) nie (unter|über) (-?\d+(?:[.,]\d+)?)$/.exec(text);
  if (limit) return { text, label: limit[1], below: limit[2] === 'unter', limit: Number(limit[3].replace(',', '.')) };
  const hidden = /^(.+?) nie sichtbar$/.exec(text);
  if (hidden) return { text, hidden: hidden[1] };
  const [, name, code] = /^(.+?) = (.+)$/.exec(text) ?? [];
  try { if (code) { new Function(`return (${code}\n)`); return { text: name, code }; } } catch { /* Meldung kommt unten */ }
  return stop(`${rulesFile}, Zeile ${i + 1} ist keine Regel: ${text}`);
});

let browser;
try { browser = pickBrowser(opt.browser); } catch (error) { stop(error.message); }

const RISKY = /lösch|delete|remove|bezahl|\bpay|kauf|\bbuy|checkout|bestell|\border|abmeld|log ?out|sign ?out|publish|veröffentlich|kündig|subscri|überweis|transfer|spende|donate/i;
const HOLD = 400; // Schreibende Anfragen hängen kurz, sonst sieht ein korrekt gesperrter Knopf wie ein Doppelversand aus.
// Läuft in jeder Seite, jedem Rahmen und jedem Worker: WebSockets an andere Server verbinden sich, senden aber nichts.
const GUARD = opt.schreiben ? '' : `if (globalThis.WebSocket) { const Real = WebSocket; WebSocket = class WebSocket extends Real { send(data) { if (${local && !isFile} && new URL(this.url).host === ${JSON.stringify(url.host)}) return super.send(data); console.debug('crashtest-gesperrt ' + this.url); } }; }`;
const report = { art: 'web', ziel: url.href, browser: browser.name, datum: new Date().toISOString(), seed: Number(opt.seed), schnell: opt.schnell, tests: [], werte: [], funde: [], blockiert: [] };
let out = opt.arbeiter && opt.out;
for (let i = 1; !out; i++) if (!existsSync(join(opt.out, `lauf-${i}`))) out = join(opt.out, `lauf-${i}`);
mkdirSync(out, { recursive: true });

let phase = '';
let trail = [];
let setting = ''; // unter welchem Umstand der Test läuft, steht immer als erster Schritt da
let events = [];
let writes = [];
let blocked = new Set();
let left = [];
let asked = 0;
let parked = null; // während eines Klickgewitters warten Schreibanfragen hier
let sabotage = null; // Antwort, die der Tester statt des Servers gibt
let adblock = false;
let caught = 0; // so viele Anfragen hat der Werbeblocker oder das Update getroffen
let mute = false; // bei selbst erzeugten Ausfällen zählen nur nicht abgefangene Fehler
let crashed = false;
let mainFrame;
let loaded = () => {};
let chrome;

const sameSite = (link) => (isFile ? link.startsWith(new URL('.', url).href) : URL.canParse(link) && new URL(link).origin === url.origin);
const did = (text) => { trail.push(text); if (trail.length > 8) trail.shift(); };

// Dasselbe, was verbreitete Werbeblocker sperren: bekannte Anbieter und typische Dateinamen.
const ADS = /^https?:\/\/([^/]+\.)?(doubleclick\.net|googlesyndication\.com|googleadservices\.com|google-analytics\.com|googletagmanager\.com|connect\.facebook\.net|hotjar\.com|clarity\.ms|segment\.com|mixpanel\.com|amplitude\.com|plausible\.io|sentry\.io|criteo\.com|taboola\.com|outbrain\.com|adnxs\.com|amazon-adsystem\.com|adinplay\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net)[:/]|\/(ads|adsbygoogle|analytics|gtag|tracking|tracker|matomo|piwik)(\.min)?\.js(\?|$)/i;

function onEvent(method, p, send) {
  const quiet = (name, params) => send(name, params).catch(() => {});
  if (method === 'Page.loadEventFired') loaded();
  if (method === 'Page.javascriptDialogOpening') quiet('Page.handleJavaScriptDialog', { accept: true });
  if (method === 'Inspector.targetCrashed') crashed = true;
  if (method === 'Runtime.exceptionThrown') events.push({ kind: 'fehler', text: p.exceptionDetails.exception?.description ?? `${p.exceptionDetails.text} ${p.exceptionDetails.exception?.value ?? ''}` });
  if (method === 'Runtime.consoleAPICalled' && p.type === 'error') events.push({ kind: 'konsole', text: p.args.map((arg) => arg.value ?? arg.description).join(' ') });
  if (method === 'Runtime.consoleAPICalled' && p.type === 'debug' && /^crashtest-gesperrt /.test(p.args[0]?.value)) blocked.add(`WebSocket ${p.args[0].value.slice(19)}`);
  if (method === 'Crashtest.tabClosed') blocked.add('neuer Tab');
  if (method === 'Network.responseReceived' && p.response.status >= 400 && !/favicon/.test(p.response.url)) events.push({ kind: 'netz', status: p.response.status, page: p.type === 'Document' && p.frameId === mainFrame, text: `${p.response.status} ${p.response.url}` });
  if (method === 'Fetch.requestPaused') {
    const { requestId, request, resourceType, frameId } = p;
    const write = !/^(GET|HEAD|OPTIONS)$/.test(request.method);
    const mine = sameSite(request.url);
    const leaves = resourceType === 'Document' && frameId === mainFrame && !mine && /^(https?|file):/.test(request.url);
    const data = resourceType === 'XHR' || resourceType === 'Fetch';
    if (data) asked++;
    if (leaves) left.push(request.url);
    if (adblock && resourceType !== 'Document' && ADS.test(request.url)) { caught++; quiet('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }); return; }
    const file = mine && resourceType !== 'Document' && /\.\w{2,5}$/.test(new URL(request.url).pathname);
    if (sabotage && (sabotage.halten ? write : sabotage.dateien ? file : data)) {
      if (sabotage.halten) return;
      caught++;
      if (sabotage.zeit) { setTimeout(() => quiet('Fetch.failRequest', { requestId, errorReason: 'TimedOut' }), 1500); return; }
      quiet('Fetch.fulfillRequest', { requestId, responseCode: sabotage.status, responseHeaders: [{ name: 'content-type', value: sabotage.typ }, { name: 'access-control-allow-origin', value: '*' }], body: Buffer.from(sabotage.text).toString('base64') });
      return;
    }
    const block = leaves || (write && !opt.schreiben && !(mine && local));
    if (write) writes.push(`${request.method} ${request.url} ${request.postData ?? ''}`);
    if (block && write) blocked.add(`${request.method} ${request.url.split('?')[0]}`);
    const go = () => (block ? quiet('Fetch.failRequest', { requestId, errorReason: 'Aborted' }) : quiet('Fetch.continueRequest', { requestId }));
    if (write && parked) parked.push(go); else setTimeout(go, write ? HOLD : 0);
  }
}

// Läuft vor jedem Seitenaufruf: misst Bildabstände und zeichnet im sichtbaren Modus jeden Treffer.
// Findet auch, was im Shadow DOM und in Rahmen derselben Seite steckt.
const PROBE = `(() => {
  const ct = window.__ct = { frames: [] }; let last = 0;
  const way = (el) => { const parts = []; for (; el; el = el.parentElement) parts.unshift(el.parentNode?.children ? ':nth-child(' + ([...el.parentNode.children].indexOf(el) + 1) + ')' : ''); return parts.join(' > '); };
  const inner = (el) => { if (el.shadowRoot) return [' >>> ', el.shadowRoot]; try { return el.contentDocument?.body ? [' ||| ', el.contentDocument] : null; } catch { return null; } };
  ct.all = (selector, root = document, before = '') => [...root.querySelectorAll('*')].filter((el) => !el.closest('svg')).flatMap((el) => { const next = inner(el); return [...(el.matches(selector) ? [{ el, path: before + way(el) }] : []), ...(next ? ct.all(selector, next[1], before + way(el) + next[0]) : [])]; });
  ct.spot = (path) => {
    let root = document, el; for (const part of path.split(/ >>> | [|]{3} /)) { el = root?.querySelector(part); if (!el) return null; root = inner(el)?.[1]; }
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = el.getBoundingClientRect(); let x = box.x + box.width / 2, y = box.y + box.height / 2; const top = el.getRootNode().elementFromPoint(x, y);
    if (!top || !(el.contains(top) || top.contains(el))) return null;
    for (let frame = el.ownerDocument.defaultView.frameElement; frame; frame = frame.ownerDocument.defaultView.frameElement) { const at = frame.getBoundingClientRect(); x += at.x + frame.clientLeft; y += at.y + frame.clientTop; }
    return { x, y };
  };
  const tick = (now) => { if (last) ct.frames.push(now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  ${opt.zeigen ? `ct.hit = (x, y) => { const el = document.createElement('div'); el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;border-radius:50%;border:3px solid #fff;background:#c20f1c;left:' + (x - 25) + 'px;top:' + (y - 25) + 'px';
    document.documentElement.append(el); el.animate([{ transform: 'scale(2.6) rotate(-90deg)' }, { transform: 'scale(.8)', offset: .35 }, { transform: 'scale(1)', opacity: 1, offset: .6 }, { transform: 'scale(1.5)', opacity: 0 }], 520).onfinish = () => el.remove(); };` : 'ct.hit = () => {};'}
})()`;

async function boot() {
  if (chrome) await chrome.close();
  crashed = false;
  chrome = await openBrowser(browser, { headed: opt.zeigen, place: Number(opt.platz), onEvent, guard: GUARD });
  await Promise.all(['Page', 'Runtime', 'Network', 'Inspector'].map((domain) => chrome.send(`${domain}.enable`)));
  mainFrame = (await chrome.send('Page.getFrameTree')).frameTree.frame.id;
  await chrome.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await chrome.send('Browser.setDownloadBehavior', { behavior: 'deny' });
  await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
}
async function size(width, height, mobile = false) {
  const { error } = await chrome.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  if (error && width !== 1280) throw new Error(error.message); // Am falsch breiten Fenster wären alle Funde falsch
}
async function visit(link = url.href, rest = 300) {
  const load = new Promise((done) => { loaded = done; });
  const { loaderId, errorText } = await chrome.send('Page.navigate', { url: link }, 20000);
  if (loaderId && !errorText) await Promise.race([load, sleep(15000)]); // ein Sprung zur Raute lädt nichts
  await sleep(rest);
  if (opt.zeigen) await chrome.evaluate(`(() => { const el = document.createElement('div'); el.setAttribute('aria-hidden', 'true'); el.textContent = ${JSON.stringify(`CRASHTEST  ${TESTS[phase]?.[0] ?? ''}`)}; el.style.cssText = 'position:fixed;z-index:2147483647;left:0;bottom:0;pointer-events:none;padding:10px 18px;font:700 20px Bahnschrift,sans-serif;background:#a90d17;color:#fff'; document.documentElement.append(el); })()`);
}
const start = async () => { if (opt.start) { await chrome.evaluate(`(async () => { ${opt.start} })()`); await sleep(500); } };
async function open({ clean = true } = {}) {
  trail = [];
  await visit(url.href, clean ? 0 : 300);
  if (clean) { await chrome.evaluate('try { localStorage.clear(); sessionStorage.clear(); indexedDB.databases?.().then((list) => list.forEach(({ name }) => indexedDB.deleteDatabase(name))); } catch {} 1'); await visit(); }
  await start();
  did('Seite öffnen');
}

async function shot(id) {
  const name = `bild-${id}.jpg`;
  try {
    const { data } = await chrome.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }, 5000);
    if (data) { writeFileSync(join(out, name), Buffer.from(data, 'base64')); return name; }
  } catch { /* eingefrorene Seite liefert kein Bild */ }
}
// Zweite Prüfung: --suche nennt die Funde als test:id. Sind alle wieder da, ist der Test fertig.
class Confirmed extends Error {}
let again = new Set();
function confirm(id) {
  again.add(id);
  const wantedIds = opt.suche?.split(',').filter((pair) => pair.startsWith(`${phase}:`)).map((pair) => pair.split(':')[1]);
  if (wantedIds?.length && wantedIds.every((entry) => again.has(entry))) throw new Confirmed();
}
async function found(schwere, titel, passiert, { key = titel, beleg = '', sicher = true, bild = true, schritte = setting ? [setting, ...trail] : [...trail], abbruch } = {}) {
  const id = createHash('sha1').update(key.replace(/\d+/g, '#')).digest('hex').slice(0, 8);
  const old = report.funde.find((fund) => fund.id === id);
  if (old) { old.mal++; confirm(id); return; }
  const fund = { id, test: phase, schwere, sicher, titel, passiert, schritte, beleg: beleg.slice(0, 900), mal: 1, ursache: '', fix: '', datei: '', abbruch };
  fund.bild = bild && !opt.suche ? await shot(id) : undefined;
  report.funde.push(fund);
  if (!opt.suche) console.log(`  [${schwere}] ${titel}`);
  confirm(id);
}

const SEEN = `(el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true })`;
const isBlank = () => chrome.evaluate(`!document.body || (!document.body.innerText.trim() && !document.body.querySelector('canvas, img, svg, video, iframe, input'))`);
async function collect() {
  await sleep(60);
  if (crashed) throw new Frozen('Tab abgestürzt');
  const list = events; events = [];
  for (const { kind, text, status, page } of list) {
    if (mute && kind !== 'fehler') continue;
    const line = text.split('\n')[0].slice(0, 160);
    if (kind === 'fehler') {
      const blank = await isBlank();
      await found(blank ? 'kritisch' : 'hoch', line, blank ? 'Ein Fehler im Code hat die Seite komplett geleert.' : 'Ein Fehler im Code wurde nirgends abgefangen. Alles, was danach laufen sollte, fällt aus.', { beleg: text });
    } else if (kind === 'konsole') await found('niedrig', `Konsole: ${line}`, 'Die Seite meldet selbst einen Fehler in der Konsole.', { beleg: text, sicher: false });
    else if (page) await found('hoch', `Link führt auf Fehlerseite ${status}: ${decodeURI(new URL(text.slice(4)).pathname)}`, 'Ein Link auf der Seite endet auf einer Fehlerseite.', { key: text, beleg: text });
    else await found(status >= 500 ? 'hoch' : 'mittel', `Anfrage scheitert mit ${status}`, status >= 500 ? 'Der Server ist an einer Anfrage gescheitert.' : 'Die Seite fragt etwas an, das der Server ablehnt oder nicht hat.', { key: text.split('?')[0], beleg: text, sicher: status >= 500 || status === 404 });
  }
}

// Platzhalter wie „undefined“ oder „NaN“ im sichtbaren Text verraten kaputte Daten, auch wenn kein Fehler fliegt.
async function inspect(what) {
  await collect();
  if (await isBlank()) await found('kritisch', `Leere Seite: ${what}`, 'Danach ist nichts mehr zu sehen. Der Nutzer kommt nur durch Neuladen weiter, wenn überhaupt.');
  const junk = await chrome.evaluate(`(() => { const text = document.body?.innerText ?? ''; const hit = /\\[object \\w+\\]|\\bundefined\\b|\\bNaN\\b|Invalid Date|\\bInfinity\\b/.exec(text); return hit && { word: hit[0], near: text.slice(Math.max(0, hit.index - 50), hit.index + 60) }; })()`);
  if (junk) await found('mittel', `Auf der Seite steht „${junk.word}“`, 'Der Nutzer sieht einen Platzhalter aus dem Code statt eines echten Werts.', { beleg: junk.near, sicher: false });
}
async function press(limit = 8) {
  for (const { path, name, href } of (await targets()).filter((entry) => !entry.href && (local || !RISKY.test(entry.name))).slice(0, limit)) {
    const spot = await locate(path);
    if (spot) { did(`„${name}“ anklicken`); await click(spot.x, spot.y); await sleep(120); }
  }
}
// Skript, das nur für einen Test vor der Seite läuft.
async function withScript(source, run) {
  const { identifier } = await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source });
  try { return await run(); } finally { await chrome.send('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => {}); }
}

const wide = (width) => chrome.evaluate(`(() => {
  if (document.documentElement.scrollWidth <= ${width + 1}) return [];
  const scrolls = (el) => { for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== 'visible') return true; return false; };
  const names = [...document.body.querySelectorAll('*')].filter((el) => (${SEEN})(el) && !scrolls(el) && el.getBoundingClientRect().right > ${width + 1})
    .slice(-3).map((el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.classList[0] ? '.' + el.classList[0] : ''));
  return names.length ? names : ['Text ohne Umbruch'];
})()`);

const targets = () => chrome.evaluate(`__ct.all('button, a[href], [role=button], [onclick], summary, input:is([type=button], [type=submit], [type=checkbox], [type=radio])').filter(({ el }) => (${SEEN})(el))
  .map(({ el, path }) => ({ path, name: (el.innerText || el.getAttribute('aria-label') || el.value || el.title || el.tagName).trim().replace(/\\s+/g, ' ').slice(0, 50), href: el.href || '', submit: !!el.form && el.type === 'submit' }))`);
const locate = (path) => chrome.evaluate(`__ct.spot(${JSON.stringify(path)})`);
const mouse = (type, x, y, extra = {}) => chrome.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
async function click(x, y, times = 1) {
  await chrome.evaluate(`window.__ct?.hit(${x}, ${y}); 1`);
  for (let i = 0; i < times; i++) { await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); if (times > 1) await sleep(25); }
}
const KEYS = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Escape: 27, Enter: 13, Tab: 9, ' ': 32, w: 87, a: 65, s: 83, d: 68, e: 69, r: 82 };
async function key(name, hold = 0) {
  const text = name === 'Enter' ? '\r' : name.length === 1 ? name : undefined;
  const base = { key: name, code: name === ' ' ? 'Space' : name.length === 1 ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: KEYS[name] };
  await chrome.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...base });
  if (hold) await sleep(hold);
  await chrome.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

// Aus dem Browser-Cache geladene Dateien laufen am Tester vorbei.
async function uncached(run) {
  await chrome.send('Network.setCacheDisabled', { cacheDisabled: true });
  try { return await run(); } finally { await chrome.send('Network.setCacheDisabled', { cacheDisabled: false }).catch(() => {}); }
}

function random(seed) { // mulberry32: gleicher Seed, gleicher Ablauf
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Ohne roam bleibt der Affe auf der Startseite, sonst misst ein Test plötzlich eine andere.
async function monkey(steps, seed, until = Infinity, roam = false, after = null) {
  const rand = random(seed);
  const names = Object.keys(KEYS);
  let i = 0;
  for (; i < steps && Date.now() < until; i++) {
    const x = Math.floor(rand() * 1280); const y = Math.floor(rand() * 800); const dice = rand(); const pick = names[Math.floor(rand() * names.length)];
    if (dice < 0.5) {
      const spot = await chrome.evaluate(`(() => { const el = document.elementFromPoint(${x}, ${y})?.closest('a, button, input, [role=button], [onclick]'); if (${!roam} && el?.closest('a[href]')) return null; return el ? (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 40) || el.tagName : ''; })()`);
      if (spot === null || (!local && RISKY.test(spot))) continue;
      did(`Klick auf ${spot ? `„${spot}“` : 'die Fläche'} bei ${x},${y}`);
      await click(x, y);
    } else if (dice < 0.8) { did(`Taste ${pick === ' ' ? 'Leertaste' : pick}`); await key(pick, rand() < 0.3 ? 120 : 0); }
    else if (dice < 0.9) { did(`Ziehen ab ${x},${y}`); await mouse('mousePressed', x, y); await mouse('mouseMoved', 1280 - x, 800 - y, { buttons: 1 }); await mouse('mouseReleased', 1280 - x, 800 - y); }
    else await mouse('mouseWheel', x, y, { deltaX: 0, deltaY: rand() < 0.5 ? -600 : 600 });
    if (i % 5 === 0) await collect();
    await after?.();
    if (roam && i % 25 === 24 && await chrome.evaluate('location.pathname') !== url.pathname) { did('Zurück zur Startseite'); await visit(); }
  }
  await collect();
  return i;
}
// Prüft die Regeln am sichtbaren Text oder am Code der Seite. Was nie zu sehen war, gilt nicht als geprüft.
const amount = (text) => { const plain = text.replace(/[−–]/, '-').replace(/[\s\u00a0]/g, ''); return Number(/^-?\d{1,3}([.,]\d{3})+$/.test(plain) ? plain.replace(/[.,]/g, '') : plain.replace(',', '.')); };
const NUMBER = '[-−–]?\\d+(?:[.,\\u00a0]\\d+)*';
async function obey() {
  const open = rules.filter(({ broken }) => !broken);
  if (!open.length) return;
  const text = await chrome.evaluate(`document.body?.innerText ?? ''`);
  for (const rule of open) {
    let state;
    if (rule.code) {
      const answer = await chrome.evaluate(`(() => { try { return { ok: !!(${rule.code}\n) }; } catch (error) { return { problem: String(error) }; } })()`);
      rule.problem = answer.problem;
      if (answer.problem) continue;
      rule.seen = true; if (!answer.ok) state = `Das stimmt nicht mehr: ${rule.code}`;
    } else if (rule.hidden) { rule.seen = true; if (text.toLowerCase().includes(rule.hidden.toLowerCase())) state = `„${rule.hidden}“ ist zu sehen.`; }
    else {
      const label = rule.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const hit = new RegExp(`(?<![\\p{L}\\d])${label}[\\s:=×]*(${NUMBER})`, 'iu').exec(text) ?? new RegExp(`(${NUMBER})[ \\t×]*${label}(?![\\p{L}\\d])`, 'iu').exec(text);
      if (!hit) continue;
      rule.seen = true; const now = amount(hit[1]);
      if (rule.below ? now < rule.limit : now > rule.limit) state = `${rule.label} stand auf ${hit[1]}.`;
    }
    if (state) { rule.broken = true; await found('hoch', `Regel gebrochen: ${rule.text}`, state, { key: `regel ${rules.indexOf(rule)} ${rule.text}` }); }
  }
}
async function frames() {
  const list = await chrome.evaluate('window.__ct?.frames.splice(0) ?? []');
  const sorted = [...list].sort((a, b) => a - b);
  return { count: list.length, fps: Math.round(1000 / (sorted[Math.floor(sorted.length / 2)] || 16.7)), worst: Math.round(sorted.at(-1) ?? 0) };
}
const value = (name, wert) => report.werte.push({ name, wert: String(wert) });

const DATE = `const Real = Date, day = Date.now; window.Date = new Proxy(Real, { construct: (T, args) => (args.length ? new T(...args) : new T(day() + off)), get: (T, key) => (key === 'now' ? () => day() + off : Reflect.get(T, key)) });`;

const TESTS = {
  laden: ['Laden', async () => {
    const begin = Date.now();
    await open({ clean: false });
    await collect();
    const ms = await chrome.evaluate(`Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd ?? 0)`) || Date.now() - begin;
    value('Ladezeit', `${ms} ms`);
    await inspect('direkt nach dem Laden');
    if (ms > 4000) await found('mittel', 'Die Seite lädt zu langsam', `Bis alles geladen war, vergingen ${ms} ms.`, { bild: false });
  }],
  breiten: ['Bildschirmbreiten', async () => {
    await open();
    for (const width of [320, 390, 768, 1440]) {
      await size(width, 800); await sleep(200);
      const names = await wide(width);
      if (names.length) await found(width < 500 ? 'mittel' : 'niedrig', `Bei ${width} px ragt etwas aus dem Bildschirm`, 'Die Seite lässt sich seitlich verschieben, Inhalt liegt außerhalb.', { key: `breite ${names.join()}`, beleg: names.join('\n'), schritte: ['Seite öffnen', `Fenster auf ${width} px Breite stellen`] });
    }
    await collect();
  }],
  klicks: ['Klickgewitter', async () => {
    await open();
    const all = await targets();
    const list = all.filter(({ name, href }) => (!href || sameSite(href)) && (local || !RISKY.test(name))).slice(0, 40);
    let hit = 0;
    const missed = [];
    for (const { path, name, href, submit } of list) {
      if (await chrome.evaluate('location.href.split("#")[0]') !== url.href.split('#')[0]) await open({ clean: false });
      const spot = await locate(path);
      if (!spot) { missed.push(name); continue; }
      hit++; trail = ['Seite öffnen']; writes = [];
      did(`„${name}“ ${href ? 'anklicken' : '6-mal schnell hintereinander anklicken'}`);
      parked = [];
      try { await click(spot.x, spot.y, href ? 1 : 6); await sleep(80); } finally { const list = parked; parked = null; list.forEach((go) => go()); }
      await sleep(href ? 500 : HOLD + 100);
      const counts = writes.reduce((map, line) => map.set(line, (map.get(line) ?? 0) + 1), new Map());
      for (const [line, times] of counts) if (times > 1) await found(submit ? 'hoch' : 'mittel', `„${name}“ sendet mehrfach`, `Schnelles Klicken hat dieselbe Anfrage ${times}-mal abgeschickt. Bei Bestellungen oder Beiträgen entstehen so Doppelte.`, { key: `doppelt ${name}`, beleg: line, sicher: submit });
      await collect();
    }
    await open({ clean: false }); did('Alle Auswahlfelder durchschalten');
    const selects = await chrome.evaluate(`(() => { const list = __ct.all('select').filter(({ el }) => !el.disabled); for (const { el } of list) for (let i = 0; i < Math.min(el.options.length, 12); i++) { el.selectedIndex = i; for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); } return list.length; })()`);
    if (selects) { await sleep(200); await inspect('nach dem Durchschalten der Auswahlfelder'); }
    return `${hit} von ${all.length} Elementen${selects ? `, ${selects} Auswahlfelder` : ''}${missed.length ? `, nicht erreichbar: ${missed.slice(0, 5).join(', ')}` : ''}`;
  }],
  formulare: ['Böse Eingaben', async () => {
    await open();
    const FIELDS = `[...document.querySelectorAll('input:not([type=hidden], [type=button], [type=submit], [type=checkbox], [type=radio], [type=file], [type=range], [type=color]), textarea')].filter(${SEEN}).filter((el) => !el.disabled && !el.readOnly)`;
    const groups = await chrome.evaluate(`(() => { const forms = [...document.forms]; return [...new Set((${FIELDS}).map((el) => forms.indexOf(el.form)))].map((form) => ({ form, name: form < 0 ? '' : [...forms[form].querySelectorAll('button, [type=submit]')].map((el) => el.innerText || el.value).join(' ') })); })()`);
    const usable = groups.filter(({ name }) => local || !RISKY.test(name)).slice(0, 6);
    if (!usable.length) return { offen: 'keine Eingabefelder gefunden' };
    const evil = { 'alles leer': '', '3000 Zeichen ohne Leerzeichen': 'W'.repeat(3000), 'Emoji, Arabisch und Steuerzeichen': '👩‍👩‍👧‍👦\u202eمرحبا\u0000Z̷̢̛͓a̸l̶g̵o', 'HTML mit Skript': '<img src=data:, onerror="window.__crashtest=1">', 'Datenbank-Zeichen': `'"; -- \\ %00 ' OR '1'='1`, Vorlagencode: 'crash{{7*7}}test ${7*7} __proto__' };
    for (const { form } of usable) for (const [label, text] of Object.entries(evil)) {
      await size(390, 800); await open();
      const before = (await wide(390)).length;
      const count = await chrome.evaluate(`(${FIELDS}).filter((el) => [...document.forms].indexOf(el.form) === ${form}).length`);
      for (let i = 0; i < Math.min(count, 10); i++) {
        const type = await chrome.evaluate(`(() => { const el = (${FIELDS}).filter((el) => [...document.forms].indexOf(el.form) === ${form})[${i}]; if (!el) return ''; el.focus(); el.select?.(); return el.type; })()`);
        const typed = type === 'number' ? { 'alles leer': '', 'HTML mit Skript': '-1' }[label] ?? '9e307' : type === 'email' && text ? 'a@b.de' : text;
        if (typed) await chrome.send('Input.insertText', { text: typed });
        else if (type) await chrome.evaluate(`document.execCommand('delete'); 1`);
      }
      did(`Alle Felder füllen: ${label}`); did('Enter drücken');
      await key('Enter'); await sleep(HOLD + 150);
      await collect();
      if (await chrome.evaluate('!!window.__crashtest')) await found('kritisch', 'Eingaben werden als Code ausgeführt', 'Eingegebenes HTML landet ungeprüft in der Seite. Wird der Text anderen gezeigt, kann ein Fremder ihre Sitzung übernehmen (XSS).', { beleg: text });
      if (await chrome.evaluate(`document.body.innerText.includes('crash49test')`)) await found('kritisch', 'Eingaben werden als Vorlage ausgeführt', 'Die Seite rechnet Formeln aus Nutzereingaben aus. Damit lässt sich meist auch fremder Code starten.', { beleg: text });
      await inspect('nach dem Absenden');
      if (!before) { const names = await wide(390); if (names.length) await found('mittel', 'Langer Text sprengt das Layout', 'Nach der Eingabe ragt Inhalt auf dem Handy aus dem Bildschirm.', { beleg: names.join('\n') }); }
    }
    return `Formulare: ${usable.length}, je ${Object.keys(evil).length} Eingaben`;
  }],
  affe: ['Zufallsaffe', async () => {
    await open();
    await frames();
    let steps = 0;
    const rounds = opt.krass ? 3 : 1;
    for (let i = 0; i < rounds; i++) steps += await monkey(Infinity, report.seed + i, Date.now() + seconds * 1000 / rounds, true);
    const { fps, worst, count } = await frames();
    await inspect('nach Zufallsbedienung');
    const software = await chrome.evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl'); const info = gl?.getExtension('WEBGL_debug_renderer_info'); return !gl || /swiftshader|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''); })()`);
    const canvas = await chrome.evaluate(`!!document.querySelector('canvas')`);
    if (software && canvas) return `${steps} Aktionen, Bildrate nicht bewertet, weil der Browser hier ohne Grafikkarte zeichnet (mit --zeigen wiederholen)`;
    if (count > 30) {
      value('Bildrate unter Last', `${fps} fps`); value('Längster Hänger', `${worst} ms`);
      if (fps < 40) await found('hoch', 'Die Bildrate bricht ein', `Im Mittel nur ${fps} Bilder pro Sekunde.`, { bild: false });
      if (worst > 1000) await found('mittel', 'Die Seite hängt kurz', `Für ${worst} ms kam kein neues Bild.`, { bild: false, sicher: false });
      if (chrome.firefox) return `${steps} Aktionen in ${seconds} s, schwaches Gerät nicht geprüft, weil Firefox den Prozessor nicht bremsen kann`;
      await chrome.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await sleep(300); await frames(); await monkey(25, report.seed + 1);
      const slow = await frames();
      await chrome.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (slow.count > 20) { value('Bildrate auf schwachem Gerät', `${slow.fps} fps`); if (slow.fps < 30 && fps >= 40) await found('mittel', 'Auf schwachen Geräten ruckelt es', `Mit vierfach gebremstem Prozessor bleiben ${slow.fps} Bilder pro Sekunde.`, { bild: false }); }
    }
    return `${steps} Aktionen in ${seconds} s`;
  }],
  speicher: ['Speicherleck', async () => {
    if (chrome.firefox) return { offen: 'Firefox verrät seinen Speicherverbrauch nicht' };
    await open();
    const marks = [];
    for (let round = 0; round < 5; round++) {
      await monkey(40, report.seed);
      await chrome.send('HeapProfiler.collectGarbage');
      const { usedSize } = await chrome.send('Runtime.getHeapUsage');
      const { jsEventListeners } = await chrome.send('Memory.getDOMCounters');
      marks.push({ mb: usedSize / 1048576, listeners: jsEventListeners });
    }
    const first = marks[1]; const last = marks.at(-1);
    const grows = (name) => marks.slice(2).every((mark, i) => mark[name] > marks[i + 1][name]);
    value('Speicher nach 5 Runden', `${last.mb.toFixed(1)} MB`);
    const line = marks.map(({ mb, listeners }, i) => `Runde ${i + 1}: ${mb.toFixed(1)} MB, ${listeners} Listener`).join('\n');
    const schritte = ['Seite öffnen', 'Dieselben 40 Aktionen fünfmal wiederholen', 'Speicher nach jeder Runde messen'];
    if (grows('mb') && last.mb - first.mb > 3) await found('hoch', 'Der Speicher wächst mit jeder Runde', `Von ${first.mb.toFixed(1)} auf ${last.mb.toFixed(1)} MB, ohne wieder zu sinken.`, { beleg: line, sicher: false, bild: false, schritte });
    else if (grows('listeners') && last.listeners - first.listeners > 20) await found('mittel', 'Event-Listener sammeln sich an', `Von ${first.listeners} auf ${last.listeners}, ohne wieder zu sinken.`, { beleg: line, sicher: false, bild: false, schritte });
  }],
  regeln: ['Eigene Regeln', async () => {
    if (!rules.length) return { offen: `keine Regeln, sie stehen in ${rulesFile}` };
    await open(); await obey();
    const rand = random(report.seed); const until = Date.now() + seconds * 1000; let steps = 0;
    for (let round = 0; Date.now() < until && rules.some(({ broken }) => !broken); round++) {
      // Blinde Klicks treffen selten einen Knopf. Deshalb drückt der Affe zwischendurch gezielt welche.
      if (await chrome.evaluate('location.pathname') !== url.pathname) { did('Zurück zur Startseite'); await visit(); }
      steps += await monkey(5, report.seed + round, until, true, obey);
      const list = (await targets()).filter(({ name, href }) => !href && (local || !RISKY.test(name)));
      for (let i = 0; list.length && i < 6; i++) {
        const { path, name } = list[Math.floor(rand() * list.length)]; const times = rand() < 0.3 ? 3 : 1; const spot = await locate(path);
        if (!spot) continue;
        did(`„${name}“ ${times > 1 ? '3-mal schnell ' : ''}anklicken`); await click(spot.x, spot.y, times); await sleep(60); await obey(); steps++;
      }
    }
    await collect();
    const unseen = rules.filter(({ seen }) => !seen).map(({ text, problem }) => text + (problem ? ` (${problem})` : ''));
    if (unseen.length) return { offen: `nie auf der Seite gefunden: ${unseen.join(', ')}` };
    return `${rules.length} Regeln, ${steps} Aktionen`;
  }],
  werbeblocker: ['Werbeblocker', () => uncached(async () => {
    adblock = true; mute = true; caught = 0;
    try {
      setting = 'Werbeblocker einschalten'; await open(); await press(12); await inspect('mit Werbeblocker');
      if (!caught) return { offen: 'die Seite lädt keine Werbung, Statistik oder fremden Schriften' };
      return `${caught} Anfragen gesperrt`;
    } finally { adblock = false; mute = false; events = []; }
  })],
  rechte: ['Verbotene Rechte', () => withScript(`(() => { const ct = window.__ctRechte = { list: [], silent: false };
    const no = (what) => { ct.list.push(what); return Promise.reject(new DOMException('Vom Nutzer abgelehnt: ' + what, 'NotAllowedError')); };
    const deny = (type, names, what) => { for (const name of names) if (window[type]?.prototype[name]) window[type].prototype[name] = () => no(what ?? name); };
    deny('MediaDevices', ['getDisplayMedia'], 'Bildschirm'); deny('Clipboard', ['read', 'readText', 'write', 'writeText'], 'Zwischenablage');
    if (window.MediaDevices) MediaDevices.prototype.getUserMedia = (want) => no(want?.video ? 'Kamera' : 'Mikrofon');
    const where = (good, bad) => { ct.list.push('Standort'); if (!bad) ct.silent = true; setTimeout(() => bad?.({ code: 1, message: 'Vom Nutzer abgelehnt: Standort', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }), 20); return 1; };
    if (window.Geolocation) { Geolocation.prototype.getCurrentPosition = where; Geolocation.prototype.watchPosition = where; }
    if (window.Notification) { Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); Notification.requestPermission = (done) => { ct.list.push('Mitteilungen'); done?.('denied'); return Promise.resolve('denied'); }; }
  })()`, async () => {
    setting = 'Jede Nachfrage nach Rechten ablehnen'; await open(); await press(20); await sleep(100);
    const { list, silent } = await chrome.evaluate('({ list: [...new Set(__ctRechte.list)], silent: __ctRechte.silent })');
    await inspect('nach abgelehnten Rechten');
    if (silent) await found('mittel', 'Ein abgelehnter Standort bleibt unbemerkt', 'Die Seite fragt nach dem Standort, behandelt ein Nein aber nicht. Der Nutzer wartet ewig.', { sicher: false });
    if (!list.length) return { offen: 'die Seite fragt nach keinem dieser Rechte' };
    return `abgelehnt: ${list.join(', ')}`;
  })],
  kalender: ['Kalenderfallen', async () => {
    // Uhrzeit des Geräts, drei Sekunden vor dem Wechsel. Der Wechsel passiert also, während die Seite offen ist.
    const moments = [
      ['Silvester, kurz vor Mitternacht', 'Europe/Berlin', '2027, 11, 31, 23, 59, 57'], ['29. Februar, kurz vor Mitternacht', 'Europe/Berlin', '2028, 1, 29, 23, 59, 57'],
      ['Beginn der Sommerzeit', 'Europe/Berlin', '2027, 2, 28, 1, 59, 57'], ['Ende der Sommerzeit', 'Europe/Berlin', '2027, 9, 31, 2, 59, 57'],
      ['Monat mit 31 Tagen endet', 'America/New_York', '2027, 0, 31, 23, 59, 57'],
      ['Samoa, weltweit ist schon morgen', 'Pacific/Pago_Pago', '2027, 0, 1, 14, 0, 0'], ['Nepal, weltweit ist noch gestern', 'Asia/Kathmandu', '2027, 0, 1, 0, 30, 0']];
    let zones = true;
    try {
      for (const [label, zone, parts] of moments) {
        if ((await chrome.send('Emulation.setTimezoneOverride', { timezoneId: zone })).error) zones = false;
        await withScript(`(() => { const off = new Date(${parts}).getTime() - Date.now(); ${DATE} })()`, async () => {
          setting = `Gerät stellen auf: ${label} (${zone})`; await open(); await press(6);
          if (parts.endsWith('57')) { await sleep(3000); did('Den Wechsel abwarten'); await press(6); }
          await inspect(label);
          const minus = await chrome.evaluate(`/(?<![\\w.,:-])-\\d+(?::\\d\\d|\\s*(?:tage?n?|stunden?|std|minuten?|min|sekunden?|sek|days?|hours?|minutes?|seconds?|[dhms])(?![\\p{L}]))/iu.exec(document.body.innerText)?.[0] ?? ''`);
          if (minus) await found('mittel', 'Ein Countdown läuft ins Minus', `Dort steht „${minus}“.`, { key: 'countdown minus', beleg: label });
        });
      }
    } finally { await chrome.send('Emulation.setTimezoneOverride', { timezoneId: '' }).catch(() => {}); }
    if (!zones) return { offen: 'nur in der eigenen Zeitzone geprüft, dieser Browser kann sie nicht umstellen' };
    return `${moments.length} Zeitpunkte`;
  }],
  update: ['Update mitten im Spiel', () => uncached(async () => {
    if (isFile) return { offen: 'lokale Datei ohne Server' };
    const { headers } = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const cache = headers.get('cache-control') ?? ''; const age = Number(/max-age=(\d+)/.exec(cache)?.[1] ?? 0);
    if (age > 600 && !/no-cache|no-store/.test(cache)) { trail = ['Seite öffnen', 'Neue Version veröffentlichen', 'Seite erneut öffnen']; await found('mittel', 'Nach einem Update sehen Nutzer noch die alte Seite', `Der Browser darf die Startseite ${Math.round(age / 60)} Minuten lang behalten, ohne nachzufragen.`, { bild: false, beleg: `cache-control: ${cache}`, sicher: false }); }
    caught = 0; mute = true;
    try {
      // Nach einem Update fehlen die alten Dateien. Manche Server schicken dann die Startseite statt eines Fehlers.
      for (const [label, mode] of Object.entries({ 'Alte Dateien sind gelöscht': { status: 404, typ: 'text/plain', text: 'Not found' }, 'Statt alter Dateien kommt die Startseite': { status: 200, typ: 'text/html', text: '<!doctype html><title>Neu</title>' } })) {
        setting = `Während die Seite offen ist, eine neue Version veröffentlichen. ${label}`; await open(); sabotage = { ...mode, dateien: true };
        await press(12); await sleep(200); await inspect(label); sabotage = null;
      }
    } finally { sabotage = null; mute = false; events = []; }
    if (!caught) return { offen: 'die Seite lädt nach dem Start keine Dateien nach' };
    return `${caught} nachgeladene Dateien`;
  })],
  offline: ['Netz weg', async () => {
    await open();
    const list = (await targets()).filter(({ href, name }) => !href && (local || !RISKY.test(name))).slice(0, 12);
    if (!list.length) return { offen: 'keine Knöpfe gefunden' };
    mute = true;
    try {
      await chrome.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      did('Netzverbindung trennen');
      for (const { path, name } of list) { const spot = await locate(path); if (!spot) continue; did(`„${name}“ anklicken`); await click(spot.x, spot.y); await sleep(200); }
      await collect();
    } finally {
      await chrome.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      events = []; mute = false;
    }
    return `${list.length} Knöpfe ohne Verbindung`;
  }],
  spielstand: ['Kaputter Spielstand', async () => {
    await open();
    for (const { path, href, name } of (await targets()).slice(0, 20)) { const spot = !href && (local || !RISKY.test(name)) && await locate(path); if (spot) await click(spot.x, spot.y); }
    await monkey(30, report.seed);
    const saved = await chrome.evaluate('(() => { try { return { ...localStorage }; } catch { return {}; } })()');
    const keys = Object.keys(saved).slice(0, 6);
    const again = async () => { await visit(); await start(); await collect(); await press(3); await inspect('kaputter Spielstand'); };
    for (const name of keys) for (const bad of ['{kaputt', 'null', '[]', '-1']) {
      await visit(); events = [];
      await chrome.evaluate(`localStorage.clear(); Object.entries(${JSON.stringify({ ...saved, [name]: bad })}).forEach(([k, v]) => localStorage.setItem(k, v)); 1`);
      trail = [`Gespeicherten Wert „${name}“ auf ${bad} setzen`, 'Seite neu laden'];
      await again();
    }
    await open();
    const cookies = await chrome.evaluate(`document.cookie.split('; ').filter(Boolean).slice(0, 4).map((line) => { const at = line.indexOf('='); return [line.slice(0, at), line.slice(at + 1)]; })`);
    for (const [name, value] of cookies) {
      const set = (text) => chrome.evaluate(`document.cookie = ${JSON.stringify(`${name}=${text}; path=/`)}; 1`);
      await set('%kaputt{'); trail = [`Cookie „${name}“ beschädigen`, 'Seite neu laden'];
      await again(); await set(value);
    }
    await open(); await press(3);
    // Schlüssel bleiben erhalten, alle anderen Felder fehlen. So sieht ein halb geschriebener oder veralteter Eintrag aus.
    const records = await chrome.evaluate(`(async () => {
      let count = 0;
      for (const { name } of await indexedDB.databases?.() ?? []) {
        const db = await new Promise((done) => { const ask = indexedDB.open(name); ask.onsuccess = () => done(ask.result); ask.onerror = () => done(null); });
        for (const store of [...db?.objectStoreNames ?? []].slice(0, 8)) await new Promise((done) => {
          const work = db.transaction(store, 'readwrite'), table = work.objectStore(store), ask = table.openCursor(); let left = 50;
          ask.onsuccess = () => { const row = ask.result; if (!row || !left--) return; const key = table.keyPath; try { row.update(typeof key === 'string' && row.value ? { [key]: row.value[key] } : null); count++; } catch {} row.continue(); };
          work.oncomplete = work.onerror = work.onabort = done;
        });
        db?.close();
      }
      return count; })()`);
    if (records) { trail = ['Einträge in der Browser-Datenbank (IndexedDB) leeren, Schlüssel behalten', 'Seite neu laden']; await again(); }
    if (!keys.length && !cookies.length && !records) return { offen: 'die Seite speichert nichts im Browser' };
    return `beschädigt: ${keys.length} Werte in localStorage, ${cookies.length} Cookies, ${records} Datenbankeinträge`;
  }],
  tabs: ['Zweiter Tab', async () => {
    await open(); await press(6);
    const names = await chrome.evaluate('(() => { try { return Object.keys(localStorage).slice(0, 6); } catch { return []; } })()');
    if (!names.length) return { offen: 'die Seite speichert nichts in localStorage' };
    // Ein zweiter Tab macht sich nur über den gemeinsamen Speicher und das storage-Ereignis bemerkbar.
    const other = (change) => chrome.evaluate(`(() => { const tell = (key, oldValue, newValue) => dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage, url: location.href })); const set = (key, next) => { const old = localStorage.getItem(key); if (next === null) localStorage.removeItem(key); else localStorage.setItem(key, next); tell(key, old, next); }; ${change} return 1; })()`);
    const ways = {
      'Zweiter Tab speichert 50-mal hintereinander': `for (let i = 0; i < 50; i++) for (const key of ${JSON.stringify(names)}) set(key, localStorage.getItem(key) ?? '');`,
      'Zweiter Tab löscht einzelne Werte': `for (const key of ${JSON.stringify(names)}) set(key, null);`,
      'Zweiter Tab löscht alles': 'localStorage.clear(); tell(null, null, null);',
    };
    for (const [label, change] of Object.entries(ways)) {
      await open(); await press(6); did(label); await other(change); await sleep(150);
      await press(4); await inspect(label); await visit(); await start(); did('Seite neu laden'); await inspect(`${label}, danach neu geladen`);
    }
    return `${Object.keys(ways).length} Abläufe`;
  }],
  langsam: ['Langsames Netz', async () => {
    if (isFile) return { offen: 'lokale Datei ohne Server' };
    const net = (latency, kb, offline = false) => chrome.send('Network.emulateNetworkConditions', { offline, latency, downloadThroughput: kb * 1024, uploadThroughput: kb * 1024 });
    if ((await net(400, 50)).error) return { offen: 'dieser Browser kann das Netz nicht bremsen' };
    await chrome.send('Network.setCacheDisabled', { cacheDisabled: true });
    mute = true;
    try {
      trail = ['Netz auf 50 KB/s und 400 ms Verzögerung bremsen']; await visit(); did('Seite öffnen');
      const ms = await chrome.evaluate(`Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0)`);
      if (ms) value('Erstes Bild bei langsamem Netz', `${ms} ms`);
      if (!ms || ms > 6000) await found('mittel', 'Bei langsamem Netz bleibt die Seite lange leer', ms ? `Erst nach ${ms} ms war etwas zu sehen.` : 'Nach 15 Sekunden war noch nichts zu sehen.', { bild: false, sicher: false });
      await start(); await inspect('bei langsamem Netz');
      await chrome.send('Page.reload'); await sleep(900); did('Neu laden und klicken, bevor alles da ist'); await press(4); await collect();
      await chrome.send('Page.reload'); await sleep(600); did('Neu laden, Verbindung reißt mittendrin ab'); await net(0, -1, true); await sleep(600); events = [];
      await net(0, -1); await visit(); did('Verbindung ist zurück, Seite öffnen'); await inspect('nach einem Abbruch mitten im Laden');
    } finally { await net(0, -1).catch(() => {}); await chrome.send('Network.setCacheDisabled', { cacheDisabled: false }).catch(() => {}); mute = false; events = []; }
  }],
  dateien: ['Kaputte Dateien', async () => {
    await open();
    const count = Math.min(4, await chrome.evaluate(`__ct.all('input[type=file]').length`));
    if (!count) return { offen: 'kein Feld zum Hochladen gefunden' };
    const files = {
      'leere Datei': `[new File([], 'leer.png', { type: 'image/png' })]`,
      'kaputtes Bild': `[new File(['das ist kein Bild'], 'bild.png', { type: 'image/png' })]`,
      'Datei ohne Endung und Typ': `[new File(['x'], 'datei')]`,
      'Name mit Emoji und 200 Zeichen': `[new File(['x'], '🚗'.repeat(20) + 'ä'.repeat(160) + '.txt', { type: 'text/plain' })]`,
      'Datei mit 20 MB': `[new File([new Uint8Array(20971520)], 'gross.bin', { type: 'application/octet-stream' })]`,
      'Auswahl abgebrochen': '[]',
    };
    for (let i = 0; i < count; i++) for (const [label, list] of Object.entries(files)) {
      await open(); did(`Datei auswählen: ${label}`);
      await chrome.evaluate(`(() => { const el = __ct.all('input[type=file]')[${i}]?.el; if (!el) return; const box = new DataTransfer(); ${list}.forEach((file) => box.items.add(file)); el.files = box.files; for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true })); })()`);
      await sleep(500); await inspect(label);
    }
    return `${count} Felder, je ${Object.keys(files).length} Dateien`;
  }],
  controller: ['Controller fällt aus', () => withScript(`(() => { const pads = window.__ctPads = { list: [null, null, null, null], asked: 0 }; navigator.getGamepads = () => { pads.asked++; return pads.list; };
    pads.make = (index, axis, down, axes = 4, buttons = 17) => ({ id: 'Crashtest-Controller', index, connected: true, mapping: axes ? 'standard' : '', timestamp: performance.now(), axes: Array(axes).fill(axis), buttons: Array.from({ length: buttons }, () => ({ pressed: down, touched: down, value: down ? 1 : 0 })) });
    pads.tell = (type, gamepad) => dispatchEvent(Object.assign(new Event(type), { gamepad })); })()`, async () => {
    const steps = {
      'Controller anstecken': `__ctPads.list[0] = __ctPads.make(0, 0, false); __ctPads.tell('gamepadconnected', __ctPads.list[0]);`,
      'Alle Knöpfe und Sticks am Anschlag': '__ctPads.list[0] = __ctPads.make(0, 1, true);',
      'Controller mitten im Spiel abziehen': `{ const old = __ctPads.list[0]; __ctPads.list[0] = null; __ctPads.tell('gamepaddisconnected', { ...old, connected: false }); }`,
      'Am zweiten Platz wieder anstecken': `__ctPads.list[1] = __ctPads.make(1, 0.2, false); __ctPads.tell('gamepadconnected', __ctPads.list[1]);`,
      'Fremdes Gerät ohne Sticks und Knöpfe': `__ctPads.list[0] = __ctPads.make(0, 0, false, 0, 0); __ctPads.tell('gamepadconnected', __ctPads.list[0]);`,
    };
    await open(); await press(3);
    for (const [label, code] of Object.entries(steps)) {
      did(label); await chrome.evaluate(`${code} 1`); await sleep(400);
      if (!await chrome.evaluate('__ctPads.asked')) return { offen: 'die Seite fragt keinen Controller ab' };
      await inspect(label);
    }
    return `${Object.keys(steps).length} Schritte`;
  })],
  ton: ['Kein Tonausgang', () => withScript(`window.__ctTon = 0; window.AudioContext = window.webkitAudioContext = class { constructor() { window.__ctTon++; throw new DOMException('Kein Tonausgang', 'NotSupportedError'); } };`, async () => {
    setting = 'Gerät ohne Tonausgang'; await open(); await press(12);
    const asked = await chrome.evaluate('window.__ctTon');
    await inspect('ohne Tonausgang');
    if (!asked) return { offen: 'die Seite hat keinen Ton über AudioContext gestartet' };
  })],
  fenster: ['Fenster zerren', async () => {
    await open(); await press(3);
    const boards = () => chrome.evaluate(`[...document.querySelectorAll('canvas')].filter((el) => el.offsetWidth && el.offsetHeight && el.width && el.height).length`);
    const before = await boards();
    for (let i = 0; i < 3; i++) for (const [width, height] of [[200, 150], [1600, 60], [60, 800], [2560, 1440], [320, 1200]]) { did(`Fenster auf ${width} × ${height} ziehen`); await size(width, height); await sleep(50); }
    await size(1280, 800); did('Fenster wieder normal groß'); await sleep(500);
    await inspect('nach dem Zerren am Fenster');
    if (await boards() < before) await found('mittel', 'Nach dem Verkleinern bleibt das Spielfeld weg', 'Das Fenster ist wieder normal groß, die Zeichenfläche aber nicht mehr da.');
    return '15 Größen';
  }],
  last: ['Viele Besucher', async () => {
    if (isFile || !local) return { offen: isFile ? 'lokale Datei ohne Server' : 'nur gegen lokale Server erlaubt' };
    const times = []; let failed = 0; const total = opt.krass ? 2000 : 300; const width = opt.krass ? 100 : 25; let left = total;
    await Promise.all(Array.from({ length: width }, async () => { while (left-- > 0) { const begin = performance.now(); try { const reply = await fetch(url, { signal: AbortSignal.timeout(10000) }); await reply.arrayBuffer(); if (reply.status >= 500) failed++; } catch { failed++; } times.push(performance.now() - begin); } }));
    const p95 = Math.round(times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)]);
    value(`Antwortzeit bei ${width} gleichzeitig`, `${p95} ms (p95)`);
    trail = [`${total} Aufrufe der Startseite, ${width} gleichzeitig`];
    if (failed) await found('hoch', 'Der Server verliert Anfragen unter Last', `${failed} von ${total} Aufrufen sind gescheitert.`, { bild: false });
    if (p95 > 2000) await found('mittel', 'Der Server wird unter Last zäh', `5 % der Aufrufe brauchten länger als ${p95} ms.`, { bild: false });
    return `${total} Aufrufe`;
  }],
  seiten: ['Alle Unterseiten', async () => {
    const limit = opt.krass ? 150 : 30;
    const queue = [url.href]; const seen = new Set(queue.map((link) => link.split('#')[0]));
    let done = 0;
    for (; queue.length && done < limit; done++) {
      const link = queue.shift();
      trail = [`${link} öffnen`];
      await size(390, 800); await visit(link);
      await inspect(`Unterseite ${new URL(link).pathname}`);
      const names = await wide(390);
      if (names.length) await found('mittel', `${new URL(link).pathname.split('/').pop() || 'Startseite'} ragt am Handy über den Rand`, 'Die Seite lässt sich seitlich verschieben, Inhalt liegt außerhalb.', { key: `breite ${names.join()}`, beleg: names.join('\n') });
      for (const next of await chrome.evaluate(`[...document.links].map((el) => ({ href: el.href.split('#')[0], name: el.innerText }))`)) {
        if (!sameSite(next.href) || seen.has(next.href) || /\.(zip|pdf|exe|dmg|mp4|png|jpe?g|svg|csv|xlsx?)$/i.test(next.href) || RISKY.test(next.name + next.href)) continue;
        seen.add(next.href); queue.push(next.href);
      }
    }
    return `${done} Seiten besucht${queue.length ? `, ${queue.length} weitere nicht` : ''}`;
  }],
  adressen: ['Kaputte Adressen', async () => {
    const html = '<img src=data:, onerror="window.__crashtest=1">';
    const names = [...new Set([...url.searchParams.keys(), 'q', 's', 'search', 'name', 'id', 'page', 'message', 'error'])];
    const make = (change) => { const link = new URL(url); change(link); return link.href; };
    const list = [
      ['HTML in der Adresse', make((link) => names.forEach((name) => link.searchParams.set(name, html)))],
      ['HTML hinter der Raute', make((link) => { link.hash = html; })],
      ['unmögliche Werte', make((link) => names.forEach((name) => link.searchParams.set(name, '-1e999')))],
      ['fremdes Weiterleitungsziel', make((link) => ['redirect', 'next', 'url', 'return', 'returnTo', 'redirect_uri', 'goto'].forEach((name) => link.searchParams.set(name, 'https://crashtest.invalid/')))],
      ...(isFile ? [] : [['erfundene Unterseite', new URL('/crashtest-gibt-es-nicht/%F0%9F%92%A5', url).href], ['riesige Adresse', make((link) => link.searchParams.set('q', 'W'.repeat(6000)))]])];
    for (const [label, link] of list) {
      trail = [`Adresse mit Unsinn öffnen: ${label}`]; left = [];
      await visit(link);
      events = events.filter(({ kind, status }) => kind === 'fehler' || status >= 500);
      await inspect(label);
      if (await chrome.evaluate('!!window.__crashtest')) await found('kritisch', 'Ein Link kann fremden Code ausführen', 'Text aus der Adresse landet als Code in der Seite. Ein verschickter Link reicht, um die Sitzung eines Nutzers zu übernehmen (XSS).', { beleg: link });
      if (left.some((goal) => goal.includes('crashtest.invalid'))) await found('hoch', 'Die Seite leitet auf fremde Adressen weiter', 'Ein Link auf deine Domain kann Nutzer auf eine Betrugsseite schicken.', { beleg: link });
    }
    return `${list.length} Adressen`;
  }],
  tueren: ['Offene Türen', async () => {
    if (isFile) return { offen: 'lokale Datei ohne Server' };
    const get = async (link) => { try { const reply = await fetch(link, { signal: AbortSignal.timeout(8000) }); return reply.ok ? await reply.text() : ''; } catch { return ''; } };
    const doors = { '.env': /^\s*[A-Z][A-Z0-9_]+\s*=/m, '.env.local': /^\s*[A-Z][A-Z0-9_]+\s*=/m, '.env.production': /^\s*[A-Z][A-Z0-9_]+\s*=/m, '.git/HEAD': /^ref: refs\//, '.git/config': /^\[core\]/m, 'backup.sql': /CREATE TABLE|INSERT INTO/i, 'dump.sql': /CREATE TABLE|INSERT INTO/i };
    for (const [path, sign] of Object.entries(doors)) {
      const text = await get(new URL(`/${path}`, url));
      trail = [`/${path} im Browser aufrufen`];
      if (sign.test(text) && !/<html/i.test(text)) await found('kritisch', `Jeder kann /${path} lesen`, 'Eine interne Datei liegt offen im Netz. Dort stehen oft Passwörter, Schlüssel oder der ganze Quelltext.', { bild: false, beleg: `/${path} antwortet mit ${text.length} Zeichen. Inhalt hier absichtlich nicht gezeigt.` });
    }
    await open();
    const scripts = (await chrome.evaluate(`[...new Set([...document.scripts].map((el) => el.src).concat(performance.getEntriesByType('resource').map((el) => el.name)))].filter((link) => /\\.m?js(\\?|$)/.test(link))`)).filter(sameSite).slice(0, 60);
    const keys = { 'Stripe-Geheimschlüssel': /sk_live_\w{16,}/, 'AWS-Schlüssel': /AKIA[0-9A-Z]{16}/, 'privater Schlüssel': /-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'GitHub-Token': /gh[pousr]_\w{36}/, 'KI-Schlüssel': /sk-(ant|proj)-[\w-]{20,}/, 'Discord-Webhook': /discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+/, 'Slack-Token': /xox[bp]-[\w-]{20,}/ };
    for (const link of [url.href, ...scripts]) {
      const text = await get(link);
      trail = [`${link} öffnen`, 'Quelltext durchsuchen'];
      for (const [name, sign] of Object.entries(keys)) { const hit = sign.exec(text); if (hit) await found('kritisch', `${name} steht im Quelltext`, 'Jeder Besucher kann den Schlüssel auslesen und auf deine Kosten benutzen. Sofort sperren und neu erzeugen.', { bild: false, beleg: `${link}\n${hit[0].slice(0, 8)}… (gekürzt)` }); }
      for (const token of text.match(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}/g) ?? []) if (/"service_role"/.test(Buffer.from(token.split('.')[1], 'base64url').toString())) await found('kritisch', 'Supabase-Generalschlüssel steht im Quelltext', 'Dieser Schlüssel umgeht alle Zugriffsregeln. Jeder Besucher kann die ganze Datenbank lesen und löschen.', { bild: false, beleg: link });
    }
    return `${Object.keys(doors).length} interne Dateien, ${scripts.length + 1} Quelltexte`;
  }],
  server: ['Kaputter Server', async () => {
    asked = 0; await open(); await press();
    if (!asked) return { offen: 'die Seite fragt keine Daten ab' };
    const modes = { 'Server meldet Fehler 500': { status: 500, typ: 'application/json', text: '{"error":"kaputt"}' }, 'Server schickt eine HTML-Fehlerseite': { status: 200, typ: 'text/html', text: '<html>Bad Gateway</html>' }, 'Server schickt leere Daten': { status: 200, typ: 'application/json', text: '{}' }, 'Server schickt null': { status: 200, typ: 'application/json', text: 'null' }, 'Server antwortet nicht': { zeit: true } };
    mute = true;
    try {
      for (const [label, mode] of Object.entries(modes)) { sabotage = mode; await open(); did(label); await press(); await sleep(mode.zeit ? 1700 : 150); await inspect(label); }
    } finally { sabotage = null; mute = false; events = []; }
    return `${Object.keys(modes).length} Arten von Ausfall`;
  }],
  sprung: ['Zeitsprung', () => withScript(`(() => { let off = 0; const now = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
    performance.now = () => now() + off; window.requestAnimationFrame = (run) => raf((time) => run(time + off));
    ${DATE}
    window.__ctJump = (ms) => { off += ms; document.dispatchEvent(new Event('visibilitychange')); }; })()`, async () => {
    for (const [label, ms] of [['eine Minute weg', 6e4], ['einen Tag weg', 864e5], ['Uhr eine Stunde zurück', -36e5]]) {
      await open(); await monkey(10, report.seed);
      did(`Gerät schläft: ${label}`);
      await chrome.evaluate(`__ctJump(${ms}); 1`); await sleep(400);
      await inspect(label); await monkey(10, report.seed + 1);
    }
    return '3 Sprünge';
  })],
  voll: ['Speicher voll oder verboten', async () => {
    const ways = { 'Browserspeicher ist voll': `Storage.prototype.setItem = () => { throw new DOMException('Speicher voll', 'QuotaExceededError'); };`, 'Browserspeicher ist verboten': `for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { get() { throw new DOMException('Zugriff verboten', 'SecurityError'); } });` };
    for (const [label, source] of Object.entries(ways)) await withScript(source, async () => { setting = label; await open(); await press(12); await inspect(label); });
    return '2 Ausfälle';
  }],
  zurueck: ['Zurück und Neuladen', async () => {
    await open(); await press(4);
    for (let i = 0; i < 8; i++) { did('Mitten im Laden neu laden'); await chrome.send('Page.reload'); await sleep(40 * i); }
    await sleep(800); await inspect('nach schnellem Neuladen');
    await visit(`${url.href.split('#')[0]}#crashtest`);
    for (const step of ['back', 'forward', 'back']) { did(step === 'back' ? 'Zurück' : 'Vor'); await chrome.evaluate(`history.${step}(); 1`).catch((error) => { if (error instanceof Frozen) throw error; }); await sleep(350); await press(3); }
    await inspect('nach Zurück und Vor');
  }],
  sturm: ['Ereignissturm', async () => {
    await open();
    sabotage = { halten: true };
    try {
      did('Jeden Knopf 50-mal im selben Moment auslösen, dazu tausende Tasten- und Größenereignisse');
      const ms = await chrome.evaluate(`(async () => { const risky = ${local ? '/(?!)/' : RISKY}; const begin = performance.now();
        const list = [...document.querySelectorAll('button, [role=button], [onclick]')].filter((el) => !risky.test(el.innerText)).slice(0, 30);
        for (let i = 0; i < 50; i++) for (const el of list) el.click();
        for (let i = 0; i < 2000; i++) for (const type of ['keydown', 'keyup']) (document.activeElement ?? document).dispatchEvent(new KeyboardEvent(type, { key: ['ArrowLeft', 'ArrowRight', ' ', 'Enter'][i % 4], bubbles: true }));
        for (let i = 0; i < 400; i++) { dispatchEvent(new Event('resize')); dispatchEvent(new Event('scroll')); dispatchEvent(new Event(i % 2 ? 'blur' : 'focus')); }
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return Math.round(performance.now() - begin); })()`);
      await inspect('nach dem Ereignissturm');
      // Auf einem ausgelasteten Rechner kann allein der Prozessor den Stoß bremsen. Deshalb zählt nur, wenn die Seite auch danach noch zäh bleibt.
      if (ms > 3000) {
        const after = await chrome.evaluate(`(async () => { const t = performance.now(); for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done)); return Math.round(performance.now() - t); })()`).catch(() => 9999);
        if (after > 900) await found('mittel', 'Ein Ereignissturm legt die Seite lahm', `${ms} ms lang ging nichts mehr, danach blieb die Seite ${after} ms zäh.`, { sicher: false });
      }
      const dialogs = await chrome.evaluate(`[...document.querySelectorAll('dialog[open], [role=dialog], [aria-modal=true]')].filter(${SEEN}).length`);
      if (dialogs > 1) await found('mittel', 'Fenster öffnen sich mehrfach übereinander', `${dialogs} Fenster liegen gleichzeitig auf der Seite.`);
      return `fertig nach ${ms} ms`;
    } finally { sabotage = null; }
  }],
  finger: ['Handy mit fünf Fingern', async () => {
    const phone = (width, height) => size(width, height, true);
    await phone(390, 844); await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    try {
      await open();
      const real = await chrome.evaluate('innerWidth');
      if (real > 800) await found('mittel', 'Am Handy ist alles winzig', `Die Seite tut so, als wäre das Handy ${real} px breit. Die Angabe meta viewport fehlt.`, { sicher: true });
      const small = await chrome.evaluate(`[...document.querySelectorAll('button, [role=button], select, input:not([type=hidden]), a')].filter(${SEEN}).filter((el) => { const box = el.getBoundingClientRect(); return getComputedStyle(el).display !== 'inline' && box.width && Math.min(box.width, box.height) < 24; }).slice(0, 8).map((el) => (el.innerText || el.getAttribute('aria-label') || el.name || el.tagName).trim().slice(0, 40))`);
      if (small.length) await found('niedrig', 'Knöpfe sind zu klein für Finger', 'Kleiner als 24 px. Man trifft daneben oder den falschen.', { beleg: small.join('\n') });
      const rand = random(report.seed);
      const spots = (width, height) => Array.from({ length: 5 }, (_, id) => ({ id, x: Math.floor(rand() * width), y: Math.floor(rand() * height) }));
      for (let i = 0; i < 24; i++) {
        const [width, height] = i < 12 ? [390, 844] : [844, 390];
        if (i === 12) { did('Handy drehen, während Finger aufliegen'); await phone(width, height); }
        if (!local) { await chrome.send('Input.synthesizeScrollGesture', { x: 180, y: 180, yDistance: i % 2 ? 200 : -200 }); continue; }
        did('Fünf Finger gleichzeitig auflegen und wischen');
        await chrome.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: spots(width, height) });
        await chrome.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: spots(width, height) });
        await chrome.send('Input.dispatchTouchEvent', { type: i % 3 ? 'touchEnd' : 'touchCancel', touchPoints: [] });
        if (i % 4 === 0) await collect();
      }
      await inspect('nach Mehrfingerbedienung');
    } finally { await chrome.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {}); }
    return 'Hochformat und Querformat';
  }],
  tastatur: ['Nur mit Tastatur', async () => {
    await open(); await key('Tab');
    const { count, hidden, mouse: onlyMouse } = await chrome.evaluate(`(() => {
      document.head.append(Object.assign(document.createElement('style'), { textContent: '*,*::before,*::after{transition:none!important;animation:none!important}' }));
      const label = (el) => (el.innerText || el.getAttribute('aria-label') || el.name || el.tagName).trim().slice(0, 40);
      const look = (el) => { const s = getComputedStyle(el); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor, s.color, s.textDecoration, s.transform].join(); };
      const list = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [tabindex="0"]')].filter((el) => !el.disabled && (${SEEN})(el)).slice(0, 60);
      const hidden = list.filter((el) => { document.activeElement?.blur(); const before = look(el) + (el.parentElement ? look(el.parentElement) : ''); el.focus(); return document.activeElement === el && before === look(el) + (el.parentElement ? look(el.parentElement) : ''); }).map(label);
      const mouse = [...document.querySelectorAll('[onclick], [role=button]')].filter((el) => (${SEEN})(el) && el.tabIndex < 0 && !el.closest('button, a[href]')).map(label);
      document.activeElement?.blur(); return { count: list.length, hidden, mouse }; })()`);
    if (hidden.length) await found('mittel', 'Man sieht nicht, wo die Tastatur gerade ist', `${hidden.length} von ${count} Elementen zeigen den Fokus nicht an.`, { beleg: hidden.slice(0, 12).join('\n'), sicher: false });
    if (onlyMouse.length) await found('mittel', 'Manches geht nur mit der Maus', 'Diese Elemente sind mit der Tastatur nicht erreichbar.', { beleg: onlyMouse.slice(0, 12).join('\n') });
    let same = 0; let last = '';
    for (let i = 0; i < Math.min(count, 40) + 3; i++) {
      await key('Tab');
      const spot = await chrome.evaluate(`(() => { const el = document.activeElement; return !el || el === document.body ? '' : [...document.querySelectorAll('*')].indexOf(el) + ' ' + (el.innerText || el.name || el.tagName).slice(0, 40); })()`);
      same = spot && spot === last ? same + 1 : 0; last = spot;
      if (same >= 3 && count > 2) { await found('hoch', 'Tastaturfalle', 'Die Tabulatortaste kommt aus einem Element nicht mehr heraus.', { beleg: last }); break; }
    }
    await inspect('nach Tastaturbedienung');
    return `${count} Elemente`;
  }],
  grafik: ['Grafikkarte fällt aus', () => withScript(`(() => { const real = HTMLCanvasElement.prototype.getContext; window.__ctGl = new Set(); HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const got = real.call(this, type, ...rest); if (got && /webgl/.test(type)) window.__ctGl.add(got); return got; }; })()`, async () => {
    await open(); await press(3); await sleep(500);
    if (!await chrome.evaluate('__ctGl.size')) return { offen: 'keine WebGL-Grafik gefunden' };
    did('Grafikkontext wegnehmen und zurückgeben'); mute = true;
    try {
      const dead = await chrome.evaluate(`(async () => { const list = [...__ctGl].filter((gl) => !gl.isContextLost()).map((gl) => [gl, gl.getExtension('WEBGL_lose_context')]).filter(([, ext]) => ext);
        list.forEach(([, ext]) => ext.loseContext()); await new Promise((done) => setTimeout(done, 400)); list.forEach(([, ext]) => ext.restoreContext()); await new Promise((done) => setTimeout(done, 900)); return list.filter(([gl]) => gl.isContextLost()).length; })()`);
      await inspect('nach Grafikausfall');
      if (dead) await found('mittel', 'Nach einem Grafikausfall bleibt das Bild schwarz', 'Handys nehmen Seiten im Hintergrund die Grafikkarte weg. Das Spiel holt sie sich danach nicht zurück.');
    } finally { mute = false; events = []; }
  })],
  fremd: ['Fremdes Land, große Schrift', async () => {
    const failed = [await chrome.send('Emulation.setTimezoneOverride', { timezoneId: 'Pacific/Kiritimati' }), await chrome.send('Emulation.setLocaleOverride', { locale: 'ar-EG' })].some(({ error }) => error);
    if (!failed) try { await open(); did('Gerät auf Arabisch und Zeitzone UTC+14 stellen'); await press(); await inspect('in fremder Sprache und Zeitzone'); }
    finally { await chrome.send('Emulation.setTimezoneOverride', { timezoneId: '' }); await chrome.send('Emulation.setLocaleOverride', {}); }
    await size(390, 800); await open();
    if ((await wide(390)).length) return 'große Schrift übersprungen, die Seite ragt schon normal über den Rand';
    await chrome.evaluate(`document.documentElement.style.fontSize = '200%'; 1`); await sleep(200); did('Schriftgröße verdoppeln');
    const names = await wide(390);
    if (names.length) await found('niedrig', 'Große Schrift sprengt das Layout', 'Wer die Schrift vergrößert, muss seitlich scrollen.', { beleg: names.join('\n') });
    if (failed) return { offen: 'nur große Schrift geprüft, dieser Browser kann Sprache und Zeitzone nicht umstellen' };
  }],
};
// Gruppen laufen gleichzeitig in eigenen Browsern. Was Zeit misst, läuft danach allein.
const GROUPS = [['kalender'], ['spielstand', 'tastatur'], ['klicks', 'sturm'], ['server'], ['speicher', 'voll', 'grafik', 'zurueck'], ['tabs', 'dateien', 'controller', 'langsam'], ['laden', 'breiten', 'fenster', 'seiten', 'adressen', 'tueren'], ['formulare', 'ton', 'offline'], ['sprung', 'finger', 'fremd'], ['werbeblocker', 'rechte', 'update', 'regeln'], ['affe'], ['last']];
// Mehr Browser als das überlasten den Rechner, und dann wirkt eine gesunde Seite eingefroren.
const AT_ONCE = Number(process.env.CRASHTEST_BROWSER) || Math.max(2, Math.min(8, Math.floor(availableParallelism() / 2)));
const ALONE = 2;
// Was bei kleinen Änderungen am ehesten kaputtgeht und schnell geprüft ist.
const QUICK = ['laden', 'breiten', 'klicks', 'formulare', 'offline', 'server', 'spielstand', 'seiten', 'tueren', 'sturm', 'tastatur', ...(rules.length ? ['regeln'] : []), 'affe'];

const wanted = opt.nur?.split(',') ?? (opt.schnell ? QUICK : Object.keys(TESTS));
for (const name of wanted) if (!TESTS[name]) stop(`Test „${name}“ gibt es nicht. Vorhanden: ${Object.keys(TESTS).join(', ')}`);

async function work() {
  const save = () => writeFileSync(opt.arbeiter, JSON.stringify({ ...report, blockiert: [...blocked] }));
  const total = () => report.funde.reduce((sum, { mal }) => sum + mal, 0);
  try {
    await boot();
    for (const name of wanted) {
      const [title, run] = TESTS[name];
      phase = name;
      const begin = Date.now();
      const before = total();
      let info = ''; let ergebnis = '';
      try {
        events = []; trail = []; again = new Set(); setting = ''; mute = false; sabotage = null;
        await size(1280, 800);
        const result = await run();
        if (result?.offen) { ergebnis = total() > before ? '' : 'offen'; info = result.offen; } else info = result ?? '';
      } catch (error) {
        if (error instanceof Confirmed) continue;
        if (!(error instanceof Frozen)) { ergebnis = 'offen'; info = `Test selbst gescheitert: ${error.message.split('\n')[0]}`; }
        else { await found('kritisch', crashed ? 'Der Tab stürzt ab' : 'Die Seite friert ein', 'Die Seite hat mindestens 8 Sekunden lang auf nichts reagiert. Der Nutzer kann nur noch den Tab schließen.', { key: `frozen ${name}`, bild: false, abbruch: true }).catch((done) => { if (!(done instanceof Confirmed)) throw done; }); info = 'abgebrochen, weil die Seite nicht mehr reagierte'; }
        await boot();
      }
      report.tests.push({ id: name, name: title, ergebnis: ergebnis || (total() > before ? 'fund' : 'ok'), info });
      if (!opt.suche) console.log(`${title}: ${report.tests.at(-1).ergebnis} (${Math.round((Date.now() - begin) / 1000)} s)`);
      save();
    }
  } finally { save(); await chrome?.close(); }
}

// Startet die Tests in ihren Gruppen und gibt zurück, was die Browser gefunden haben.
async function runGroups(chosen, folder, atOnce, extra = []) {
  const parts = [];
  const start = (names, i) => new Promise((done) => {
    const file = resolve(folder, `arbeiter-${i}.json`);
    parts.push({ names, file });
    const skip = new Set(['nur', 'out', 'arbeiter', 'platz']);
    const pass = Object.entries(opt).filter(([name]) => !skip.has(name)).flatMap(([name, value]) => (value === true ? [`--${name}`] : [`--${name}`, value]));
    spawn(process.execPath, [fileURLToPath(import.meta.url), target, ...pass, '--nur', names.join(), '--out', folder, '--arbeiter', file, '--platz', String(i), ...extra], { stdio: 'inherit', windowsHide: true }).on('close', done);
  });
  const groups = GROUPS.map((group, i) => [group.filter((name) => chosen.includes(name)), i]).filter(([group]) => group.length);
  const together = groups.filter(([, i]) => i < GROUPS.length - ALONE);
  await Promise.all(Array.from({ length: atOnce }, async () => { while (together.length) await start(...together.shift()); }));
  for (const [group, i] of groups.filter(([, i]) => i >= GROUPS.length - ALONE)) await start(group, i);
  return parts.map(({ names, file }) => {
    const part = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { tests: [], werte: [], funde: [], blockiert: [] };
    rmSync(file, { force: true });
    return { names, part };
  });
}

// Löst jeden schweren Fund ein zweites Mal aus, mit weniger Browsern. Was nicht wiederkommt, kann an Zufall oder Überlast gelegen haben.
async function checkAgain() {
  const severe = report.funde.filter(({ schwere, sicher }) => sicher && (schwere === 'kritisch' || schwere === 'hoch'));
  if (!severe.length) return;
  console.log(`\nZweite Prüfung: ${severe.length} schwere Funde`);
  const folder = join(out, 'zweite-pruefung');
  mkdirSync(folder, { recursive: true });
  const parts = await runGroups([...new Set(severe.map(({ test }) => test))], folder, Math.max(1, Math.floor(AT_ONCE / 2)), ['--suche', severe.map(({ test, id }) => `${test}:${id}`).join()]);
  rmSync(folder, { recursive: true, force: true });
  const back = new Set(parts.flatMap(({ part }) => part.funde.map(({ id }) => id)));
  for (const fund of severe) { fund.wiederholt = back.has(fund.id); fund.sicher = fund.wiederholt; }
  const unsure = severe.filter(({ wiederholt }) => !wiederholt);
  // Der erste Versuch brach beim Einfrieren ab. Lief der zweite durch, zählt, was er gefunden hat.
  for (const { test } of unsure.filter(({ abbruch }) => abbruch)) for (const { part } of parts) {
    const full = part.tests.find(({ id }) => id === test);
    if (!full) continue;
    report.tests.find(({ id }) => id === test).info = `erst beim zweiten Versuch durchgelaufen${full.info ? `: ${full.info}` : ''}`;
    for (const fund of part.funde) if (fund.test === test && !report.funde.some(({ id }) => id === fund.id)) report.funde.push(fund);
  }
  console.log(`${severe.length - unsure.length} bestätigt${unsure.length ? `, unsicher:\n${unsure.map(({ titel }) => `  ${titel}`).join('\n')}` : ''}`);
}

async function lead() {
  const results = new Map(); const blockiert = new Set();
  for (const { names, part } of await runGroups(wanted, out, AT_ONCE)) {
    for (const name of names) results.set(name, part.tests.find(({ id }) => id === name) ?? { id: name, name: TESTS[name][0], ergebnis: 'offen', info: 'Browser vorzeitig beendet' });
    for (const fund of part.funde) { const old = report.funde.find(({ id }) => id === fund.id); if (old) old.mal += fund.mal; else report.funde.push(fund); }
    report.werte.push(...part.werte); part.blockiert.forEach((line) => blockiert.add(line));
  }
  report.tests = Object.keys(TESTS).map((name) => results.get(name) ?? { id: name, name: TESTS[name][0], ergebnis: 'offen', info: 'nicht ausgewählt' });
  if (blockiert.size) report.tests.push({ id: 'blockiert', name: 'Schreibende Anfragen', ergebnis: 'offen', info: `absichtlich blockiert: ${[...blockiert].slice(0, 5).join(', ')}` });
  delete report.blockiert;
  await checkAgain();
  const file = join(out, 'ergebnis.json');
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`\n${browser.name}${browser.insteadOf ? `, weil sich ${browser.insteadOf} nicht fernsteuern lässt` : ''}\n${report.funde.length} Funde. Ergebnis: ${resolve(file).replaceAll('\\', '/')}`);
}
await (opt.arbeiter ? work() : lead());
// Alte Wartezeiten hielten den Prozess sonst noch viele Sekunden offen. Vorher muss die Ausgabe draußen sein.
process.stdout.write('', () => process.exit());

#!/usr/bin/env node
// node bericht.mjs <Laufordner>: macht aus ergebnis.json eine einzelne bericht.html und vergleicht mit dem vorigen Lauf.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '');
const load = (folder) => JSON.parse(readFileSync(join(folder, 'ergebnis.json'), 'utf8'));
if (!existsSync(join(dir, 'ergebnis.json'))) { console.error(`bericht: ${dir} enthält keine ergebnis.json`); process.exit(2); }
const run = load(dir);
const COST = { kritisch: 35, hoch: 15, mittel: 6, niedrig: 2 };
for (const fund of run.funde) if (!(fund.schwere in COST)) { console.error(`bericht: „${fund.titel}“ hat die unbekannte Schwere „${fund.schwere}“`); process.exit(2); }

const score = ({ funde }) => {
  const has = (level) => funde.some(({ schwere }) => schwere === level);
  return Math.max(0, Math.min(100 - funde.reduce((sum, { schwere }) => sum + COST[schwere], 0), has('kritisch') ? 49 : has('hoch') ? 79 : 100));
};
const note = score(run);
const ran = run.tests.filter(({ ergebnis }) => ergebnis !== 'offen');
const verdict = !ran.length ? 'Nicht getestet' : run.schnell && note >= 90 ? 'Schnelltest bestanden' : note >= 90 ? 'Bestanden' : note >= 70 ? 'Angeschlagen' : note >= 40 ? 'Schwer beschädigt' : 'Totalschaden';

const number = Number(/^lauf-(\d+)$/.exec(basename(dir))?.[1] ?? 0);
const older = number > 1 && join(dirname(dir), `lauf-${number - 1}`);
let before = older && existsSync(join(older, 'ergebnis.json')) ? load(older) : null;
if (before?.ziel !== run.ziel || before?.browser !== run.browser) before = null;
const now = new Set(run.funde.map(({ id }) => id));
const fixed = before?.funde.filter(({ id, test }) => !now.has(id) && ran.some((entry) => entry.id === test)) ?? [];

const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const picture = (name) => { const file = name && join(dir, basename(name)); return file && existsSync(file) ? `data:image/${/png$/.test(file) ? 'png' : 'jpeg'};base64,${readFileSync(file, 'base64')}` : ''; };
const funde = Object.keys(COST).flatMap((level) => run.funde.filter(({ schwere }) => schwere === level));
const count = (level) => funde.filter(({ schwere }) => schwere === level).length;

const item = (fund, i) => `<article class="fund ${fund.schwere}"><header><span class="stufe">${fund.schwere}</span><h3>${esc(fund.titel)}</h3>
<p class="info">${fund.sicher === false ? (fund.wiederholt === false ? 'Unsicher: Beim zweiten Versuch trat es nicht wieder auf. ' : 'Verdacht, noch nicht bestätigt. ') : fund.wiederholt ? 'Beim zweiten Versuch bestätigt. ' : ''}${fund.mal > 1 ? `${fund.mal}-mal aufgetreten. ` : ''}${before && !before.funde.some(({ id }) => id === fund.id) ? 'Neu seit dem letzten Lauf.' : ''}</p></header>
<div class="text"><p class="was">${esc(fund.passiert)}</p>
<div class="paar"><section><h4>So passiert es</h4><ol>${(fund.schritte ?? []).map((step) => `<li>${esc(step)}</li>`).join('')}</ol></section>
<section class="fix"><h4>So wird es behoben</h4>${fund.ursache ? `<p>${esc(fund.ursache)}</p>` : ''}<p>${esc(fund.fix || 'Noch keine Lösung eingetragen.')}</p>${fund.datei ? `<code>${esc(fund.datei)}</code>` : ''}</section></div>
${fund.beleg ? `<details><summary>Beleg</summary><pre>${esc(fund.beleg)}</pre></details>` : ''}
${picture(fund.bild) ? `<details${i === 0 ? ' open' : ''}><summary>Bild vom Moment des Fehlers</summary><img src="${picture(fund.bild)}" alt="Bildschirm beim Fehler: ${esc(fund.titel)}"></details>` : ''}</div></article>`;

const RESULT = { ok: 'hält', fund: 'Schaden', offen: 'offen' };
const hier = import.meta.dirname;
const logo = readFileSync(join(hier, '../media/logo.svg'), 'utf8').trim();
const html = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Crashtest ${note} von 100</title><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(logo)}">
<style>
:root{--wand:#e4e7ea;--hell:#f5f6f7;--schwarz:#16090b;--blut:#a90d17;--geronnen:#4a070d;--grau:#5a5457;font:17px/1.5 Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif;color:var(--schwarz);background:var(--wand)}
*{box-sizing:border-box;margin:0}body{overflow-x:clip}h1,h2,h3{line-height:1.05;text-wrap:balance}a{color:inherit}
.rand{max-width:1240px;margin:auto;padding:0 clamp(18px,4vw,48px)}
.halle{position:relative;overflow:clip;min-height:min(94svh,860px);display:grid;grid-template-rows:auto 1fr auto}
.kopf{position:relative;z-index:2;display:flex;flex-wrap:wrap;gap:4px 28px;align-items:center;justify-content:space-between;padding-block:18px;overflow-wrap:anywhere}.kopf b{display:flex;align-items:center;gap:10px;font-size:21px}.kopf svg{width:38px;height:38px}
.bahn{display:flex;align-items:center;container-type:inline-size}.bahn .rand{width:100%}
.zahl{display:block;width:fit-content;font-size:min(${note === 100 ? 40 : 52}cqw,62svh,600px);font-weight:700;line-height:.86;color:var(${note === 100 ? '--schwarz' : '--blut'})}.nass .zahl{color:transparent}
.blut{position:absolute;inset:0;z-index:1;width:100%;height:100%;pointer-events:none}.halle:not(.nass) .blut{display:none}
.fuss{background:var(--schwarz);color:var(--hell);padding:22px 60px;margin-inline:-60px}.fuss .rand{position:relative;z-index:2;display:flex;flex-wrap:wrap;gap:10px 40px;align-items:baseline;justify-content:space-between}
h1{font-size:clamp(34px,5.4vw,72px)}.zahlen{display:flex;flex-wrap:wrap;gap:4px 26px;font-size:19px}.zahlen b{font-size:26px}
main>section{padding-block:clamp(48px,7vw,96px) 0}h2{font-size:clamp(28px,3.6vw,46px);margin-bottom:26px}
.fund{display:grid;grid-template-columns:minmax(230px,1fr) 2.2fr;gap:18px 44px;padding:30px 0 34px;border-top:3px solid var(--schwarz)}.fund>*{min-width:0}
.stufe{display:inline-block;background:var(--schwarz);color:var(--hell);padding:3px 11px 2px;margin-bottom:12px}.kritisch .stufe{background:var(--blut);color:#fff}.hoch .stufe{background:var(--geronnen)}.mittel .stufe,.niedrig .stufe{background:none;color:var(--blut);outline:2px solid;outline-offset:-2px}.niedrig .stufe{color:var(--grau)}
h3{font-size:25px;overflow-wrap:anywhere}.info{color:var(--grau);margin-top:8px}.was{font-size:20px;max-width:62ch}
.paar{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin:20px 0 14px}.paar section{min-width:0;overflow-wrap:anywhere}h4{font-size:17px;margin-bottom:6px}ol{padding-left:22px}.fix{background:var(--hell);padding:16px 18px}.fix p+p,.fix code{margin-top:8px}
code,pre{font:14px/1.5 Consolas,ui-monospace,monospace}code{display:block;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--schwarz);color:var(--hell);padding:16px;margin-top:8px}
summary{cursor:pointer;padding:9px 0;font-weight:700;width:fit-content}summary:hover{text-decoration:underline;text-underline-offset:4px}:focus-visible{outline:3px solid var(--schwarz);outline-offset:3px}
img{display:block;max-width:100%;max-height:520px;border:3px solid var(--schwarz);margin-top:6px}
table{width:100%;border-collapse:collapse}td,th{text-align:left;font-weight:400;padding:13px 16px 13px 0;border-top:1px solid #aeb3b8;vertical-align:top}th{width:30%;font-weight:700;hyphens:auto}td:nth-child(3){overflow-wrap:anywhere}td:nth-child(2){width:120px}.fundzeile td:nth-child(2){color:var(--blut);font-weight:700}.offenzeile{color:var(--grau)}
.werte{display:flex;flex-wrap:wrap;gap:22px 52px;margin-top:40px}.werte div{display:flex;flex-direction:column-reverse}.werte dd{margin:0;font-size:32px;font-weight:700;line-height:1.1}
.weg li{padding:6px 0}footer.rand{margin-top:clamp(56px,8vw,110px);border-top:3px solid var(--schwarz);padding-block:22px 40px;color:var(--grau)}
@media(max-width:760px){.fund,.paar{grid-template-columns:1fr}.halle{min-height:78svh}.zahl{font-size:min(${note === 100 ? 50 : 76}cqw,50svh)}th{width:36%}td,th{padding-right:12px}td:nth-child(2){width:74px}h3{font-size:22px}}
@media print{.halle{min-height:460px}.blut{display:none}.nass .zahl{color:var(--blut)}}
</style>
<header class="halle"><div class="rand kopf" style="width:100%"><b>${logo.replace('<svg ', '<svg aria-hidden="true" ')}Crashtest</b><span>${esc(run.ziel)}</span>${run.browser ? `<span>${esc(run.browser)}</span>` : ''}<time datetime="${esc(run.datum)}">${new Date(run.datum).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })}</time></div>
<div class="bahn"><div class="rand"><strong class="zahl" role="img" aria-label="${note} von 100 Punkten">${note}</strong></div></div>
<div class="fuss"><div class="rand"><h1>${verdict}</h1><p class="zahlen">${Object.keys(COST).map((level) => `<span><b>${count(level)}</b> ${level}</span>`).join('')}${run.schnell ? `<span>Schnelltest, <b>${ran.length}</b> von ${run.tests.length} Prüfungen</span>` : ''}${before && !before.schnell === !run.schnell ? `<span>letzter Lauf <b>${score(before)}</b></span>` : ''}</p></div></div><canvas class="blut" aria-hidden="true"></canvas></header>
<main class="rand">
<section><h2>${funde.length ? 'Schäden' : 'Keine Schäden gefunden'}</h2>${funde.map(item).join('') || `<p class="was">${ran.length} Prüfungen liefen durch, ohne dass etwas nachgab.</p>`}</section>
${fixed.length ? `<section><h2>Seit dem letzten Lauf behoben</h2><ul class="weg">${fixed.map(({ titel }) => `<li>${esc(titel)}</li>`).join('')}</ul></section>` : ''}
<section><h2>Was geprüft wurde</h2><table><tbody>${run.tests.map((test) => `<tr class="${test.ergebnis}zeile"><th scope="row">${esc(test.name)}</th><td>${RESULT[test.ergebnis] ?? esc(test.ergebnis)}</td><td>${esc(test.info)}</td></tr>`).join('')}</tbody></table>
${run.werte?.length ? `<dl class="werte">${run.werte.map(({ name, wert }) => `<div><dt>${esc(name)}</dt><dd>${esc(wert)}</dd></div>`).join('')}</dl>` : ''}</section></main>
<footer class="rand">Punkteabzug je Fund: kritisch 35, hoch 15, mittel 6, niedrig 2. Mit einem kritischen Fund höchstens 49, mit einem hohen höchstens 79.${run.seed ? ` Zufallsfolge ${esc(run.seed)}.` : ''}</footer>
<script>
const schaden = ${(100 - note) / 100};
${readFileSync(join(hier, 'blut.js'), 'utf8')}</script></html>`;
const file = join(dir, 'bericht.html');
writeFileSync(file, html);
console.log(`${note}/100, ${verdict}. ${funde.filter(({ fix }) => !fix).length} Funde ohne Lösung. ${file.replaceAll('\\', '/')}`);

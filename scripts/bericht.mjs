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
const verdict = !ran.length ? 'Nicht getestet' : note >= 90 ? 'Bestanden' : note >= 70 ? 'Angeschlagen' : note >= 40 ? 'Schwer beschädigt' : 'Totalschaden';

const number = Number(/^lauf-(\d+)$/.exec(basename(dir))?.[1] ?? 0);
const older = number > 1 && join(dirname(dir), `lauf-${number - 1}`);
let before = older && existsSync(join(older, 'ergebnis.json')) ? load(older) : null;
if (before?.ziel !== run.ziel) before = null;
const now = new Set(run.funde.map(({ id }) => id));
const fixed = before?.funde.filter(({ id, test }) => !now.has(id) && ran.some((entry) => entry.id === test)) ?? [];

const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const picture = (name) => { const file = name && join(dir, basename(name)); return file && existsSync(file) ? `data:image/${/png$/.test(file) ? 'png' : 'jpeg'};base64,${readFileSync(file, 'base64')}` : ''; };
const funde = Object.keys(COST).flatMap((level) => run.funde.filter(({ schwere }) => schwere === level));
const count = (level) => funde.filter(({ schwere }) => schwere === level).length;

const item = (fund, i) => `<article class="fund ${fund.schwere}"><header><span class="stufe">${fund.schwere}</span><h3>${esc(fund.titel)}</h3>
<p class="info">${fund.sicher === false ? 'Verdacht, noch nicht bestätigt. ' : ''}${fund.mal > 1 ? `${fund.mal}-mal aufgetreten. ` : ''}${before && !before.funde.some(({ id }) => id === fund.id) ? 'Neu seit dem letzten Lauf.' : ''}</p></header>
<div class="text"><p class="was">${esc(fund.passiert)}</p>
<div class="paar"><section><h4>So passiert es</h4><ol>${(fund.schritte ?? []).map((step) => `<li>${esc(step)}</li>`).join('')}</ol></section>
<section class="fix"><h4>So wird es behoben</h4>${fund.ursache ? `<p>${esc(fund.ursache)}</p>` : ''}<p>${esc(fund.fix || 'Noch keine Lösung eingetragen.')}</p>${fund.datei ? `<code>${esc(fund.datei)}</code>` : ''}</section></div>
${fund.beleg ? `<details><summary>Beleg</summary><pre>${esc(fund.beleg)}</pre></details>` : ''}
${picture(fund.bild) ? `<details${i === 0 ? ' open' : ''}><summary>Bild vom Moment des Fehlers</summary><img src="${picture(fund.bild)}" alt="Bildschirm beim Fehler: ${esc(fund.titel)}"></details>` : ''}</div></article>`;

const RESULT = { ok: 'hält', fund: 'Schaden', offen: 'offen' };
const SLICES = 18;
const html = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Crashtest ${note} von 100</title>
<style>
:root{--beton:#dcddd8;--hell:#eeeeea;--schwarz:#121212;--gelb:#ffd400;--rot:#d92b0b;--grau:#55574f;font:17px/1.5 Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif;color:var(--schwarz);background:var(--beton)}
*{box-sizing:border-box;margin:0}body{overflow-x:clip}h1,h2,h3{line-height:1.05;text-wrap:balance}a{color:inherit}
.rand{max-width:1240px;margin:auto;padding:0 clamp(18px,4vw,48px)}
.halle{position:relative;overflow:clip;background:var(--gelb);min-height:min(92svh,820px);display:grid;grid-template-rows:auto 1fr auto}
.kopf{display:flex;flex-wrap:wrap;gap:4px 28px;justify-content:space-between;padding-block:20px;overflow-wrap:anywhere}
.bahn{position:relative;display:flex;align-items:center;container-type:inline-size}
.wand{position:absolute;top:0;bottom:0;right:0;width:clamp(44px,13cqw,170px);background:repeating-linear-gradient(135deg,var(--schwarz) 0 34px,#2b2b2b 34px 68px)}
.zahl{position:absolute;right:clamp(44px,13cqw,170px);width:var(--b);height:1em;font-size:min(${note === 100 ? 44 : 56}cqw,60svh,560px);--b:${String(note).length * 0.56}em;font-weight:700;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.zahl i{position:absolute;inset:0;font-style:normal;white-space:nowrap;text-align:right;clip-path:inset(-5% calc(100% - (var(--i) + 1.04)*100%/${SLICES}) -5% calc(var(--i)*100%/${SLICES}));transform:translate(var(--x),var(--y)) rotate(var(--r))}
.fuss{position:relative;background:var(--schwarz);color:var(--hell);padding-block:22px}.fuss .rand{display:flex;flex-wrap:wrap;gap:10px 40px;align-items:baseline;justify-content:space-between}
h1{font-size:clamp(34px,5.4vw,72px)}.zahlen{display:flex;flex-wrap:wrap;gap:4px 26px;font-size:19px}.zahlen b{color:var(--gelb)}
canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
main>section{padding-block:clamp(48px,7vw,96px) 0}h2{font-size:clamp(28px,3.6vw,46px);margin-bottom:26px}
.fund{display:grid;grid-template-columns:minmax(230px,1fr) 2.2fr;gap:18px 44px;padding:30px 0 34px;border-top:3px solid var(--schwarz)}.fund>*{min-width:0}
.stufe{display:inline-block;background:var(--schwarz);color:var(--hell);padding:3px 11px 2px;margin-bottom:12px}.kritisch .stufe{background:var(--rot);color:#fff}.hoch .stufe{background:var(--gelb);color:var(--schwarz)}.niedrig .stufe{background:none;color:inherit;outline:2px solid var(--schwarz);outline-offset:-2px}
h3{font-size:25px;overflow-wrap:anywhere}.info{color:var(--grau);margin-top:8px}.was{font-size:20px;max-width:62ch}
.paar{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin:20px 0 14px}.paar section{min-width:0;overflow-wrap:anywhere}h4{font-size:17px;margin-bottom:6px}ol{padding-left:22px}.fix{background:var(--hell);padding:16px 18px}.fix p+p,.fix code{margin-top:8px}
code,pre{font:14px/1.5 Consolas,ui-monospace,monospace}code{display:block;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--schwarz);color:var(--hell);padding:16px;margin-top:8px}
summary{cursor:pointer;padding:9px 0;font-weight:700;width:fit-content}summary:hover{text-decoration:underline;text-underline-offset:4px}:focus-visible{outline:3px solid var(--schwarz);outline-offset:3px}
img{display:block;max-width:100%;max-height:520px;border:3px solid var(--schwarz);margin-top:6px}
table{width:100%;border-collapse:collapse}td,th{text-align:left;font-weight:400;padding:13px 16px 13px 0;border-top:1px solid #a9aba3;vertical-align:top}th{width:30%;font-weight:700;hyphens:auto}td:nth-child(3){overflow-wrap:anywhere}td:nth-child(2){width:120px}.fundzeile td:nth-child(2){color:var(--rot);font-weight:700}.offenzeile{color:var(--grau)}
.werte{display:flex;flex-wrap:wrap;gap:22px 52px;margin-top:40px}.werte div{display:flex;flex-direction:column-reverse}.werte dd{margin:0;font-size:32px;font-weight:700;line-height:1.1}
.weg li{padding:6px 0}footer.rand{margin-top:clamp(56px,8vw,110px);border-top:3px solid var(--schwarz);padding-block:22px 40px;color:var(--grau)}
@media(max-width:760px){.fund,.paar{grid-template-columns:1fr}.halle{min-height:78svh}.zahl{font-size:min(${note === 100 ? 46 : 68}cqw,50svh)}th{width:36%}td,th{padding-right:12px}td:nth-child(2){width:74px}h3{font-size:22px}}
@media print{.halle{min-height:460px}}
</style>
<header class="halle"><div class="rand kopf" style="width:100%"><b>Crashtest</b><span>${esc(run.ziel)}</span><time datetime="${esc(run.datum)}">${new Date(run.datum).toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })}</time></div>
<div class="bahn"><div class="wand"></div><div class="zahl" role="img" aria-label="${note} von 100 Punkten">${Array.from({ length: SLICES }, (_, i) => `<i style="--i:${i}" aria-hidden="true">${note}</i>`).join('')}</div></div>
<div class="fuss"><div class="rand"><h1>${verdict}</h1><p class="zahlen">${Object.keys(COST).map((level) => `<span><b>${count(level)}</b> ${level}</span>`).join('')}${before ? `<span>letzter Lauf <b>${score(before)}</b></span>` : ''}</p></div></div><canvas aria-hidden="true"></canvas></header>
<main class="rand">
<section><h2>${funde.length ? 'Schäden' : 'Keine Schäden gefunden'}</h2>${funde.map(item).join('') || `<p class="was">${ran.length} Prüfungen liefen durch, ohne dass etwas nachgab.</p>`}</section>
${fixed.length ? `<section><h2>Seit dem letzten Lauf behoben</h2><ul class="weg">${fixed.map(({ titel }) => `<li>${esc(titel)}</li>`).join('')}</ul></section>` : ''}
<section><h2>Was geprüft wurde</h2><table><tbody>${run.tests.map((test) => `<tr class="${test.ergebnis}zeile"><th scope="row">${esc(test.name)}</th><td>${RESULT[test.ergebnis] ?? esc(test.ergebnis)}</td><td>${esc(test.info)}</td></tr>`).join('')}</tbody></table>
${run.werte?.length ? `<dl class="werte">${run.werte.map(({ name, wert }) => `<div><dt>${esc(name)}</dt><dd>${esc(wert)}</dd></div>`).join('')}</dl>` : ''}</section></main>
<footer class="rand">Punkteabzug je Fund: kritisch 35, hoch 15, mittel 6, niedrig 2. Mit einem kritischen Fund höchstens 49, mit einem hohen höchstens 79.${run.seed ? ` Zufallsfolge ${esc(run.seed)}.` : ''}</footer>
<script>
const schaden = ${(100 - note) / 100}, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const zahl = document.querySelector('.zahl'), teile = [...zahl.children];
let s = 7; const z = () => (s = s * 16807 % 2147483647) / 2147483647 - .5;
// Knautschzone: Streifen nahe der Wand werden stärker geschoben, verdreht und versetzt.
teile.forEach((el, i) => { const nah = ((i + 1) / ${SLICES}) ** 2.2 * schaden; el.style.setProperty('--x', -nah * .16 + 'em'); el.style.setProperty('--y', z() * nah * .34 + 'em'); el.style.setProperty('--r', z() * nah * 26 + 'deg'); });
if (!still) {
  const T = 520, hart = .35 + schaden;
  zahl.animate([{ transform: 'translateX(-130vw) skewX(-14deg)' }, { transform: 'none' }], { duration: T, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'backwards' });
  teile.forEach((el, i) => { const n = (i + 1) / ${SLICES}, ende = getComputedStyle(el).transform;
    el.animate([{ transform: 'none' }, { transform: 'translate(' + n * hart * .22 + 'em,' + z() * n * hart * .5 + 'em) scaleX(.7) rotate(' + z() * n * hart * 40 + 'deg)', offset: .12 }, { transform: 'translate(' + -n * hart * .3 + 'em,' + z() * n * hart * .3 + 'em)', offset: .34 }, { transform: ende }], { duration: 900, delay: T, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'backwards' }); });
  document.querySelector('.bahn').animate([0, 22, -16, 9, -5, 0].map((x, i) => ({ transform: 'translate(' + x * hart + 'px,' + (i % 2 ? 9 : -7) * hart * (x ? 1 : 0) + 'px)' })), { duration: 420, delay: T });
  document.querySelector('h1').animate([{ transform: 'translateY(140%)' }, { transform: 'translateY(-12%)', offset: .7 }, { transform: 'none' }], { duration: 480, delay: T + 120, easing: 'ease-out', fill: 'backwards' });
  const c = document.querySelector('canvas'), g = c.getContext('2d'), box = c.getBoundingClientRect(), wand = document.querySelector('.wand').getBoundingClientRect(), mitte = zahl.getBoundingClientRect();
  c.width = box.width; c.height = box.height;
  const splitter = Array.from({ length: Math.round(30 + 170 * schaden) }, () => ({ x: wand.left, y: mitte.top + mitte.height * (z() + .5), vx: -Math.random() * 1500 * hart - 60, vy: (Math.random() - .62) * 1300 * hart, r: Math.random() * 6, w: (Math.random() - .5) * 24, g: 4 + Math.random() * 20 }));
  let vor;
  setTimeout(() => requestAnimationFrame(function bild(t) { const dt = Math.min(.033, (t - (vor ?? t)) / 1000); vor = t; g.clearRect(0, 0, c.width, c.height); let da = 0;
    for (const p of splitter) { p.vy += 2300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt; if (p.y > c.height + 40) continue; da++; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = '#121212'; g.beginPath(); g.moveTo(-p.g / 2, p.g / 3); g.lineTo(p.g / 2, p.g / 5); g.lineTo(0, -p.g / 2); g.fill(); g.restore(); }
    if (da) requestAnimationFrame(bild); }), T);
}
</script></html>`;
const file = join(dir, 'bericht.html');
writeFileSync(file, html);
console.log(`${note}/100, ${verdict}. ${funde.filter(({ fix }) => !fix).length} Funde ohne Lösung. ${file.replaceAll('\\', '/')}`);

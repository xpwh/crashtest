// Läuft im Bericht: Filter, Kopieren, Bilder vergrößern und alles, was sich unterhalb der Punktzahl bewegt.
{
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const alle = (auswahl, in_ = document) => [...in_.querySelectorAll(auswahl)];
  const eins = (auswahl) => document.querySelector(auswahl);

  // Filter: eine Schwere oder eine Prüfung, nie beides. So ist die Liste nie leer.
  const funde = alle('.fund');
  const zeigen = (art, wert, name) => {
    for (const fund of funde) fund.hidden = !!wert && !fund.dataset[art].split(' ').includes(wert);
    for (const gruppe of alle('.gruppe')) gruppe.hidden = !gruppe.querySelector('.fund:not([hidden])');
    for (const knopf of alle('[aria-pressed]')) knopf.ariaPressed = String((knopf.dataset[art] ?? null) === wert);
    const da = funde.filter((fund) => !fund.hidden);
    eins('.stand').textContent = wert ? `${da.length} von ${funde.length}: ${name}` : '';
    eins('.weg').hidden = !wert;
    if (da.length === 1) da[0].open = true;
    if (!still) da.slice(0, 14).forEach((fund, i) => fund.animate([{ transform: 'translateX(70px)', opacity: 0 }, { transform: 'translateX(-9px)', opacity: 1, offset: 0.7 }, { transform: 'none' }], { duration: 380, delay: i * 28, easing: 'ease-out', fill: 'backwards' }));
  };
  const zurListe = () => eins('#schaeden')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  for (const knopf of alle('[data-stufe]:not(.fund), button[data-test]')) knopf.addEventListener('click', (ereignis) => {
    ereignis.preventDefault();
    const art = 'test' in knopf.dataset ? 'test' : 'stufe';
    if (art === 'test' && knopf.ariaPressed === 'true') return zeigen('stufe', '');
    zeigen(art, knopf.dataset[art], knopf.dataset.name);
    if (!knopf.closest('.filter')) zurListe();
  });
  const oeffnen = () => { const fund = location.hash.startsWith('#fund-') && document.getElementById(location.hash.slice(1)); if (fund) { zeigen('stufe', ''); fund.open = true; fund.scrollIntoView(); } };
  addEventListener('hashchange', oeffnen); oeffnen();

  const kopieren = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const feld = Object.assign(document.createElement('textarea'), { value: text }); document.body.append(feld); feld.select();
      const ok = document.execCommand('copy'); feld.remove(); return ok;
    }
  };
  for (const knopf of alle('[data-kopie]')) knopf.addEventListener('click', async () => {
    const name = knopf.textContent, ok = await kopieren(AUFTRAG.kopf + (knopf.dataset.kopie ? AUFTRAG.funde[knopf.dataset.kopie] : Object.values(AUFTRAG.funde).join('\n\n')));
    knopf.textContent = ok ? 'Kopiert, jetzt in Claude einfügen' : 'Kopieren ging nicht'; setTimeout(() => { knopf.textContent = name; }, 2200);
  });

  const gross = eins('dialog');
  for (const foto of alle('.foto')) foto.addEventListener('click', () => {
    const bild = foto.querySelector('img'); Object.assign(gross.querySelector('img'), { src: bild.src, alt: bild.alt }); gross.showModal();
    if (!still) gross.animate([{ transform: 'scale(.3) rotate(-7deg)' }, { transform: 'scale(1.05) rotate(1deg)', offset: 0.65 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
  });
  gross.addEventListener('click', () => gross.close());

  let vorher = [];
  addEventListener('beforeprint', () => { document.getAnimations().forEach((lauf) => lauf.finish()); vorher = funde.filter((fund) => !fund.open); vorher.forEach((fund) => { fund.open = true; }); });
  addEventListener('afterprint', () => vorher.forEach((fund) => { fund.open = false; }));

  if (!still) {
    // Jede Bewegung wartet angehalten auf ihrem ersten Bild, bis ihr Abschnitt zu sehen ist.
    const auftritt = (feld, bauen) => {
      if (!feld) return;
      const teile = bauen().map((lauf) => { lauf.pause(); return lauf; });
      new IntersectionObserver(([sicht], waechter) => { if (sicht.isIntersecting) { teile.forEach((lauf) => lauf.play()); waechter.disconnect(); } }, { rootMargin: '0px 0px -22% 0px' }).observe(feld);
    };
    auftritt(eins('.klecks')?.closest('.wand'), () => alle('.wand .klecks').flatMap((klecks, i) => {
      const delay = 55 * i ** 0.9, seite = i % 2 ? 1 : -1;
      return [
        klecks.animate([{ transform: `translate(${seite * 260}px, -340px) scale(.25, .7) rotate(${seite * 50}deg)`, opacity: 0 }, { transform: 'scale(1.75, 1.2)', opacity: 1, offset: 0.42 }, { transform: 'scale(.8, 1.12)', offset: 0.62 }, { transform: 'scale(1.09, .95)', offset: 0.8 }, { transform: 'none' }], { duration: 620, delay, easing: 'ease-in', fill: 'backwards' }),
        klecks.parentElement.animate([{ transform: 'none' }, { transform: `translate(${seite * -7}px, 9px) rotate(${seite * -1.6}deg)` }, { transform: `translate(${seite * 4}px, -4px)` }, { transform: 'none' }], { duration: 300, delay: delay + 250 }),
      ];
    }));
    for (const feld of alle('.rinnen')) auftritt(feld, () => alle('.fall svg', feld).map((svg, i) => svg.animate([{ translate: '0 -100%' }, { translate: '0 5%', offset: 0.72, easing: 'ease-in-out' }, { translate: '0 -2%', offset: 0.88 }, { translate: '0 0' }], { duration: 1500, delay: i * 160, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'backwards' })));
    auftritt(eins('.werte'), () => alle('.skala i').map((balken, i) => balken.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1.08)', offset: 0.7 }, { transform: 'none' }], { duration: 700, delay: i * 70, easing: 'ease-out', fill: 'backwards' })));
    for (const fund of funde) fund.addEventListener('toggle', () => { if (fund.open) fund.querySelectorAll('.innen > div').forEach((teil, i) => teil.animate([{ transform: 'translateY(-34px)', opacity: 0 }, { transform: 'translateY(7px)', opacity: 1, offset: 0.65 }, { transform: 'none' }], { duration: 360, delay: i * 70, easing: 'ease-out', fill: 'backwards' })); });
  }

  // Die Blutspur läuft mit dem Scrollen nach unten. Eine Feder zieht den Tropfen hinterher.
  const spur = eins('.spur');
  if (spur) {
    const faden = spur.querySelector('i'), kopf = spur.querySelector('svg');
    let ort = 0, tempo = 0, laeuft = false;
    const setzen = () => { faden.style.transform = `scaleY(${Math.max(0, ort) / spur.offsetHeight})`; kopf.style.transform = `translateY(${ort}px) scaleY(${1 + Math.min(0.9, Math.abs(tempo) / 45)})`; };
    const ziel = () => Math.max(0, Math.min(spur.offsetHeight, innerHeight * 0.62 - spur.getBoundingClientRect().top));
    const schritt = () => {
      const weg = ziel() - ort; tempo = (tempo + weg * 0.045) * 0.76; ort += tempo; setzen();
      laeuft = Math.abs(weg) > 0.4 || Math.abs(tempo) > 0.1; if (laeuft) requestAnimationFrame(schritt);
    };
    const los = () => { if (still) { ort = spur.offsetHeight; setzen(); } else if (!laeuft) { laeuft = true; requestAnimationFrame(schritt); } };
    addEventListener('scroll', los, { passive: true }); new ResizeObserver(los).observe(spur);
  }
}

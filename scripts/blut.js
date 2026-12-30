// Läuft im Bericht: Die Punktzahl klatscht als Blut an die Wand. `schaden` (0 bis 1) bestimmt Spritzer und Rinnsale, bei 0 bleibt alles sauber.
{
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const halle = document.querySelector('.halle'), zahl = document.querySelector('.zahl'), leinwand = document.querySelector('.blut');
  const TREFFER = 0.3, DAUER = 7;
  const gl = schaden > 0 && leinwand.getContext('webgl2', { antialias: false });
  if (gl && gl.getExtension('EXT_color_buffer_float')) {
    const KOPF = '#version 300 es\nprecision highp float; in vec2 u; out vec4 o; uniform sampler2D a, b; uniform vec2 d;';
    const programm = (bild) => {
      const p = gl.createProgram();
      for (const [art, text] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; out vec2 u; void main() { u = p * .5 + .5; gl_Position = vec4(p, 0, 1); }'], [gl.FRAGMENT_SHADER, KOPF + bild]]) { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'b'), 1);
      return { p, d: gl.getUniformLocation(p, 'd') };
    };
    const weich = programm('void main() { float n = 0., r = 0.; for (int i = -12; i <= 12; i++) { float x = float(i) / 6., g = exp(-.5 * x * x); r += g * texture(a, u + d * x).r; n += g; } o = vec4(r / n); }');
    // Aus der weichen Maske wird eine Wölbung, daraus Glanz, Tiefe und Schatten.
    const nass = programm(`float hoch(vec2 p) { return texture(a, p).r * .42 + texture(b, p).r * 1.15; }
      void main() {
        float rand = texture(a, u).r, w = fwidth(rand) + .02, da = smoothstep(.5 - w, .5 + w, rand);
        vec2 e = d * 1.6; vec2 g = vec2(hoch(u + vec2(e.x, 0)) - hoch(u - vec2(e.x, 0)), hoch(u + vec2(0, e.y)) - hoch(u - vec2(0, e.y)));
        vec3 n = normalize(vec3(-g * 7., 1)); float dick = texture(b, u).r;
        vec3 farbe = mix(vec3(.80, .015, .045), vec3(.53, .0, .022), smoothstep(.15, .95, dick));
        farbe *= .62 + .6 * max(0., dot(n, normalize(vec3(-.45, .75, .6))));
        vec3 r = reflect(vec3(0, 0, -1), n);
        float fenster = smoothstep(.44, .52, r.y) * smoothstep(.84, .76, r.y) * smoothstep(-.7, -.6, r.x) * smoothstep(.3, .2, r.x);
        farbe += vec3(1., .93, .9) * fenster * .72 + vec3(1., .16, .14) * pow(1. - n.z, 2.) * smoothstep(.1, -.6, r.y) * .5;
        float schatten = smoothstep(.12, .8, texture(b, u + d * vec2(-5., 9.)).r) * .3 * (1. - da);
        o = vec4(farbe * da, da + schatten); }`);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const maske = document.createElement('canvas'), form = document.createElement('canvas'), m = maske.getContext('2d'), f = form.getContext('2d', { willReadFrequently: true });
    const flaeche = () => { const bild = gl.createTexture(), puffer = gl.createFramebuffer(); return { bild, puffer }; };
    const quelle = flaeche(), fein1 = flaeche(), fein = flaeche(), grob1 = flaeche(), grob = flaeche();
    let W, H, k, e, mx, my, tropfen, rinnsale;

    const bauen = () => {
      const box = halle.getBoundingClientRect(), leiste = halle.querySelector('.fuss').offsetTop, z = zahl.getBoundingClientRect(), stil = getComputedStyle(zahl);
      W = box.width; H = box.height; k = Math.min(devicePixelRatio, 2, 1900 / W); e = parseFloat(stil.fontSize);
      for (const c of [leinwand, maske, form]) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
      const w = leinwand.width, h = leinwand.height;
      for (const [ziel, teil] of [[quelle, 0], [fein1, 1], [fein, 1], [grob1, 3], [grob, 3]]) {
        gl.bindTexture(gl.TEXTURE_2D, ziel.bild); for (const [name, wert] of [['MIN_FILTER', gl.LINEAR], ['MAG_FILTER', gl.LINEAR], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + name], wert);
        if (!teil) continue;
        ziel.w = Math.ceil(w / teil); ziel.h = Math.ceil(h / teil);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, ziel.w, ziel.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, ziel.puffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ziel.bild, 0);
      }
      // Ziffern weichzeichnen und neu beschneiden: Ecken laufen rund, Kanten werden leicht wellig.
      const text = zahl.textContent; f.font = `${stil.fontWeight} ${e * k}px ${stil.fontFamily}`; f.fillStyle = '#fff'; f.filter = `blur(${e * k * 0.016}px)`;
      const mass = f.measureText(text), links = (z.left - box.left) * k, mitte = (z.top - box.top + z.height / 2) * k;
      f.fillText(text, links + mass.actualBoundingBoxLeft, mitte + (mass.actualBoundingBoxAscent - mass.actualBoundingBoxDescent) / 2);
      mx = links / k + mass.width / k / 2; my = mitte / k;
      const pixel = f.getImageData(0, 0, w, h), unten = new Map(), v = 1 / (e * k);
      for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (pixel.data[i]) {
        const da = pixel.data[i] > 118 + 26 * schaden * (Math.sin(x * v * 17 + y * v * 7) + Math.sin(y * v * 21 - x * v * 11));
        pixel.data[i] = da ? 255 : 0; if (da) unten.set(x, y);
      }
      f.putImageData(pixel, 0, 0);

      let s = 11; const z01 = () => (s = s * 16807 % 2147483647) / 2147483647;
      const breit = mass.width / k, spalten = [...unten.keys()].filter((x) => unten.get(x) / k > my + e * 0.15);
      tropfen = Array.from({ length: Math.round(16 + 250 * schaden) }, () => {
        const nachRechts = z01() < 0.68, winkel = nachRechts ? (z01() + z01() - 1) * 0.75 : z01() * 6.283, weit = e * (0.25 + z01() ** 1.7 * (nachRechts ? 2.6 : 1) * (0.45 + 0.55 * schaden));
        const x0 = mx + (z01() - 0.5) * breit * 0.8, y0 = my + (z01() - 0.5) * e * 0.5, gross = z01() ** 5, rinnt = gross > 0.3 && z01() < 0.2;
        return { x0, y0, x: x0 + Math.cos(winkel) * weit, y: y0 + Math.sin(winkel) * weit, winkel, rinnt, r: Math.max(2.1, e * (0.004 + 0.036 * gross)), lang: rinnt ? 0 : weit * 0.2 * z01() * (1 - gross), beulen: Array.from({ length: gross > 0.06 ? 5 : 0 }, () => [z01() * 6.283, 0.45 + 0.55 * z01(), 0.3 + 0.4 * z01()]), v: 8 + z01() * 9 };
      }).filter(({ y, r }) => y > 74 && y < leiste - r * 2);
      rinnsale = [];
      for (let i = 0; i < 60 && rinnsale.length < 2 + 6 * schaden * text.length + 5 * schaden; i++) {
        const spalte = spalten[Math.floor(z01() * spalten.length)], x = spalte / k, r = e * (0.011 + 0.014 * z01());
        if (rinnsale.some((alt) => Math.abs(alt.x - x) < (alt.r + r) * 1.9)) continue;
        const y = unten.get(spalte) / k - r * 1.5; rinnsale.push({ x, y, r, l: (H - y) * (0.1 + (0.25 + 0.95 * schaden) * z01() ** 1.5), ab: 0.25 + z01() * 0.9, v: 0.7 + z01() * 0.9 });
      }
      for (const { x, y, r, rinnt } of tropfen) if (rinnt) rinnsale.push({ x, y: y + r * 0.6, r: r * 0.5, l: Math.min(leiste - y - r * 3, e * (0.05 + 0.4 * z01() * schaden)), ab: 0.5 + z01(), v: 0.6 + z01() * 0.6 });
    };

    const pass = ({ p, d }, a, b, ziel, dx, dy) => {
      gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, ziel ? ziel.puffer : null); gl.viewport(0, 0, ziel ? ziel.w : leinwand.width, ziel ? ziel.h : leinwand.height);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b ? b.bild : null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.bild);
      gl.uniform2f(d, dx * k / leinwand.width, dy * k / leinwand.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const kugel = (x, y, rx, ry = rx, winkel = 0) => { m.beginPath(); m.ellipse(x, y, rx, ry, winkel, 0, 7); m.fill(); };
    const malen = (t) => {
      const n = t - TREFFER;
      m.setTransform(1, 0, 0, 1, 0, 0); m.fillStyle = '#000'; m.fillRect(0, 0, maske.width, maske.height); m.fillStyle = m.strokeStyle = '#fff'; m.lineCap = 'round'; m.setTransform(k, 0, 0, k, 0, 0);
      if (n < 0) { // Anflug: ein langgezogener Schwall
        const x = -e * 0.7 + (mx + e * 0.7) * (t / TREFFER) ** 1.5;
        for (let i = 0; i < 9; i++) kugel(x - i * e * 0.13, my + Math.sin(i * 2.1 + t * 30) * e * 0.05 * i ** 0.6, e * (0.24 - i * 0.022), e * (0.17 - i * 0.017));
      } else {
        const wucht = Math.exp(-8 * n) * Math.cos(24 * n), sx = 1 + 0.3 * wucht, sy = 1 - 0.22 * wucht;
        m.save(); m.translate(mx, my); m.scale(sx, sy); m.translate(-mx, -my); m.drawImage(form, 0, 0, W, H); m.restore();
        const rest = Math.exp(-13 * n); if (rest > 0.05) for (let i = 0; i < 15; i++) kugel(mx + Math.cos(i * 2.4) * e * 0.11 * i ** 0.6, my + Math.sin(i * 2.4) * e * 0.08 * i ** 0.6, e * (0.13 + 0.09 * (i % 3)) * rest);
        for (const p of tropfen) {
          const weg = 1 - Math.exp(-p.v * n), x = p.x0 + (p.x - p.x0) * weg, y = p.y0 + (p.y - p.y0) * weg, schweif = p.lang + (1 - weg) * e * 0.35;
          if (schweif > p.r) { const c = Math.cos(p.winkel), q = Math.sin(p.winkel); m.beginPath(); m.moveTo(x + c * schweif, y + q * schweif); m.lineTo(x - q * p.r, y + c * p.r); m.lineTo(x + q * p.r, y - c * p.r); m.fill(); }
          kugel(x, y, p.r);
          for (const [a, ab, r] of p.beulen) kugel(x + Math.cos(a) * p.r * ab, y + Math.sin(a) * p.r * ab, p.r * r);
        }
        for (const { x, y, r, l, ab, v } of rinnsale) {
          if (n <= ab) continue;
          const zeit = (n - ab) * v, weg = l * (1 - Math.exp(-zeit * 1.15)) * (0.94 + 0.06 * Math.cos(zeit * 5)), kopf = y + weg;
          m.beginPath(); m.moveTo(x - r * 1.5, y - r); m.quadraticCurveTo(x - r * 0.7, y + r * 2, x - r * 0.62, kopf); m.lineTo(x + r * 0.62, kopf); m.quadraticCurveTo(x + r * 0.7, y + r * 2, x + r * 1.5, y - r); m.fill();
          kugel(x, kopf, r, r * 1.35);
        }
      }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, quelle.bild); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maske);
      const g = Math.max(3, e * 0.03);
      pass(weich, quelle, null, fein1, 1.6, 0); pass(weich, fein1, null, fein, 0, 1.6); pass(weich, fein, null, grob1, g, 0); pass(weich, grob1, null, grob, 0, g); pass(nass, fein, grob, null, 1, 1);
    };

    let fertig = still, start;
    const lauf = (jetzt) => { start ??= jetzt; const t = (jetzt - start) / 1000; fertig = t >= DAUER; malen(Math.min(t, DAUER)); if (!fertig) requestAnimationFrame(lauf); };
    halle.classList.add('nass'); bauen();
    if (still) malen(DAUER); else requestAnimationFrame(lauf);
    addEventListener('resize', () => { bauen(); if (fertig) malen(DAUER); });
    leinwand.addEventListener('webglcontextlost', () => halle.classList.remove('nass'));
  }
  if (!still) {
    const T = TREFFER * 1000, hart = schaden ? 0.35 + schaden : 0;
    halle.querySelectorAll('.blut, .bahn, .fuss').forEach((el) => el.animate([0, 26, -18, 11, -6, 0].map((x, i) => ({ transform: `translate(${x * hart}px, ${(i % 2 ? 10 : -8) * hart * (x ? 1 : 0)}px)` })), { duration: 380, delay: T }));
    document.querySelector('h1').animate([{ transform: 'translateY(160%)' }, { transform: 'translateY(-14%)', offset: 0.7 }, { transform: 'none' }], { duration: 480, delay: T + 160, easing: 'ease-out', fill: 'backwards' });
  }
}

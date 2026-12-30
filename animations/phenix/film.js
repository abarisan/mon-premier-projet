/* Le phénix — 8 s, vertical. Chaque image est une fonction pure du temps :
   film.draw(gl, t, sub) dessine l'instant t en WebGL2, film.sound(sr) calcule la bande-son. */
const film = (() => {
  const W = 1080, H = 1920, DUR = 8;
  const CUT1 = 2, CUT2 = 6;                       // changements de plan
  const IMPACT = 4.6, BEAT2 = 5.4, BEAT3 = 6.567; // coups d'aile
  const HUSH = 4.2;                               // début du silence total
  const PULSES = [0.4, 1.0, 1.6];                 // battements de la braise

  // ---------- outils ----------
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); };
  const rad = d => d * Math.PI / 180;
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  // Courbe lisse passant par des poses clés : vitesse nulle à chaque extrême.
  function track(keys) {
    const n = keys.length, m = new Array(n).fill(0), d = [];
    for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
    for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) m[i] = 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
    return t => {
      if (t <= keys[0][0]) return keys[0][1];
      if (t >= keys[n - 1][0]) return keys[n - 1][1];
      let i = 0; while (t > keys[i + 1][0]) i++;
      const h = keys[i + 1][0] - keys[i][0], s = (t - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
      return keys[i][1] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + keys[i + 1][1] * (3 * s2 - 2 * s3) + m[i + 1] * h * (s3 - s2);
    };
  }
  const poses = rows => {                         // [t, bras, avant-bras, main, ouverture]
    const f = [1, 2, 3, 4].map(c => track(rows.map(r => [r[0], r[c]])));
    return { arm: f[0], fore: f[1], hand: f[2], open: f[3] };
  };

  // ---------- jeu du phénix ----------
  const shot2 = {
    scale: .74,
    wing: poses([
      [2, -66, -80, -90, 0], [2.95, -66, -80, -90, 0],
      [3.15, -74, -87, -95, 0],                  // se resserre avant d'ouvrir
      [3.58, 40, 38, 14, 1], [3.82, 32, 30, -8, 1], [3.92, 32, 30, -8, 1],
      [4.24, 60, 70, 80, 1], [4.4, 64, 76, 88, 1], // ailes armées
      [4.61, -34, -46, -60, 1], [4.8, -30, -50, -66, .95],
      [5.08, 58, 60, 40, .8], [5.18, 60, 66, 76, 1],
      [5.4, -34, -46, -60, 1], [5.54, -34, -50, -66, 1], [6, 45, 40, 30, .8]]),
    y: track([[2, 1700], [2.06, 1702], [3.1, 1212], [3.4, 1246], [3.88, 1238], [4.24, 1322], [4.44, 1328],
      [4.6, 1215], [4.75, 1030], [4.95, 815], [5.2, 600], [5.35, 500], [5.5, 240], [5.7, -300], [5.9, -960], [6, -1400]]),
    tuck: track([[2, 1], [2.9, 1], [3.45, 0], [3.95, 0], [4.26, .7], [4.44, .74], [4.66, 0], [6, 0]]),
    look: track([[2, -.7], [2.95, -.7], [3.5, .05], [3.95, 0], [4.26, -.35], [4.44, -.4], [4.7, .6], [6, .7]]),
    lag: t => lerp(.12, .033, ease(3.85, 4.1, t))
  };
  const shot3 = {
    scale: .84,
    wing: poses([
      [5.5, 30, 30, 30, .8], [6, 46, 54, 62, .9], [6.3, 62, 74, 86, 1],
      [6.57, -32, -44, -58, 1], [6.7, -30, -46, -62, 1],
      [7.12, 50, 50, 34, 1], [7.45, 30, 40, -56, 1], [7.75, 35, 46, -43, 1], [8, 35, 46, -44, 1]]),
    y: track([[5.5, 2900], [5.98, 1960], [6.25, 1700], [6.45, 1530], [6.6, 1300], [6.85, 945], [7.18, 778], [7.5, 822], [7.8, 812], [8, 812]]),
    tuck: track([[5.5, 0], [6.3, .2], [6.7, 0], [8, 0]]),
    look: track([[5.5, .6], [6.7, .6], [7.35, -.06], [7.6, .03], [8, 0]]),
    lag: () => .033
  };
  const camY = t => -900 * ease(4.7, 5.8, t);     // plan 2 : la seule caméra qui suit
  // Chaleur du cœur : elle retombe avant l'envol, puis s'embrase.
  const heat = track([[2, .3], [2.3, .45], [3.3, .85], [3.8, .85], [4.24, .42], [4.56, .4], [4.64, 1.6], [5, 1.05], [5.4, 1.25], [6, 1], [6.5, 1], [6.62, 1.4], [7.1, 1.05], [7.6, .95], [8, .95]]);
  const pulse = t => PULSES.reduce((s, p, i) => s + (t < p ? 0 : Math.exp(-(t - p) * 5)) * ease(p - .1, p + .02, t) * (.75 + .25 * i), 0);
  const mound = x => 1545 - 150 * Math.exp(-(((x - 540) / 210) ** 2)) + 9 * Math.sin(x * .013) + 5 * Math.sin(x * .037);

  // ---------- géométrie : tout est ruban texturé par le shader ----------
  // Un sommet = position, uv, position dans l'oiseau, (matière, graine, ton, ombre), allongement
  const KIND = { feather: 0, talon: 1, face: 2, orb: 3, wisp: 4, spark: 5, dust: 6, halo: 7, heart: 8 };
  const FL = 11; let data = new Float32Array(FL * 400000), nv = 0, M = { x: 0, y: 0, s: 1, m: 1 };
  const vert = (x, y, u, v, k, seed, tone, lum, asp) => {
    let o = nv++ * FL; data[o++] = M.x + x * M.s * M.m; data[o++] = M.y + y * M.s; data[o++] = u; data[o++] = v; data[o++] = x * M.m; data[o++] = y;
    data[o++] = k; data[o++] = seed; data[o++] = tone; data[o++] = lum; data[o] = asp;
  };
  function strip(pts, w, k, seed, tone, lum, asp) {
    const n = pts.length - 1, e = pts.map((p, i) => { const a = pts[Math.min(i + 1, n)], b = pts[Math.max(i - 1, 0)], dx = a[0] - b[0], dy = a[1] - b[1], q = Math.hypot(dx, dy) || 1, r = typeof w === 'function' ? w(i / n) : w; return [p[0] - dy / q * r, p[1] + dx / q * r, p[0] + dy / q * r, p[1] - dx / q * r]; });
    for (let i = 0; i < n; i++) { const a = e[i], b = e[i + 1], u = i / n, z = (i + 1) / n;
      vert(a[0], a[1], u, 1, k, seed, tone, lum, asp); vert(a[2], a[3], u, -1, k, seed, tone, lum, asp); vert(b[0], b[1], z, 1, k, seed, tone, lum, asp);
      vert(b[0], b[1], z, 1, k, seed, tone, lum, asp); vert(a[2], a[3], u, -1, k, seed, tone, lum, asp); vert(b[2], b[3], z, -1, k, seed, tone, lum, asp); }
  }
  const quad = (x, y, rx, ry, k, seed = 0, tone = 0, lum = 1) => { const q = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]; for (const [a, b] of q) vert(x + a * rx, y + b * ry, a, b, k, seed, tone, lum, 1); };
  function feather(x, y, a0, a1, L, w, tone, seed, lum = 1, n = 7) {
    a0 = rad(a0); a1 = rad(a1); const cx = x + Math.cos(a0) * L * .5, cy = y - Math.sin(a0) * L * .5, ex = cx + Math.cos(a1) * L * .5, ey = cy - Math.sin(a1) * L * .5, p = [];
    for (let i = 0; i <= n; i++) { const s = i / n, r = 1 - s; p.push([r * r * x + 2 * r * s * cx + s * s * ex, r * r * y + 2 * r * s * cy + s * s * ey]); }
    strip(p, w, KIND.feather, seed, tone, lum, L / w);
  }
  const hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

  // ---------- aile ----------
  const ARM = [112, 150, 92];
  const flightLen = track([[0, 285], [.12, 345], [.4, 325], [.7, 270], [1, 215]]);
  function joints(w, t) {
    const a = [w.arm(t), w.fore(t - .012), w.hand(t - .028)].map(rad), p = [[36, -58]];
    a.forEach((k, i) => p.push([p[i][0] + Math.cos(k) * ARM[i], p[i][1] - Math.sin(k) * ARM[i]]));
    return p;
  }
  const along = (p, u) => {                       // u : 0 = bout de l'aile, 1 = épaule ; le poignet est arrondi
    const q = u => { let d = (1 - u) * (ARM[0] + ARM[1] + ARM[2]), i = 0; while (i < 2 && d > ARM[i]) d -= ARM[i++]; const k = d / ARM[i]; return [lerp(p[i][0], p[i + 1][0], k), lerp(p[i][1], p[i + 1][1], k)]; };
    const h = .055, a = q(clamp(u - h)), b = q(clamp(u)), c = q(clamp(u + h)); return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
  };
  // [nombre, longueur, demi-largeur, ton, retrait sous le bras, ombre]
  const ROWS = [[27, .97, 17, 1, 34, .72], [25, 1, 19, 1, 26, 1], [24, .56, 19, .5, 24, .9], [26, .4, 16, 0, 18, .95], [28, .29, 13, 0, 10, 1], [32, .2, 10, 0, 3, 1.1], [36, .13, 7.5, 0, -5, 1.2]];
  function wing(w, t, side) {
    const p = joints(w, t), open = w.open(t), dir = (u, tt) => lerp(w.hand(tt) + 4, -84, Math.pow(u, .72));
    ROWS.forEach(([n, len, wd, tone, off, lum], r) => { for (let i = 0; i < n; i++) {
      const j = hash(i * 7.3 + r * 31 + side * 3), u = clamp((i + (r % 2) * .5) / (n - .5)), q = along(p, u);
      const a = dir(u, t - .02 - .045 * (1 - u)) + (j - .5) * (r < 2 ? 7 : 16), b = a + clamp(dir(u, t - .05 - .1 * (1 - u)) - dir(u, t - .02 - .045 * (1 - u)), -52, 52) - (r < 2 ? 9 * (1 - u) : 6) + Math.sin(t * 4 + i * .8) * (r < 2 ? 3 : 0);
      const ra = rad(a); feather(q[0] + Math.cos(ra) * off, q[1] - Math.sin(ra) * off, a, b, flightLen(u) * len * (.88 + .24 * j) * lerp(.76, 1, open), wd * lerp(.85, 1, open), tone, j, lum * (.8 + .35 * j), r < 2 ? 9 : r < 4 ? 5 : 3);
    } });
    for (let i = 0; i < 15; i++) {                // duvet hérissé sur le bord d'attaque
      const u = .02 + i / 15 * .9, q = along(p, u), a = along(p, u - .02), an = Math.atan2(-(a[1] - q[1]), a[0] - q[0]) * 180 / Math.PI, j = hash(i + side * 9 + 70);
      feather(q[0], q[1] + 3, an + 8 + j * 16, an - 14, 26 + j * 22, 6, 0, j, 1.35, 3);
    }
  }
  const wingTip = (s, t, side, x, y) => { const tt = side < 0 ? t - s.lag(t) : t, p = joints(s.wing, tt)[3], a = rad(s.wing.hand(tt - .1) - 8), L = 235; return [x + side * (p[0] + Math.cos(a) * L) * s.scale, y + (p[1] - Math.sin(a) * L) * s.scale]; };

  // ---------- traîne ----------
  const speedUp = (s, t) => Math.max(0, (s.y(t - .02) - s.y(t + .02)) / .04);
  const spread = (s, t) => { let v = 0; for (let k = 0; k < 4; k++) v += 1 / (1 + speedUp(s, t - k * .03) / 420); return v / 4; };
  function tail(s, t) {
    const N = 18;
    const plume = (i, len, w, lum, seed, orb) => {
      const L = len / N, pts = [[i * 6, 96]];
      for (let k = 1; k <= N; k++) {              // chaque segment répond plus tard que le précédent
        const f = k / N, tt = t - k * .03 - Math.abs(i) * .012, sp = spread(s, tt), out = Math.sign(i);
        const a = -90 + i * 9.6 * lerp(.16, 1, sp) * (1 - f * .35) + out * 42 * sp * Math.pow(f, 7) + Math.sin(tt * 4.4 - k * .22 + i * .9) * (2 + k * .7) * (.35 + sp * .65);
        const o = pts[k - 1]; pts.push([o[0] + Math.cos(rad(a)) * L, o[1] - Math.sin(rad(a)) * L]);
      }
      strip(pts, w, KIND.feather, seed, 2, lum, len / w);
      if (orb) { const [x, y] = pts[N - 2]; quad(x, y, 62, 62, KIND.halo, seed, 0, .3); quad(x, y, 15.5, 15.5, KIND.orb, seed, 0, 1); }
    };
    for (let i = -4.5; i <= 4.5; i++) plume(i * .85, 250 + 60 * hash(i + 40), 30, .5, hash(i + 9), false);
    for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) plume(i, [600, 545, 510, 425, 330][Math.abs(i)], [50, 46, 41, 35, 28][Math.abs(i)], .78 + .22 * (1 - Math.abs(i) / 4), hash(i + 21), true);
  }

  // ---------- corps ----------
  const RADIUS = track([[-228, 27], [-190, 27], [-140, 31], [-95, 45], [-55, 60], [0, 62], [60, 53], [110, 40], [150, 22]]);
  function body(s, t) {
    const tk = s.tuck(t), look = s.look(t), ny = y => y > -60 ? y : -60 + (y + 60) * lerp(1, .5, tk), breath = 1 + .012 * Math.sin(t * 5);
    for (const d of [-1, 1]) {                    // pattes : tendues au sol, repliées en vol
      const fly = 1 - spread(s, t - .05), fx = d * lerp(27, 21, fly), fy = lerp(196, 178, fly);
      strip([[d * 24, 138], [d * 26, 166], [fx, fy]], 5.5, KIND.talon, .2, 0, .8, 8);
      for (const [q, l] of [[-42, 25], [-8, 31], [24, 28], [58, 19]]) { const a = rad(-90 + q + d * 4), c = lerp(1, .8, fly); strip([[fx, fy - 4], [fx + Math.cos(a) * l * .5, fy - Math.sin(a) * l * .42], [fx + Math.cos(a) * l * .85, fy - Math.sin(a) * l * .9 * c], [fx + Math.cos(a) * l * .8, fy - Math.sin(a) * l * 1.35 * c]], u => 5.2 * (1 - u * .85), KIND.talon, .5, 1, 1, 6); }
      for (let r = 0; r < 9; r++) for (let i = -2; i <= 2; i++) { const j = hash(r * 5 + i + d * 13); feather(d * 26 + i * (9 - (8 - r) * .55), 150 - r * 10, -90 + i * 9, -90 + i * 5, 30 + j * 10, 8, 0, j, (1 - Math.abs(i) * .22) * (.75 + .3 * j), 3); }
    }
    for (let r = 0; r < 47; r++) {                // plumage : du bas vers le haut, chaque rang couvre le précédent
      const y = 140 - r * 7.7, R = RADIUS(y) * breath, n = Math.max(5, Math.round(R / 4.6)), neck = clamp((-60 - y) / 60);
      for (let q = 0; q < n; q++) { const i = q % 2 ? n - 1 - (q >> 1) : q >> 1, j = hash(r * 17.3 + i * 3.1), ph = ((i + (r % 2) * .5 + .25) / n - .5) * 2.75, x = R * Math.sin(ph);
        const a = -90 + Math.sin(ph) * lerp(26, 12, neck) + (j - .5) * 20; feather(x, ny(y), a, a - Math.sin(ph) * 14, lerp(33, 17, neck) * (.85 + .35 * j), lerp(9, 5.2, neck), 0, j, (.28 + .85 * Math.cos(ph)) * (.78 + .4 * j), 3); }
    }
    const hy = ny(-246) - look * 4;
    for (const i of [-3, 3, -2, 2, -1, 1, 0]) {   // aigrette de feu : suit la tête en retard
      const v = (s.y(t - .06) - s.y(t - .1)) / .04, bend = clamp(v / 2600) * 62, L = [118, 98, 78, 58][Math.abs(i)], a = 90 - i * 25 + Math.sin(t * 7 + i) * 4;
      feather(i * 7, hy - 20, a, a - i * 12 - Math.sign(i || .4) * bend + Math.sin(t * 7 - 1 + i) * 9, L, 15, 3, hash(i + 5), 1, 7);
    }
    for (let i = 0; i < 22; i++) { const a = i / 22 * 360, j = hash(i + 200); feather(Math.cos(rad(a)) * 23, hy - Math.sin(rad(a)) * 25, a, a - 8, 15 + j * 9, 6.5, 0, j, 1, 3); }
    quad(0, hy, 46, 50, KIND.face, look, 0, 1);
    quad(0, -30, 185, 215, KIND.heart, 0, 0, 1);
  }
  function wisps(s, t, x, y) {                    // fumée ardente au bout des ailes : le chemin que l'aile a tracé
    M = { x: 0, y: 0, s: 1, m: 1 };
    const D = .38, n = 34;                         // bouffées semées à pas régulier, qui descendent en s'enroulant
    for (const d of [-1, 1]) { let old, rest = 0; for (let i = 0; i <= n; i++) {
      const g = i / n, a = g * D, q = wingTip(s, t - a, d, x, s.y(t - a)), w = Math.sin(g * 5.2 - t * 1.5) - Math.sin(-t * 1.5);
      const p = [q[0] - d * (20 + w * 40 * g), q[1] - 40 + 300 * a, g];
      if (old) { const L = Math.hypot(p[0] - old[0], p[1] - old[1]); for (; rest < L; rest += 7) { const k = rest / L, h = lerp(old[2], g, k), r = 20 + 38 * h; quad(lerp(old[0], p[0], k), lerp(old[1], p[1], k), r, r, KIND.wisp, 0, h, .12 * ease(0, .2, h) * (1 - h) ** 1.4); } rest -= L; }
      old = p;
    } }
  }
  function bird(s, t, x, y) {
    M = { x: 0, y: 0, s: 1, m: 1 }; quad(x, y - 10, 860, 860, KIND.halo, 0, 0, .075); quad(x, y + 20, 430, 430, KIND.halo, 0, 0, .3);
    wisps(s, t, x, y); M = { x, y, s: s.scale, m: 1 }; tail(s, t);
    wing(s.wing, t, 1); M.m = -1; wing(s.wing, t - s.lag(t), 2); M.m = 1; body(s, t);
  }

  // ---------- braises et cendre ----------
  const R = rng(7);
  function ember(born, x, y, vx, vy, life, r, drag = 2.2, lift = 40) { return { born, x, y, vx, vy, life, r, drag, lift, ph: R() * 6 }; }
  const at = (e, a) => { const k = (1 - Math.exp(-e.drag * a)) / e.drag; return [e.x + e.vx * k + Math.sin(a * 3 + e.ph) * 10 * a, e.y + e.vy * k + e.lift * a * a]; };
  const fromWing = (s, t, spd, life, lift) => {
    const side = R() < .5 ? -1 : 1, p = along(joints(s.wing, t), R() * .7), a = rad(s.wing.hand(t) - R() * 60), L = (.3 + R() * .7) * 300;
    return ember(t, 540 + side * (p[0] + Math.cos(a) * L) * s.scale, s.y(t) + (p[1] - Math.sin(a) * L) * s.scale, (R() - .5) * spd + side * spd * .3, (R() - .3) * spd, life * (.5 + R() * .7), 1.4 + R() * R() * 4, 2.4, lift);
  };
  const sparks1 = Array.from({ length: 60 }, (_, i) => { const p = PULSES[i % 3] + R() * .14; return ember(p, 540 + (R() - .5) * 90, 980, (R() - .5) * 300, -120 - R() * 460, .5 + R() * .8, 1.6 + R() * 2.6, 1.4, -30); });
  const sparks2 = [
    ...Array.from({ length: 80 }, () => { const t = 2.05 + R() * 1.2; return ember(t, 540 + (R() - .5) * 220, 1410, (R() - .5) * 260, -150 - R() * 420, .6 + R() * .9, 1.4 + R() * 2.6, 1.6, -20); }),
    ...Array.from({ length: 80 }, () => fromWing(shot2, 3.25 + R() * .8, 160, .9, 30)),
    ...Array.from({ length: 300 }, () => { const a = (R() - .5) * 2.9, v = 500 + R() * 2100; return ember(IMPACT, 540 + (R() - .5) * 170, 1405, Math.sin(a) * v, -Math.cos(a) * v * .75, .5 + R() * 1.2, 1.4 + R() * R() * 4.5, 3, 210); }),
    ...Array.from({ length: 220 }, () => fromWing(shot2, 4.62 + R() * 1.2, 240, 1, 60))];
  const sparks3 = [
    ...Array.from({ length: 110 }, () => { const t = 6 + R() * .7; return ember(t - .1, 540 + (R() - .5) * 420, shot3.y(t) + 260, (R() - .5) * 260, -300 - R() * 500, .7 + R(), 1.4 + R() * 2.6, 2, 40); }),
    ...Array.from({ length: 230 }, () => fromWing(shot3, 6.35 + Math.pow(R(), 1.3) * 1.2, 330, 1.7, 48))];
  const dust = Array.from({ length: 34 }, (_, i) => ({ s: i % 2 ? 1 : -1, v: 200 + R() * 950, u: 20 + R() * 260, r: 70 + R() * 90, d: R() * .04, a: .3 + R() * .5, q: R() }));
  function embers(list, t) {
    M = { x: 0, y: 0, s: 1, m: 1 };
    for (const e of list) {
      const a = t - e.born; if (a < 0 || a > e.life) continue;
      const k = a / e.life, p = at(e, a), q = at(e, Math.max(0, a - .014)), al = Math.min(1, a * 30) * (1 - k) * (.7 + .3 * Math.sin(t * 24 + e.ph)), dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy) || 1, r = e.r * 1.7;
      strip([[q[0] - dx / d * r, q[1] - dy / d * r], [p[0] + dx / d * r, p[1] + dy / d * r]], r, KIND.spark, k, 0, al, 1);
    }
  }
  function dustCloud(t) {
    for (const d of dust) { const a = t - IMPACT - d.d; if (a <= 0) continue; const k = (1 - Math.exp(-3 * a)) / 3, r = d.r * (1 + a * 2.6); quad(540 + d.s * d.v * k * 1.6, 1450 - d.u * k * 1.5, r, r * .62, KIND.dust, d.q, a, d.a * Math.exp(-a * 1.7) * Math.min(1, a * 14)); }
  }

  // ---------- shaders ----------
  const LIB = `#version 300 es
precision highp float;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){return vec2(h2(p),h2(p+71.7));}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s/.9375;}
uniform float time,heat;
`;
  const VS = `#version 300 es
in vec2 pos,uv,loc;in vec4 k;in float asp;out vec2 U,P;flat out vec4 K;flat out float A;uniform vec3 cam;
void main(){U=uv;P=loc;K=k;A=asp;vec2 q=(pos-vec2(540,1010))*cam.z+vec2(540.,1010.-cam.y);gl_Position=vec4(q.x/540.-1.,1.-q.y/960.,0,1);}`;
  const FS = LIB + `
in vec2 U,P;flat in vec4 K;flat in float A;out vec4 o;
float light(){float d=length(P-vec2(0,-30));return heat/(1.+d*d/30000.);}
vec4 feather(){
  float s=U.x,v=U.y,av=abs(v),sd=K.y,tn=K.z,side=v>0.?3.7:0.;
  float b=s*A-av*1.25,cl=n1(b*1.15+sd*57.+side),fi=n1(b*6.+sd*91.+side);
  bool flame=tn>.8&&tn<1.5||tn>2.5;bool tail=tn>1.5&&tn<2.5;
  float prof=pow(smoothstep(-.03,.2,s),.6)*(flame?pow(max(0.,1.-pow(s,1.9)),.75):tail?pow(max(0.,1.-pow(s,5.)),.5)*mix(.35,1.,smoothstep(0.,.5,s))*mix(1.,.5,smoothstep(.7,1.,s)):pow(max(0.,1.-pow(s,3.2)),.55));
  float edge=prof*(.7+.3*cl)-(tail?.34:.24)*smoothstep(.66,.9,n1(b*.62+sd*23.+side))-.16*fi*(tail?.9:s*s);
  float fw=fwidth(v);float a=smoothstep(edge+fw*.5,edge-fw-.05,av);if(a<.004)return vec4(0);
  float fade=clamp(1.2-fwidth(b*6.)*1.1,0.,1.),str=mix(1.,.45+1.05*fi,fade);
  float L=light(),d=length(P-vec2(0,-30)),rim=smoothstep(edge-.38,edge,av),em=.45+.55*heat;
  float rach=smoothstep(.05+fw,.0,av)*(1.-s*.6);
  vec3 c;
  if(flame){
    float f=fbm(vec2(s*2.4-time*1.3+sd*37.,v*1.5+sd*17.)),band=smoothstep(.12,.46,s)*(1.-smoothstep(.5,.95,s)),g=band*smoothstep(.28,.72,f+.12);
    c=mix(vec3(.20,.016,.005),vec3(.56,.085,.012),band*(.4+.6*cl));
    c=mix(c,vec3(1.25,.40,.060),g*(.35+.6*str)*(1.-rim*.5));
    c=mix(c,vec3(.20,.008,.008),smoothstep(.62,.97,s)*.9);
    c*=str*(tn>2.5?.95:.62+.8*L)*em;
    c+=vec3(1.5,.36,.04)*smoothstep(.62,.8,f)*rim*.6*em;
    a*=smoothstep(-.06,.1,1.13-s+(f-.55)*1.15);
  }else if(tail){
    float f=fbm(vec2(s*5.-time*.7+sd*31.,v*1.2+sd*11.));
    c=mix(vec3(.21,.022,.006),vec3(.52,.105,.016),smoothstep(.25,.75,cl*.5+f*.6)*(1.-smoothstep(.5,.95,s)*.75));
    c=mix(c,vec3(.07,.006,.004),smoothstep(.62,.95,s)*.9);c*=str*(.36+1.5*L)*mix(1.,.62,av)*em;
    float r=1.-abs(2.*f-1.);c+=vec3(2.0,.55,.07)*smoothstep(.91,1.,r)*(.08+.92*smoothstep(.5,1.,s))*em*.6;
    c=mix(c,vec3(.10,.012,.004),rach*.75);c+=vec3(.9,.22,.03)*rim*.3*em;
  }else{
    c=mix(vec3(.070,.008,.004),vec3(.27,.034,.008),cl*.5+s*.5);if(tn>.3)c=mix(c,vec3(.60,.13,.018),smoothstep(.5,1.,s)*.6);
    c*=str*(.34+2.35*L)*mix(.3,1.,smoothstep(.08,.62,s));c+=vec3(1.,.30,.05)*rim*s*(.07+.55*L);
    float f=fbm(P*.021+vec2(0,time*.35)),r=1.-abs(2.*f-1.);
    c+=vec3(3.4,1.05,.16)*smoothstep(.90,1.,r)*exp(-d*d/9500.)*heat*1.5;c+=vec3(.5,.14,.02)*rach*L;
  }
  return vec4(c*K.w*a,a);}
vec4 face(){ // tête de face : le regard et le bec suivent l'inclinaison
  vec2 p=U;p.y+=K.y*.28;float ax=abs(p.x);
  float skull=length(vec2(U.x/.74,(U.y+.02)/.86)),a=smoothstep(1.,.86,skull+.10*n2(U*vec2(26,9)));if(a<.004)return vec4(0);
  float tex=.55+.8*n2(vec2(U.x*24.,U.y*9.+ax*7.));float L=.4+1.1*heat/(1.+4.);
  vec3 c=mix(vec3(.34,.052,.012),vec3(.13,.014,.007),smoothstep(.15,1.,skull))*tex*L*(1.7+U.y*.7);
  float brow=p.y-(-.20+(.0+.42*(.42-ax)));                     // arcade en V
  c*=mix(1.,.22,smoothstep(.17,.0,abs(brow-.07))*smoothstep(.02,.14,ax)*smoothstep(.74,.5,ax));
  c+=vec3(.95,.27,.05)*smoothstep(.05,.0,abs(brow+.05))*smoothstep(.66,.3,ax)*.42;
  vec2 e=vec2(ax-.33,p.y+.035+(ax-.33)*.45);float eye=length(e/vec2(.17,.075));
  c=mix(c,vec3(.02,.002,.001),smoothstep(1.5,1.1,eye));c+=vec3(5.5,2.3,.45)*smoothstep(1.,.45,eye)*(.4+.6*heat);c*=mix(1.,.12,smoothstep(.034,.02,length(e)));
  c+=vec3(1.3,.33,.04)*exp(-eye*1.25)*.38*heat;
  float y=(p.y+.12)/.80,w=y<0.?0.:.235*pow(max(0.,1.-y),.62)*smoothstep(-.02,.22,y);float bk=smoothstep(w+.02,w-.02,ax)*step(0.,y)*step(y,1.);
  vec3 bc=mix(vec3(1.05,.50,.17),vec3(.34,.10,.03),smoothstep(.0,.9,ax/max(w,.01)))*(p.x>0.?.72:1.)*mix(1.1,.55,y);
  bc*=1.-.7*smoothstep(.035,.0,length((vec2(ax,y)-vec2(.085,.22))*vec2(1.,.6)));bc+=vec3(.9,.5,.2)*smoothstep(.022,.0,ax)*(1.-y)*.6;
  c=mix(c,bc*(.42+.5*heat),bk);c*=1.-.55*smoothstep(.08,.0,abs(ax-w))*(1.-bk)*step(0.,y)*step(y,1.);
  return vec4(c*a,a);}
void main(){
  int k=int(K.x+.5);float r=length(U);
  if(k==0)o=feather();
  else if(k==1){float v=abs(U.y),a=smoothstep(1.,.75,v);vec3 c=mix(vec3(.20,.045,.016),vec3(.035,.008,.006),K.z*smoothstep(.45,.8,U.x));c*=(.6+.7*n1(U.x*A*2.2))*(1.2-v)*1.5;c+=vec3(1.,.3,.05)*pow(max(0.,-U.y),3.)*.5*heat;o=vec4(c*a,a);}
  else if(k==2)o=face();
  else if(k==3){float a=smoothstep(1.,.9,r);float f=fbm(U*1.7+vec2(K.y*30.,-time*1.2)),z=sqrt(max(0.,1.-r*r));vec3 c=mix(vec3(.32,.03,.006),vec3(1.7,.52,.08),smoothstep(.36,.68,f));c+=vec3(1.7,.50,.07)*pow(1.-z,2.2);c+=vec3(3.)*smoothstep(.2,.0,length(U-vec2(-.34,-.4)));o=vec4(c*a*(.5+.5*heat),a);}
  else if(k==4){float f=fbm(P*.017+vec2(K.z*2.,time*.9)),f2=fbm(P*.045-vec2(0,time*1.6)),q=pow(max(0.,1.-r),1.6);o=vec4(mix(vec3(1.3,.42,.08),vec3(.40,.085,.025),K.z)*q*smoothstep(.34,.72,f*.6+f2*.4)*K.w*(.3+.7*heat)*.95,0);}
  else if(k==5){vec2 q=vec2(U.x*2.-1.,U.y);float g=max(0.,1.-length(q));o=vec4(mix(vec3(4.2,1.7,.42),vec3(1.8,.26,.03),K.y)*(pow(g,3.)*1.5+.12*g)*K.w,0);}
  else if(k==6){float f=fbm(U*1.6+K.y*40.+vec2(0,-time*.3)),a=smoothstep(1.,.15,r)*smoothstep(.25,.75,f)*K.w;vec3 c=mix(vec3(.42,.095,.02),vec3(.014,.012,.018),smoothstep(0.,.6,K.z))*(.1+1.7*f*f);o=vec4(c*a,a*.8);}
  else if(k==7){float g=max(0.,1.-r);o=vec4(vec3(1.,.36,.085)*pow(g,2.6)*K.w*heat,0);}
  else {float an=atan(U.y,U.x),f=fbm(vec2(cos(an),sin(an))*2.3+vec2(0,time*1.1)-r*1.4),fl=fbm(U*4.2+vec2(3.,time*1.5));
    float core=exp(-r*r*95.)*7.,ray=pow(max(0.,1.-r*1.25),3.4)*smoothstep(.35,.8,f)*2.6,veil=exp(-r*8.5)*.9*(.5+fl);
    o=vec4((vec3(1.,.76,.42)*core+vec3(1.,.36,.07)*(ray+veil))*heat,0);}
}`;
  // Décors plein cadre : 1 = braise en gros plan, 2 = nuit, 3 = tertre de cendre, 4 = ciel
  const VQ = `#version 300 es
out vec2 q;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);q=p;gl_Position=vec4(p*2.-1.,0,1);}`;
  const FD = LIB + `
in vec2 q;out vec4 o;uniform int scene;uniform vec3 cam;uniform vec2 bird;uniform float beat,blast;
vec3 coal(vec2 p,vec2 lp,float I,float crack,float sc){ // charbons : cellules à facettes, fissures incandescentes
  vec2 w=p/sc;w+=.16*vec2(n2(w*3.),n2(w*3.+9.));vec2 i=floor(w),f=fract(w),mr,mg;float md=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),r=g+h22(i+g)*.86-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
  float ed=9.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 g=mg+vec2(x,y),r=g+h22(i+g)*.86-f;if(dot(mr-r,mr-r)>1e-5)ed=min(ed,dot(.5*(mr+r),normalize(r-mr)));}
  float id=h2(i+mg),fac=fbm(w*2.4+id*20.),fine=fbm(w*9.);vec2 to=lp-p;float d=length(to);
  vec3 n=normalize(vec3(-mr*1.3+(vec2(fac,fbm(w*2.4+40.+id*9.))-.5)*1.7,.62));float dif=max(0.,dot(n,normalize(vec3(to,150.)))),att=I/(1.+d*d/52000.);
  vec3 al=mix(vec3(.030,.031,.040),vec3(.17,.165,.18),smoothstep(.45,.8,fine*.55+fac*.5))*(.5+id);
  vec3 c=al*(vec3(.030,.040,.075)*(.4+max(0.,-n.y))+vec3(1.,.38,.10)*dif*att*5.5);c*=smoothstep(0.,.12,ed)*.85+.15;
  float gl=exp(-ed*mix(15.,34.,h2(i+mg+3.)))*exp(-d/(70.+62.*I))*crack*smoothstep(.36,.72,fbm(p*.016+vec2(0,time*.6)))*1.5;c+=vec3(4.6,1.25,.16)*gl*I;
  float hot=smoothstep(.62,.95,fac+.45*exp(-d*d/9000.))*exp(-d/85.)*crack;c+=vec3(3.6,.85,.09)*hot*I;return c;}
float ridge(float x,float s){return (fbm(vec2(x*.0034+s,s))-.5)*2.;}
void main(){
  vec2 p=vec2(q.x*1080.,(1.-q.y)*1920.);
  if(scene==1){p=(p-vec2(540,1010))/cam.z+vec2(540,1010);vec2 c=vec2(540,1000);
    vec2 u=vec2((p.x-540.)/(1.+(p.y-1000.)*.00032)+540.,p.y+(p.y-1000.)*.25);vec3 k=coal(u,c,beat,1.,96.);
    float d=length((p-c)*vec2(1,1.2));float fl=fbm(p*.03+vec2(0,-time*1.8));k+=vec3(3.4,1.35,.28)*exp(-d*d/1500.)*beat*(.55+fl)+vec3(1.,.30,.05)*exp(-d/190.)*.20*beat;o=vec4(k,1);}
  else if(scene==2){float y=p.y+cam.y*.12;vec3 c=mix(vec3(.0016,.0029,.0075),vec3(.0042,.0062,.0135),p.y/1920.);c*=.65+.7*fbm(p*vec2(.0016,.003)+vec2(time*.02,cam.y*.0004));
    vec2 g=floor(vec2(p.x,y)/38.),f=fract(vec2(p.x,y)/38.)-.5;float h=h2(g);if(h>.93)c+=vec3(.42,.5,.75)*smoothstep(.055,.0,length(f-(h22(g)-.5)*.7))*(h-.93)*9.;
    for(int i=0;i<2;i++){float a=float(i),yy=p.y+cam.y*(.3+.25*a),r=(i==0?1400.:1500.)-ridge(p.x,2.+a*5.)*(i==0?190.:120.);vec3 m=mix(vec3(.0032,.0047,.0100),vec3(.0016,.0021,.0046),a)+vec3(.030,.008,.002)*heat*exp(-length(p-bird)/330.);c=mix(c,m*(1.+.5*clamp((yy-r)/300.,0.,1.)),smoothstep(-1.5,1.5,yy-r));}
    o=vec4(c,1);}
  else if(scene==3){float y=p.y+cam.y,x=p.x;float t=1545.-150.*exp(-pow((x-540.)/210.,2.))+9.*sin(x*.013)+5.*sin(x*.037)-8.*(n2(vec2(x*.05,3.))-.3);float a=smoothstep(-1.5,1.5,y-t);if(a<=0.){o=vec4(0);return;}
    float dep=(y-t);vec2 u=vec2((x-540.)/(1.+dep*.0042),420.*log(1.+dep*.0062));vec2 l=vec2(0.,-30.-max(0.,1400.-bird.y)*.4);
    vec3 c=coal(u,l,heat*.95/(1.+max(0.,1250.-bird.y)/420.)+blast*.9,.12+blast*.6,34.);c+=vec3(.5,.13,.02)*exp(-dep/7.)*heat*exp(-abs(x-540.)/170.)*.5/(1.+max(0.,1250.-bird.y)/300.);o=vec4(c*a,a);}
  else{vec3 c=mix(vec3(.0016,.0030,.0080),vec3(.0032,.0050,.0120),p.y/1920.);vec2 g=floor(p/42.),f=fract(p/42.)-.5;float h=h2(g+7.);if(h>.93)c+=vec3(.42,.5,.75)*smoothstep(.05,.0,length(f-(h22(g)-.5)*.7))*(h-.93)*8.;
    vec2 w=p*vec2(.0021,.0046);float n=fbm(w+vec2(time*.05,0)+.7*fbm(w*2.+4.)),low=smoothstep(1050.,1900.,p.y),den=smoothstep(.62-.3*low,.95-.25*low,n);
    float d=length(p-bird),li=heat/(1.+pow(d*d/60000.,1.5));c=mix(c,vec3(.0050,.0072,.0155)*(.5+n)+vec3(.34,.085,.018)*li*.5*n,den*(.35+.55*low));o=vec4(c,1);}
}`;
  const FP = LIB + `
in vec2 q;out vec4 o;uniform sampler2D a,b;uniform int mode;uniform vec2 px;uniform float gain;
vec3 S(vec2 d){return texture(a,q+d*px).rgb;}
void main(){
  if(mode==0){o=vec4(texture(a,q).rgb*gain,1);return;}
  if(mode==1){vec3 c=(S(vec2(-1,-1))+S(vec2(1,-1))+S(vec2(-1,1))+S(vec2(1,1)))*.25;c=min(c,vec3(7.));o=vec4(gain>.5?c*smoothstep(.12,1.5,max(c.r,c.g)):c,1);return;}
  if(mode==2){vec3 c=S(vec2(0))*4.+(S(vec2(1,0))+S(vec2(-1,0))+S(vec2(0,1))+S(vec2(0,-1)))*2.+S(vec2(1,1))+S(vec2(-1,1))+S(vec2(1,-1))+S(vec2(-1,-1));o=vec4(c/16.*gain,1);return;}
  vec3 c=texture(a,q).rgb+texture(b,q).rgb*.17;vec2 u=q-.5;c*=1.-.62*smoothstep(.30,.86,length(u*vec2(.9,1.05)));
  c*=1.12;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c+=(h2(gl_FragCoord.xy+floor(time*30.)*17.)-.5)*.022;o=vec4(c*gain,1);}`;

  // ---------- moteur ----------
  let G;
  function init(gl) {
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('Rendu HDR indisponible');
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const c = {}; return { p, u: n => n in c ? c[n] : c[n] = gl.getUniformLocation(p, n) }; };
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, rt = (w, h) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return { x, f, w, h }; };
    G = { gl, mesh: prog(VS, FS), deco: prog(VQ, FD), post: prog(VQ, FP), hdr: rt(w, h), acc: rt(w, h), chain: [1, 2, 3, 4, 5, 6].map(i => rt(w >> i, h >> i)), vao: gl.createVertexArray(), none: gl.createVertexArray(), buf: gl.createBuffer() };
    gl.bindVertexArray(G.vao); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); let off = 0;
    for (const [n, s] of [['pos', 2], ['uv', 2], ['loc', 2], ['k', 4], ['asp', 1]]) { const l = gl.getAttribLocation(G.mesh.p, n); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, FL * 4, off * 4); } off += s; }
  }
  const into = r => { const gl = G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, r ? r.f : null); gl.viewport(0, 0, r ? r.w : gl.drawingBufferWidth, r ? r.h : gl.drawingBufferHeight); };
  function scene(t) {
    const gl = G.gl, h = t < CUT1 ? 1 : heat(t), z = t < CUT1 ? lerp(1, 1.13, ease(0, 2, t)) : 1, cam = t >= CUT1 && t < CUT2 ? camY(t) : 0;
    const by = t < CUT1 ? 1000 : t < CUT2 ? shot2.y(t) - cam : shot3.y(t), beat = .16 + pulse(t) * .8 + ease(1.55, 1.95, t) * .6;
    const deco = n => { const d = G.deco; gl.useProgram(d.p); gl.bindVertexArray(G.none); gl.uniform1i(d.u('scene'), n); gl.uniform1f(d.u('time'), t); gl.uniform1f(d.u('heat'), h); gl.uniform1f(d.u('beat'), beat); gl.uniform1f(d.u('blast'), t < IMPACT ? 0 : Math.exp(-(t - IMPACT) * 3.2)); gl.uniform3f(d.u('cam'), 0, cam, z); gl.uniform2f(d.u('bird'), 540, n === 3 ? by + cam : by); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const mesh = () => { const d = G.mesh; gl.useProgram(d.p); gl.bindVertexArray(G.vao); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, nv * FL), gl.DYNAMIC_DRAW); gl.uniform1f(d.u('time'), t); gl.uniform1f(d.u('heat'), t < CUT1 ? Math.min(1.3, .5 + beat * .6) : h); gl.uniform3f(d.u('cam'), 0, cam, z); gl.drawArrays(gl.TRIANGLES, 0, nv); nv = 0; };
    into(G.hdr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); nv = 0; M = { x: 0, y: 0, s: 1, m: 1 };
    if (t < CUT1) {
      deco(1); const g = ease(1.45, 1.98, t);     // premières plumes de feu
      if (g > .01) for (const [a, k] of [[52, .5], [-50, .55], [28, .75], [-26, .8], [0, 1]]) feather(540 - a * .3, 1015, 90 - a + Math.sin(t * 8 + a) * 5, 90 - a * .5 + Math.sin(t * 8 - 1 + a) * 14, 330 * g * k, 34 * g, 3, hash(a + 3), 1, 10);
      embers(sparks1, t); mesh();
    } else if (t < CUT2) { deco(2); bird(shot2, t, 540, shot2.y(t)); mesh(); if (cam > -600) deco(3); M = { x: 0, y: 0, s: 1, m: 1 }; dustCloud(t); embers(sparks2, t); mesh(); }
    else { deco(4); bird(shot3, t, 540, shot3.y(t)); embers(sparks3, t); mesh(); }
  }
  // sub > 1 : flou de mouvement, moyenne de plusieurs instants pendant 1/120 s
  function draw(gl, t, sub = 1) {
    if (!G) init(gl); t = clamp(t, 0, DUR);
    const P = G.post, pass = (mode, src, dst, gain, b) => { into(dst); gl.useProgram(P.p); gl.bindVertexArray(G.none); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.x); gl.uniform1i(P.u('a'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (b || src).x); gl.uniform1i(P.u('b'), 1); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(P.u('mode'), mode); gl.uniform1f(P.u('gain'), gain); gl.uniform1f(P.u('time'), t); gl.uniform2f(P.u('px'), (mode === 1 ? .5 : 1) / src.w, (mode === 1 ? .5 : 1) / src.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    for (let i = 0; i < sub; i++) { scene(Math.min(DUR, t + i / sub / 120)); if (sub > 1) { if (i) gl.blendFunc(gl.ONE, gl.ONE); else gl.disable(gl.BLEND); pass(0, G.hdr, G.acc, 1 / sub); } }
    const src = sub > 1 ? G.acc : G.hdr, C = G.chain; gl.disable(gl.BLEND);
    C.forEach((r, i) => pass(1, i ? C[i - 1] : src, r, i ? 0 : 1));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = C.length - 1; i > 0; i--) pass(2, C[i], C[i - 1], .85);
    gl.disable(gl.BLEND); pass(3, src, null, ease(0, .35, t), C[0]);
  }

  // ---------- bande-son, calculée échantillon par échantillon ----------
  function sound(sr = 48000) {
    const n = sr * DUR, q = rng(21), T = 2 * Math.PI, nz = () => q() * 2 - 1;
    const bus = () => [new Float32Array(n), new Float32Array(n)], before = bus(), after = bus();
    const put = (b, t0, d, pan, f) => { const s = Math.round(t0 * sr), l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4); for (let i = 0; i < d * sr && s + i < n; i++) if (s + i >= 0) { const v = f(i / sr); b[0][s + i] += v * l; b[1][s + i] += v * r; } };
    const band = (f, Q) => { let lo = 0, bp = 0; return (x, t) => { const k = 2 * Math.sin(Math.PI * Math.min(f(t), sr / 7) / sr); lo += k * bp; bp += k * (x - lo - bp / Q); return bp; }; };
    const whoosh = (b, t0, d, peak, f0, f1, amp, pan = 0) => { const F = band(t => lerp(f0, f1, t < peak ? ease(0, peak, t) : 1 - ease(peak, d, t)), 1.1); put(b, t0, d, pan, t => F(nz(), t) * amp * (t < peak ? (t / peak) ** 2.2 : (1 - (t - peak) / (d - peak)) ** 2.4)); };
    const thump = (b, t0, f0, f1, dec, amp) => { let ph = 0; put(b, t0, dec * 5, 0, t => { ph += T * (f1 + (f0 - f1) * Math.exp(-t * 16)) / sr; return Math.sin(ph) * Math.exp(-t / dec) * amp * Math.min(1, t * 700); }); };
    const crackle = (b, a, z, rate, amp) => { for (let t = a; t < z; t += -Math.log(1 - q()) / rate) { const g = amp * (.2 + q() ** 3), F = band(() => 1400 + q() * 300 + g * 9000, 2.5); put(b, t, .018, q() * 1.6 - .8, u => F(nz(), u) * g * Math.exp(-u * 260)); } };
    // avant le silence
    crackle(before, .15, 4.15, 17, .26); { const F = band(() => 190, .8); put(before, 0, 4.2, 0, t => F(nz(), t) * .05 * ease(0, .8, t)); }
    PULSES.forEach((p, i) => { thump(before, p, 82, 46, .09, .42 + i * .08); thump(before, p + .17, 66, 40, .07, .22 + i * .05); });
    whoosh(before, 1.5, .6, .48, 300, 1500, .3); whoosh(before, 2.1, 1.35, .85, 160, 780, .55);
    whoosh(before, 3.15, .55, .27, 500, 2100, .42, .6); whoosh(before, 3.27, .55, .27, 480, 1900, .42, -.6);
    whoosh(before, 3.85, .36, .2, 220, 620, .3);  // il s'accroupit
    // après le silence
    thump(after, IMPACT, 125, 36, .3, 1.35); thump(after, IMPACT, 240, 70, .06, .5);
    { const F = band(t => 300 + 2600 * Math.exp(-t * 7), .7); put(after, IMPACT, 1.1, 0, t => F(nz(), t) * .75 * Math.exp(-t * 5.5)); }
    crackle(after, IMPACT + .03, 5.7, 60, .5); whoosh(after, 4.7, .9, .35, 260, 900, .34);
    whoosh(after, BEAT2 - .2, .75, .2, 260, 1300, .42); thump(after, BEAT2, 100, 40, .13, .4);
    whoosh(after, 5.6, .6, .25, 500, 1900, .3); whoosh(after, 6, .55, .35, 220, 900, .32);
    whoosh(after, BEAT3 - .2, .9, .2, 240, 1200, .5); thump(after, BEAT3, 105, 38, .2, .6);
    whoosh(after, 6.85, .9, .3, 700, 1500, .16, .4); crackle(after, 6.6, 7.75, 14, .3);
    [146.83, 220, 293.66, 369.99, 440].forEach((f, i) => [-.6, .6].forEach((pan, j) => put(after, 6.567 + i * .05, 1.43 - i * .05, pan, t => Math.sin(T * f * (1 + (j ? .0016 : -.0016)) * t) * .055 * ease(0, .5, t) / (1 + i * .15))));
    const room = b => b.map((x, ch) => { const out = Float32Array.from(x); [.0297, .0371, .0411, .0437].forEach((d, i) => { const L = Math.round((d + ch * .0011) * sr), y = new Float32Array(n); for (let k = L; k < n; k++) { y[k] = x[k - L] + y[k - L] * (.76 - i * .02); out[k] += y[k] * .07; } }); return out; });
    const A = room(before), B = room(after), s0 = Math.round(IMPACT * sr);
    return [0, 1].map(ch => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr; o[i] = Math.tanh((i < s0 ? A[ch][i] * (t < HUSH ? 1 - ease(HUSH - .12, HUSH, t) : 0) : B[ch][i]) * 1.05) * .92 * (1 - ease(7.6, 7.99, t)); } return o; });
  }
  return { W, H, DUR, draw, sound };
})();

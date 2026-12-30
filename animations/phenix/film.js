/* Le phénix — 8 s, vertical. Chaque image est une fonction pure du temps :
   film.draw(ctx, t) dessine l'instant t, film.sound(sr) calcule la bande-son. */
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
    scale: .72,
    wing: poses([
      [2, -62, -78, -88, 0], [2.95, -62, -78, -88, 0],
      [3.15, -72, -86, -94, 0],                  // se resserre avant d'ouvrir
      [3.58, 36, 20, 34, 1], [3.82, 28, 10, 20, 1], [3.92, 28, 10, 20, 1],
      [4.24, 60, 70, 82, 1], [4.4, 64, 76, 88, 1], // ailes armées
      [4.61, -34, -46, -60, 1], [4.8, -30, -50, -66, .95],
      [5.08, 58, 60, 72, .8], [5.18, 60, 66, 80, 1],
      [5.4, -34, -46, -60, 1], [5.54, -34, -50, -66, 1], [6, 45, 40, 30, .8]]),
    y: track([[2, 1660], [2.08, 1664], [3.1, 1190], [3.4, 1222], [3.88, 1214], [4.24, 1300], [4.44, 1306],
      [4.6, 1200], [4.75, 1030], [4.95, 815], [5.2, 600], [5.35, 500], [5.5, 240], [5.7, -360], [5.9, -1150], [6, -1600]]),
    tuck: track([[2, 1], [3, 1], [3.5, 0], [3.95, 0], [4.3, .62], [4.5, .66], [4.72, 0], [6, 0]]),
    look: track([[2, -35], [3.05, -35], [3.55, 14], [3.95, 10], [4.3, -6], [4.5, -8], [4.75, 52], [6, 58]]),
    lag: t => lerp(.12, .033, ease(3.85, 4.1, t))
  };
  const shot3 = {
    scale: .8,
    wing: poses([
      [5.5, 30, 30, 30, .8], [6.05, 40, 50, 62, .9], [6.3, 62, 74, 86, 1],
      [6.57, -32, -44, -58, 1], [6.7, -30, -46, -62, 1],
      [7.18, 56, 42, 56, 1], [7.45, 45, 29, 41, 1], [7.72, 48, 32, 45, 1], [8, 48, 32, 45, 1]]),
    y: track([[5.5, 2900], [6, 2280], [6.25, 1800], [6.45, 1560], [6.62, 1310], [6.85, 960], [7.18, 806], [7.5, 846], [7.8, 836], [8, 836]]),
    tuck: track([[5.5, 0], [6.3, .12], [6.7, 0], [8, 0]]),
    look: track([[5.5, 55], [6.7, 55], [7.35, 14], [7.6, 19], [8, 18]]),
    lag: () => .033
  };
  const camY = t => -900 * ease(4.7, 5.8, t);     // plan 2 : la seule caméra qui suit
  // Chaleur du poitrail : elle retombe avant l'envol, puis s'embrase.
  const heat = track([[2, .25], [2.3, .4], [3.3, .85], [3.8, .85], [4.3, .42], [4.56, .4], [4.64, 1.5], [5, 1.05], [5.4, 1.25], [6, 1], [6.5, 1], [6.62, 1.35], [7.1, 1.05], [7.6, .95], [8, .95]]);
  const pulse = t => PULSES.reduce((s, p, i) => s + (t < p ? .0 : Math.exp(-(t - p) * 5)) * ease(p - .1, p + .02, t) * (.75 + .25 * i), 0);

  // ---------- plume ----------
  const FIRE = [
    ['#ffd880', '#ff8f26', '#c93a0c', '#6d1208'], // rémiges
    ['#ffe6a4', '#ffa63a', '#e25a12', '#a52a0a'], // grandes couvertures
    ['#fff0c4', '#ffc45c', '#f5842a', '#cf4a10'], // petites couvertures
    ['#fff6dc', '#ffdc8c', '#ffae48', '#ea7420']];// marginales, corps
  function feather(c, x, y, a0, a1, L, wd, tone) {
    const N = 9, px = [], py = [], cx = x + Math.cos(a0) * L * .5, cy = y - Math.sin(a0) * L * .5;
    const ex = cx + Math.cos(a1) * L * .5, ey = cy - Math.sin(a1) * L * .5;
    for (let i = 0; i <= N; i++) { const s = i / N, r = 1 - s; px.push(r * r * x + 2 * r * s * cx + s * s * ex); py.push(r * r * y + 2 * r * s * cy + s * s * ey); }
    const left = [], right = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, j = Math.min(i, N - 1), dx = px[j + 1] - px[j], dy = py[j + 1] - py[j], q = Math.hypot(dx, dy) || 1;
      const w = wd * Math.sqrt(Math.min(1, s * 4 + .12)) * Math.pow(1 - Math.pow(s, 2.6), .8);
      left.push([px[i] - dy / q * w * .72, py[i] + dx / q * w * .72]); right.push([px[i] + dy / q * w, py[i] - dx / q * w]);
    }
    const g = c.createLinearGradient(x, y, ex, ey), f = FIRE[tone];
    g.addColorStop(0, f[0]); g.addColorStop(.3, f[1]); g.addColorStop(.72, f[2]); g.addColorStop(1, f[3]);
    c.beginPath(); left.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
    right.reverse().forEach(p => c.lineTo(p[0], p[1])); c.closePath();
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(70,8,4,.6)'; c.lineWidth = 1.6; c.stroke();
    if (tone < 3) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, ex, ey); c.strokeStyle = 'rgba(255,236,180,.42)'; c.lineWidth = tone ? 1.4 : 2.2; c.stroke(); }
  }

  // ---------- aile ----------
  const ARM = [118, 158, 104];
  const flightLen = track([[0, 340], [.16, 415], [.42, 350], [.65, 262], [1, 190]]);
  function joints(w, t) {
    const a = [w.arm(t), w.fore(t - .012), w.hand(t - .028)].map(rad), p = [[34, -44]];
    a.forEach((k, i) => p.push([p[i][0] + Math.cos(k) * ARM[i], p[i][1] - Math.sin(k) * ARM[i]]));
    return p;
  }
  const along = (p, u) => {                       // u : 0 = bout de l'aile, 1 = épaule
    let d = (1 - u) * (ARM[0] + ARM[1] + ARM[2]), i = 0;
    while (i < 2 && d > ARM[i]) d -= ARM[i++];
    const k = d / ARM[i]; return [lerp(p[i][0], p[i + 1][0], k), lerp(p[i][1], p[i + 1][1], k)];
  };
  function wing(c, w, t) {
    const p = joints(w, t), open = w.open(t);
    const dir = (u, tt) => lerp(w.hand(tt) + 6, -80, Math.pow(u, .82));
    const rows = [[19, 1, 25, 0, 0], [16, .56, 21, 1, .03], [14, .34, 17, 2, .05], [13, .19, 13, 3, .06]];
    for (const [n, len, wd, tone, off] of rows) for (let i = 0; i < n; i++) {
      const u = i / (n - 1), q = along(p, clamp(u * .97 + off * .3));
      const a = dir(u, t - .02 - .045 * (1 - u)), b = dir(u, t - .05 - .1 * (1 - u)); // le bout traîne
      feather(c, q[0], q[1], rad(a), rad(a + clamp(b - a, -52, 52)), flightLen(u) * len * lerp(.78, 1, open), wd * lerp(.8, 1, open), tone);
    }
  }

  // ---------- corps, tête, traîne ----------
  const speedUp = (s, t) => Math.max(0, (s.y(t - .02) - s.y(t + .02)) / .04);
  const spread = (s, t) => { let v = 0; for (let k = 0; k < 4; k++) v += 1 / (1 + speedUp(s, t - k * .03) / 420); return v / 4; };
  function tail(c, s, t) {
    const N = 16;
    for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
      const L = (820 - Math.abs(i) * 95) / N, pts = [[i * 5, 78]];
      for (let k = 1; k <= N; k++) {              // chaque segment répond plus tard que le précédent
        const tt = t - k * .034 - Math.abs(i) * .012, sp = spread(s, tt);
        const a = -90 + i * 11 * sp * (1 - k / N * .55) + Math.sin(tt * 5.2 - k * .24 + i * .9) * (4 + k * 1.1) * (.35 + sp * .65);
        const o = pts[k - 1]; pts.push([o[0] + Math.cos(rad(a)) * L, o[1] - Math.sin(rad(a)) * L]);
      }
      const e = pts[N], g = c.createLinearGradient(0, 78, e[0], e[1]);
      g.addColorStop(0, '#ffc860'); g.addColorStop(.25, '#ff8a24'); g.addColorStop(.7, '#b52e0a'); g.addColorStop(1, '#5c0f08');
      const A = [], B = [];
      pts.forEach((p, k) => {
        const n = pts[Math.min(k + 1, N)], m = pts[Math.max(k - 1, 0)], dx = n[0] - m[0], dy = n[1] - m[1], q = Math.hypot(dx, dy) || 1, f = k / N;
        const r = 7 + 5 * f + 17 * Math.exp(-(((f - .86) / .085) ** 2)), wd = f > .97 ? 1 : r;
        A.push([p[0] - dy / q * wd, p[1] + dx / q * wd]); B.push([p[0] + dy / q * wd, p[1] - dx / q * wd]);
      });
      const path = [...A, ...B.reverse()];
      c.beginPath(); path.forEach((p, k) => { const n = path[(k + 1) % path.length], mx = (p[0] + n[0]) / 2, my = (p[1] + n[1]) / 2; k ? c.quadraticCurveTo(p[0], p[1], mx, my) : c.moveTo(mx, my); });
      c.closePath(); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(70,8,4,.6)'; c.lineWidth = 1.5; c.stroke();
      c.beginPath(); pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = 'rgba(255,226,160,.35)'; c.lineWidth = 2; c.stroke();
      const o = pts[14]; c.fillStyle = '#ff9a34'; c.beginPath(); c.arc(o[0], o[1], 10, 0, 7); c.fill(); c.fillStyle = '#5c0f08'; c.beginPath(); c.arc(o[0], o[1], 4.5, 0, 7); c.fill();
    }
  }
  function body(c, s, t) {
    const k = s.tuck(t), hx = lerp(6, 40, k), hy = lerp(-232, -128, k), look = s.look(t);
    const spine = [[0, 122, 10], [0, 78, 40], [0, 26, 60], [0, -30, 61], [lerp(-3, -8, k), lerp(-92, -78, k), 40], [lerp(-9, -6, k), lerp(-150, -112, k), 26], [hx - 3, hy + 8, 25]];
    // aigrette : elle suit la tête en retard
    for (let i = 0; i < 5; i++) {
      const a = 168 - i * 17 + s.look(t - .1 - i * .02) * .8, b = a + (s.look(t - .2 - i * .02) - s.look(t - .1)) * .9 + 16 + Math.sin(t * 6 - i) * 4;
      feather(c, hx - 8, hy - 8, rad(a), rad(b), 92 - Math.abs(i - 2) * 12, 7, 2);
    }
    const S = []; for (let i = 0; i < spine.length - 1; i++) for (let j = 0; j < 6; j++) {
      const p = [spine[Math.max(0, i - 1)], spine[i], spine[i + 1], spine[Math.min(spine.length - 1, i + 2)]], u = j / 6;
      S.push([0, 1, 2].map(q => .5 * (2 * p[1][q] + (p[2][q] - p[0][q]) * u + (2 * p[0][q] - 5 * p[1][q] + 4 * p[2][q] - p[3][q]) * u * u + (3 * p[1][q] - p[0][q] - 3 * p[2][q] + p[3][q]) * u * u * u)));
    } S.push(spine.at(-1));
    const A = [], B = [];
    S.forEach((p, i) => { const n = S[Math.min(i + 1, S.length - 1)], m = S[Math.max(i - 1, 0)], dx = n[0] - m[0], dy = n[1] - m[1], q = Math.hypot(dx, dy) || 1; A.push([p[0] - dy / q * p[2], p[1] + dx / q * p[2]]); B.push([p[0] + dy / q * p[2], p[1] - dx / q * p[2]]); });
    const g = c.createRadialGradient(0, -30, 6, 0, -30, 200);
    g.addColorStop(0, '#fff3cf'); g.addColorStop(.22, '#ffcf78'); g.addColorStop(.55, '#f58a28'); g.addColorStop(1, '#c4460c');
    c.fillStyle = g; c.beginPath(); [...A, ...B.reverse()].forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    c.save(); c.clip();                           // écailles de plumes
    for (let r = 0; r < 15; r++) for (let j = -4; j <= 4; j++) {
      const x = j * 17 + (r % 2) * 8.5, y = 104 - r * 15; c.beginPath(); c.moveTo(x - 8, y - 8); c.quadraticCurveTo(x - 6, y + 5, x, y + 8); c.quadraticCurveTo(x + 6, y + 5, x + 8, y - 8);
      c.strokeStyle = `rgba(190,62,8,${.3 + .35 * clamp(Math.hypot(x, y + 30) / 130)})`; c.lineWidth = 1.8; c.stroke();
    } c.restore();
    c.save(); c.translate(hx, hy); c.rotate(-rad(look)); // tête de profil
    c.fillStyle = '#ffc561'; c.beginPath(); c.ellipse(0, 0, 32, 25, 0, 0, 7); c.fill();
    c.fillStyle = '#fff0c6'; c.beginPath(); c.moveTo(22, -15); c.quadraticCurveTo(58, -15, 66, 15); c.quadraticCurveTo(48, 5, 25, 9); c.closePath(); c.fill();
    c.fillStyle = '#d98324'; c.beginPath(); c.moveTo(24, 7); c.quadraticCurveTo(42, 6, 51, 13); c.quadraticCurveTo(36, 18, 20, 15); c.closePath(); c.fill();
    c.fillStyle = '#3a0a05'; c.beginPath(); c.moveTo(2, -5); c.quadraticCurveTo(12, -13, 22, -3); c.quadraticCurveTo(11, 3, 2, -5); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(13, -6, 2.2, 0, 7); c.fill();
    c.restore();
  }
  function bird(c, s, t, x, y) {
    c.save(); c.translate(x, y); c.scale(s.scale, s.scale);
    tail(c, s, t);
    wing(c, s.wing, t);
    c.save(); c.scale(-1, 1); wing(c, s.wing, t - s.lag(t)); c.restore();
    body(c, s, t); c.restore();
  }

  // ---------- décors tirés au sort une fois ----------
  const R = rng(7);
  const poly = r => { const n = 5 + (R() * 3 | 0), a0 = R() * 6; return Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 6.283, q = r * (.55 + R() * .6); return [Math.cos(a) * q, Math.sin(a) * q * .62]; }); };
  const macro = Array.from({ length: 900 }, () => { const x = R() * 1300 - 110, y = 560 + Math.pow(R(), .8) * 1450, d = Math.hypot(x - 540, (y - 1010) * 1.25); return { x, y, d, p: poly(22 + R() * 42 + (y - 500) * .025), v: R(), ph: R() * 6 }; })
    .filter(f => f.d > 40 + 22 * f.v && f.y > 1010 - 330 * Math.exp(-(((f.x - 540) / 520) ** 2)) + 40 * Math.sin(f.x * .011)).sort((a, b) => a.y - b.y);
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R() * .2, d = 62 + R() * 16; macro.push({ x: 540 + Math.cos(a) * d, y: 1012 + Math.sin(a) * d * .72, d: d + 6, p: poly(24 + R() * 12), v: R(), ph: R() * 6 }); }
  macro.push(...[[-22, -8], [20, 12], [6, -22], [-12, 22], [34, -14]].map(([x, y]) => ({ x: 540 + x, y: 1012 + y, d: 48, p: poly(17), v: .2, ph: x })));
  macro.sort((a, b) => a.y - b.y);
  const ash = Array.from({ length: 620 }, () => { const x = R() * W, y = Math.pow(R(), .7); return { x, y, p: poly(6 + y * 20), v: R() }; }).sort((a, b) => a.y - b.y);
  const stars = Array.from({ length: 170 }, () => [R() * W, R() * 2300 - 380, .5 + R() * 1.3, .08 + R() * .3]);
  const mound = x => 1545 - 150 * Math.exp(-(((x - 540) / 210) ** 2)) + 9 * Math.sin(x * .013) + 5 * Math.sin(x * .037);
  const ridge = (b, a, s) => x => b - a * (Math.sin(x * .0043 + s) * .5 + Math.sin(x * .0097 + s * 2) * .3 + Math.sin(x * .023 + s * 3) * .13);
  const clouds = Array.from({ length: 46 }, (_, i) => ({ x: R() * 1300 - 110, y: i < 34 ? 1480 + R() * 480 : 250 + R() * 900, r: 130 + R() * 200, v: R() }));

  // Braises : naissance, élan freiné par l'air, puis dérive.
  function ember(born, x, y, vx, vy, life, r, drag = 2.2, lift = 40) { return { born, x, y, vx, vy, life, r, drag, lift, ph: R() * 6 }; }
  const at = (e, a) => { const k = (1 - Math.exp(-e.drag * a)) / e.drag; return [e.x + e.vx * k + Math.sin(a * 3 + e.ph) * 10 * a, e.y + e.vy * k + e.lift * a * a]; };
  const fromWing = (s, t, spd, life, lift) => {
    const side = R() < .5 ? -1 : 1, p = along(joints(s.wing, t), R() * .7), a = rad(s.wing.hand(t) - R() * 60), L = (.3 + R() * .7) * 330;
    const x = 540 + side * (p[0] + Math.cos(a) * L) * s.scale, y = s.y(t) + (p[1] - Math.sin(a) * L) * s.scale;
    return ember(t, x, y, (R() - .5) * spd + side * spd * .3, (R() - .3) * spd, life * (.5 + R() * .7), 1.5 + R() * 3.2, 2.4, lift);
  };
  const sparks1 = Array.from({ length: 46 }, (_, i) => { const p = PULSES[i % 3] + R() * .14; return ember(p, 540 + (R() - .5) * 90, 1000, (R() - .5) * 260, -120 - R() * 420, .5 + R() * .8, 2 + R() * 3, 1.4, -30); });
  const sparks2 = [
    ...Array.from({ length: 70 }, () => { const t = 2.25 + R() * 1.1; return ember(t, 540 + (R() - .5) * 260, 1420, (R() - .5) * 260, -150 - R() * 420, .6 + R() * .9, 1.6 + R() * 3, 1.6, -20); }),
    ...Array.from({ length: 70 }, () => fromWing(shot2, 3.25 + R() * .8, 160, .9, 30)),
    ...Array.from({ length: 210 }, () => { const a = (R() - .5) * 2.9, v = 500 + R() * 2100; return ember(IMPACT, 540 + (R() - .5) * 170, 1405, Math.sin(a) * v, -Math.cos(a) * v * .75, .5 + R() * 1.1, 1.8 + R() * 4, 3, 210); }),
    ...Array.from({ length: 190 }, () => fromWing(shot2, 4.62 + R() * 1.15, 240, 1, 60))];
  const sparks3 = [
    ...Array.from({ length: 90 }, () => { const t = 6 + R() * .7; return ember(t - .1, 540 + (R() - .5) * 420, shot3.y(t) + 260, (R() - .5) * 260, -300 - R() * 500, .7 + R(), 1.6 + R() * 3, 2, 40); }),
    ...Array.from({ length: 200 }, () => fromWing(shot3, 6.35 + Math.pow(R(), 1.3) * .95, 330, 1.7, 48))];
  const dust = Array.from({ length: 44 }, (_, i) => ({ s: i % 2 ? 1 : -1, v: 250 + R() * 900, u: 20 + R() * 190, r: 60 + R() * 90, d: R() * .05, a: .3 + R() * .5 }));

  // ---------- pinceaux de lumière ----------
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const sprite = stops => { const c = mk(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(s => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; };
  let P, layer, small, tiny;
  function setup() {
    P = {
      glow: sprite([[0, 'rgba(255,170,70,1)'], [.25, 'rgba(255,110,30,.42)'], [.6, 'rgba(200,50,10,.1)'], [1, 'rgba(150,30,0,0)']]),
      hot: sprite([[0, 'rgba(255,246,214,1)'], [.35, 'rgba(255,190,90,.7)'], [1, 'rgba(255,90,10,0)']]),
      smoke: sprite([[0, 'rgba(255,255,255,.5)'], [.5, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]),
      grain: (() => { const c = mk(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256), q = rng(3); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = q() * 255; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; })()
    };
    P.puff = ['#1c1a26', '#5a2c1a', '#0d0f1b', '#2a1c22'].map(col => { const c = mk(128, 128), x = c.getContext('2d'); x.drawImage(P.smoke, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, 128, 128); return c; });
    layer = mk(1, 1); small = mk(1, 1); tiny = mk(1, 1);
  }
  const blob = (c, s, x, y, r, a, ry = r) => { if (a > .003) { c.globalAlpha = Math.min(1, a); c.drawImage(s, x - r, y - ry, r * 2, ry * 2); c.globalAlpha = 1; } };
  function embers(c, list, t) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const e of list) {
      const a = t - e.born; if (a < 0 || a > e.life) continue;
      const k = a / e.life, p = at(e, a), q = at(e, Math.max(0, a - .022)), al = Math.min(1, a * 30) * (1 - k) * (.75 + .25 * Math.sin(t * 24 + e.ph));
      c.strokeStyle = `rgba(255,${210 - 130 * k | 0},${120 - 100 * k | 0},${al})`; c.lineWidth = e.r * (1 - k * .5);
      c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(p[0] + .1, p[1]); c.stroke(); blob(c, P.glow, p[0], p[1], e.r * 6, al * .3);
    } c.restore();
  }
  const mix = (a, b, k) => `rgb(${a.map((v, i) => lerp(v, b[i], clamp(k)) | 0)})`;
  function flakes(c, list, light) {
    for (const f of list) {
      const [x, y, l] = light(f); c.fillStyle = mix([10 + f.v * 15, 10 + f.v * 14, 16 + f.v * 17], [255, 128, 44], l);
      c.beginPath(); f.p.forEach((p, i) => i ? c.lineTo(x + p[0], y + p[1]) : c.moveTo(x + p[0], y + p[1])); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(2,2,5,.55)'; c.lineWidth = 1.5; c.stroke();
    }
  }
  function sky(c, top, bot) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  function drawStars(c, dy) { c.fillStyle = '#aab4d6'; for (const s of stars) { c.globalAlpha = s[3]; c.fillRect(s[0], s[1] + dy, s[2] * 1.6, s[2] * 1.6); } c.globalAlpha = 1; }

  // Oiseau sur un calque à part, pour que lui seul rayonne.
  function glowingBird(c, s, t, x, y, h, clipTo) {
    const m = c.getTransform(), w = c.canvas.width, hh = c.canvas.height;
    if (layer.width !== w || layer.height !== hh) { layer.width = w; layer.height = hh; small.width = w >> 3; small.height = hh >> 3; tiny.width = w >> 5; tiny.height = hh >> 5; }
    const l = layer.getContext('2d'); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, w, hh); l.setTransform(m);
    bird(l, s, t, x, y);
    // loin du poitrail, tout s'assombrit
    l.globalCompositeOperation = 'source-atop'; const g = l.createRadialGradient(x, y - 25, 60, x, y - 25, 720), d = clamp(1.12 - h * .5, .3, .9);
    g.addColorStop(0, 'rgba(20,2,6,0)'); g.addColorStop(.3, `rgba(20,2,6,${d * .3})`); g.addColorStop(1, `rgba(16,2,8,${d})`); l.fillStyle = g; l.fillRect(-W, -H, W * 3, H * 3);
    if (clipTo) { l.globalCompositeOperation = 'destination-out'; clipTo(l); }
    for (const [cv, src] of [[small, layer], [tiny, small]]) { const k = cv.getContext('2d'); k.imageSmoothingQuality = 'high'; k.clearRect(0, 0, cv.width, cv.height); k.drawImage(src, 0, 0, cv.width, cv.height); }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingQuality = 'high';
    c.drawImage(layer, 0, 0); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, .2 * h); c.drawImage(small, 0, 0, w, hh); c.globalAlpha = Math.min(1, .4 * h); c.drawImage(tiny, 0, 0, w, hh); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.hot, x, y - 22, 125 * Math.sqrt(h), .2 * h); c.restore();
  }

  // ---------- plan 1 : la braise ----------
  function plan1(c, t) {
    const b = pulse(t), I = .3 + b * .85 + ease(1.55, 1.95, t) * .5, z = lerp(1, 1.13, ease(0, 2, t));
    sky(c, '#04050b', '#08070d'); c.save(); c.translate(540, 1010); c.scale(z, z); c.translate(-540, -1010);
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.glow, 540, 1000, 620, .24 * I); c.restore();
    c.fillStyle = '#ff7a1c'; c.globalAlpha = clamp(.45 + I * .5); c.beginPath(); c.ellipse(540, 1012, 74, 50, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    blob(c, P.hot, 540, 1010, 105, clamp(.35 + I * .6), 78);
    const fl = f => { const lift = Math.max(0, 1 - f.d / 260) * b * 20, l = I * .9 / (1 + (f.d / 105) ** 2.3); return [f.x + (f.x - 540) / f.d * lift, f.y - lift * .8 + Math.sin(t * 30 + f.ph) * lift * .06, l]; };
    flakes(c, macro.filter(f => f.y < 1040), fl);
    // première plume de feu, annonce du plan suivant
    const g = ease(1.5, 1.98, t); if (g > .01) { const a = 90 + Math.sin(t * 9) * 9; for (const [d, k] of [[22, .62], [-20, .7], [0, 1]]) feather(c, 540 + d * .5, 1022, rad(a - d), rad(a - d * 1.7 + Math.sin(t * 9 - 1) * 14), 300 * g * k, 24 * g * k, 2); }
    flakes(c, macro.filter(f => f.y >= 1040), fl);
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.glow, 540, 1000, 330 + 130 * b, .5 * I); blob(c, P.hot, 540, 1008, 90, .5 * I); c.restore();
    embers(c, sparks1, t); c.restore();
  }

  // ---------- plan 2 : l'éveil et l'envol ----------
  function plan2(c, t) {
    const cam = camY(t), h = heat(t), y = shot2.y(t), x = 540, up = clamp((1250 - y) / 1500), glow = h * (1 - up * .75);
    sky(c, '#04050c', '#0d0b16'); drawStars(c, -cam * .12);
    [[ridge(1400, 120, 1), '#0f0f1f', .3], [ridge(1490, 90, 4), '#0a0a15', .55]].forEach(([f, col, k]) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H * 2); for (let i = 0; i <= W; i += 20) c.lineTo(i, f(i) - cam * k); c.lineTo(W, H * 2); c.fill(); });
    c.save(); c.translate(0, -cam);
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.glow, x, Math.min(y, 1400), 760, .3 * h); c.restore();
    const ground = k => { k.fillStyle = '#000'; k.beginPath(); k.moveTo(0, H * 2); for (let i = 0; i <= W; i += 12) k.lineTo(i, mound(i)); k.lineTo(W, H * 2); k.fill(); };
    glowingBird(c, shot2, t, x + Math.sin(t * 2.1) * 3, y, h, y > 900 ? ground : null);
    c.fillStyle = '#07070c'; c.beginPath(); c.moveTo(0, H * 2); for (let i = 0; i <= W; i += 12) c.lineTo(i, mound(i)); c.lineTo(W, H * 2); c.fill();
    const blast = t < IMPACT ? 0 : ease(0, .5, t - IMPACT), fade = t < IMPACT ? 0 : Math.exp(-(t - IMPACT) * 3);
    flakes(c, ash, f => { const gy = lerp(mound(f.x) + 8, 1950, f.y), d = Math.hypot(f.x - 540, (gy - 1420) * 1.2); return [f.x + Math.sign(f.x - 540) * blast * 160 * Math.exp(-d / 240), gy, glow * .5 / (1 + (d / 170) ** 2)]; });
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.glow, 540, 1420, 330, .38 * glow + .5 * fade, 130); c.restore();
    if (t >= IMPACT) for (const d of dust) {      // le souffle couche la cendre
      const a = t - IMPACT - d.d; if (a < 0) continue; const k = (1 - Math.exp(-3 * a)) / 3, X = 540 + d.s * d.v * k * 1.6, Y = 1450 - d.u * k * 1.4, r = d.r * (1 + a * 2.6);
      blob(c, P.puff[1], X, Y, r, d.a * Math.exp(-a * 2.6) * 1.3, r * .6); blob(c, P.puff[0], X, Y + 20, r, d.a * Math.exp(-a * 2.2) * .5, r * .6);
    }
    embers(c, sparks2, t); c.restore();
  }

  // ---------- plan 3 : le ciel ----------
  function plan3(c, t) {
    const h = heat(t), y = shot3.y(t);
    sky(c, '#04050c', '#0b0a16'); drawStars(c, 60);
    c.save(); c.globalCompositeOperation = 'lighter'; blob(c, P.glow, 540, y, 900, .26 * h); c.restore();
    for (const k of clouds) {                     // les nuages ne s'éclairent qu'à son passage
      const l = h / (1 + (Math.hypot(k.x - 540, k.y - y) / 330) ** 2), low = k.y > 1400;
      blob(c, P.puff[2], k.x, k.y, k.r * 1.3, low ? .9 : .4, k.r * (low ? .7 : .3)); blob(c, P.puff[1], k.x, k.y - 14, k.r, l * (low ? .75 : .3), k.r * (low ? .42 : .2));
    }
    glowingBird(c, shot3, t, 540, y, h); embers(c, sparks3, t);
  }

  function draw(c, t) {
    if (!P) setup();
    t = clamp(t, 0, DUR); c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    (t < CUT1 - 1e-6 ? plan1 : t < CUT2 - 1e-6 ? plan2 : plan3)(c, t);
    const v = c.createRadialGradient(540, 960, 520, 540, 960, 1180); v.addColorStop(0, 'rgba(2,2,6,0)'); v.addColorStop(1, 'rgba(2,2,6,.72)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    const f = Math.round(t * 30), ox = f * 97 % 256, oy = f * 61 % 256; c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = .07; for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) c.drawImage(P.grain, x, y); c.restore();
    const o = 1 - ease(0, .35, t); if (o > 0) { c.fillStyle = `rgba(0,0,0,${o})`; c.fillRect(0, 0, W, H); }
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

// Rend le film en MP4 :  node render.cjs sortie.mp4      (ou : node render.cjs --planche planche.png)
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
(async () => {
  const sheet = process.argv[2] === '--planche', out = path.resolve(process.argv[sheet ? 3 : 2] || 'phenix.mp4');
  const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.addScriptTag({ path: path.join(__dirname, 'film.js') });
  if (sheet) {
    const ts = process.argv[4].split(',').map(Number);
    const u = await p.evaluate(ts => { const c = document.createElement('canvas'), w = 360, h = 640, n = Math.min(6, ts.length); c.width = w * n; c.height = h * Math.ceil(ts.length / n); const o = c.getContext('2d'), k = document.createElement('canvas'); k.width = 540; k.height = 960; const x = k.getContext('2d'); ts.forEach((t, i) => { film.draw(x, t); const X = i % n * w, Y = (i / n | 0) * h; o.drawImage(k, X, Y, w, h); o.fillStyle = '#fff'; o.font = '20px sans-serif'; o.fillText(t.toFixed(2), X + 10, Y + 26); }); return c.toDataURL('image/png'); }, ts);
    fs.writeFileSync(out, Buffer.from(u.split(',')[1], 'base64')); return b.close();
  }
  const pcm = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'phenix-')), 'son.f32');
  const s = await p.evaluate(() => { const [l, r] = film.sound(48000), f = new Float32Array(l.length * 2); l.forEach((v, i) => { f[2 * i] = v; f[2 * i + 1] = r[i]; }); const u = new Uint8Array(f.buffer); let z = ''; for (let i = 0; i < u.length; i += 32768) z += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(z); });
  fs.writeFileSync(pcm, Buffer.from(s, 'base64'));
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', pcm, '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-t', '8', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  await p.evaluate(() => { window.k = document.createElement('canvas'); k.width = 1080; k.height = 1920; window.x = k.getContext('2d'); });
  for (let i = 0; i < 240; i++) { const u = await p.evaluate(t => { film.draw(x, t); return k.toDataURL('image/jpeg', .96); }, i / 30); if (!ff.stdin.write(Buffer.from(u.split(',')[1], 'base64'))) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();
})();

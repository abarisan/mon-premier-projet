// Rend le film en MP4 :  node render.cjs sortie.mp4
// Les images sont calculées par 4 navigateurs en parallèle, avec flou de mouvement, puis assemblées avec le son.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const FPS = 30, N = 8 * FPS, JOBS = 4, out = path.resolve(process.argv[2] || 'phenix.mp4'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phenix-'));
const open = async () => { const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); await p.addScriptTag({ path: path.join(__dirname, 'film.js') }); return [b, p]; };
async function frames(job) {
  const [b, p] = await open();
  await p.evaluate(() => { window.k = document.createElement('canvas'); k.width = 1080; k.height = 1920; window.gl = k.getContext('webgl2', { preserveDrawingBuffer: true }); });
  for (let i = job; i < N; i += JOBS) {
    const t = i / FPS, sub = t < 2 ? 1 : t < 4.4 || t >= 7.4 ? 2 : 8; // plus d'échantillons quand ça va vite
    const u = await p.evaluate(([t, s]) => { film.draw(gl, t, s); return k.toDataURL('image/jpeg', .97); }, [t, sub]);
    fs.writeFileSync(path.join(dir, String(i).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64'));
  }
  await b.close();
}
async function audio() {
  const [b, p] = await open();
  const s = await p.evaluate(() => { const [l, r] = film.sound(48000), f = new Float32Array(l.length * 2); l.forEach((v, i) => { f[2 * i] = v; f[2 * i + 1] = r[i]; }); const u = new Uint8Array(f.buffer); let z = ''; for (let i = 0; i < u.length; i += 32768) z += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(z); });
  fs.writeFileSync(path.join(dir, 'son.f32'), Buffer.from(s, 'base64')); await b.close();
}
(async () => {
  await Promise.all([audio(), ...Array.from({ length: JOBS }, (_, j) => frames(j))]);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', path.join(dir, 'son.f32'), '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-t', '8', '-movflags', '+faststart', out], { stdio: 'inherit' });
  const code = await new Promise(r => ff.on('close', r)); fs.rmSync(dir, { recursive: true }); process.exit(code);
})().catch(e => { console.error(e); process.exit(1); });

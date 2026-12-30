// Rendert video.html Bild für Bild und legt die Bauchbinden darüber.
// node render.js <aufnahmeordner> <bauchbindenordner> <ausgabe.mp4>        ganzes Video
// node render.js <aufnahmeordner> - <ordner> --stills 1.5,8,20             nur Standbilder (Sekunden)
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');

const [AUF, BB, OUT] = process.argv.slice(2).map((v, i) => i < 3 && v !== '-' ? path.resolve(v) : v);
const si = process.argv.indexOf('--stills');
const STILLS = si > 0 ? process.argv[si + 1].split(',').map(Number) : null;
const fi = process.argv.indexOf('--frames');
const RANGE = fi > 0 ? process.argv[fi + 1].split('-').map(Number) : null;

(async () => {
  const data = {};
  for (const d of fs.readdirSync(AUF)) { const j = path.join(AUF, d, 'frames.json'); if (fs.existsSync(j)) data[d] = JSON.parse(fs.readFileSync(j)); }
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('Seite:', m.text()); });
  p.on('pageerror', e => console.log('Fehler:', e.message));
  await p.goto('file://' + path.join(__dirname, 'video.html'));
  await p.evaluate(([d, a]) => window.setData(d, a), [data, 'file://' + AUF]);
  await p.evaluate(() => window.ready);
  const FR = await p.evaluate(() => window.FRAMES);
  const segs = await p.evaluate(() => window.SEG.map(s => ({ k: s.k, t0: s.t0, d: s.d, src: s.src })));

  if (STILLS) {
    fs.mkdirSync(OUT, { recursive: true });
    for (const s of STILLS) {
      await p.evaluate(f => window.draw(f), Math.round(s * 30));
      await p.screenshot({ path: path.join(OUT, `still_${s}.jpg`), type: 'jpeg', quality: 85 });
    }
    await b.close(); return;
  }

  const [f0, f1] = RANGE || [0, FR];
  const roh = OUT.replace(/\.mp4$/, '_ohne_bauchbinden.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', roh], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t = Date.now();
  for (let f = f0; f < f1; f++) {
    await p.evaluate(f => window.draw(f), f);
    const buf = await p.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 90 === 0) console.log(`Frame ${f}/${f1} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await b.close();

  if (BB === '-') { fs.renameSync(roh, OUT); return; }
  // Bauchbinden: bb0 … bb9 gehören zu den Szenen 1 … 10 (App-Szenen und Buch)
  const args = ['-y', '-loglevel', 'error', '-i', roh];
  const cards = segs.map((s, i) => ({ ...s, i })).filter(s => s.k === 'app' || s.k === 'buch');
  cards.forEach((s, n) => args.push('-c:v', 'libvpx-vp9', '-itsoffset', (s.t0 - f0 / 30).toFixed(3), '-i', path.join(BB, `bb${n}.webm`)));
  let fc = '', last = '0:v';
  cards.forEach((s, n) => { fc += `[${last}][${n + 1}:v]overlay=eof_action=pass[v${n}];`; last = `v${n}`; });
  args.push('-filter_complex', fc.replace(/;$/, ''), '-map', `[${last}]`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  console.log('fertig:', OUT);
})().catch(e => { console.error(e); process.exit(1); });

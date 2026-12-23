// Nimmt die Kochbuch-App Bild für Bild auf (1080x1920, 30 fps).
// Aufruf: node capture.js <ausgabeordner>   (App muss unter http://localhost:8765/app/ laufen)
// Pro Szene entsteht <ausgabe>/<szene>/frames.json: Liste der Bilder je Frame + Tipp-Punkt (CSS-Pixel).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const OUT = path.resolve(process.argv[2] || 'aufnahme');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const BASE = 'http://localhost:8765/app/';
const FPS = 30, VW = 405, VH = 720;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1080 / VW, locale: 'de-DE' });
  let page = null;
  ctx.on('page', pg => { if (page && pg !== page) pg.close().catch(() => {}); });
  await ctx.route(/getbring|wa\.me|whatsapp/, r => r.abort());
  await ctx.addInitScript(() => {
    window.open = () => null;
    document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="http"]'); if (a) e.preventDefault(); }, true);
    window.print = () => {};
  });
  page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  const css = `::-webkit-scrollbar{display:none} *{scrollbar-width:none; caret-color:transparent}`;

  let scene, frames, n, last;
  async function start(name) {
    scene = name; frames = []; n = 0;
    fs.mkdirSync(path.join(OUT, name), { recursive: true });
  }
  async function shot() {
    const f = `${String(n++).padStart(4, '0')}.jpg`;
    await page.screenshot({ path: path.join(OUT, scene, f), type: 'jpeg', quality: 93 });
    last = f; return f;
  }
  async function snap(k = 1, tap = null) { const f = await shot(); for (let i = 0; i < k; i++) frames.push({ f, tap }); }
  const hold = (s, tap = null) => { for (let i = 0; i < Math.round(s * FPS); i++) frames.push({ f: last, tap }); };
  async function live(s) { for (let i = 0; i < Math.round(s * FPS); i++) await snap(); }
  async function goto(hash, wait = 700) {
    await page.goto(BASE + hash); await page.addStyleTag({ content: css }); await page.waitForTimeout(wait);
  }
  async function scrollTo(y, s) {
    const y0 = await page.evaluate(() => scrollY);
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    y = Math.max(0, Math.min(max, y));
    const k = Math.round(s * FPS);
    for (let i = 1; i <= k; i++) { await page.evaluate(v => window.scrollTo(0, v), y0 + (y - y0) * ease(i / k)); await snap(); }
  }
  // Element so scrollen, dass seine Oberkante bei `top` (CSS-px) im Bild liegt
  async function scrollToEl(sel, top, s) {
    const y = await page.$eval(sel, (el, t) => el.getBoundingClientRect().top + scrollY - t, top);
    await scrollTo(y, s);
  }
  async function center(sel) {
    const b = await page.locator(sel).first().boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
  // Tipp: Punkt erscheint (0,3 s), Klick, Punkt verblasst während die App reagiert
  async function tap(sel, after = 0.4, keep = true) {
    const c = await center(sel);
    const sy = await page.evaluate(() => scrollY);
    await snap();
    for (let i = 1; i <= 8; i++) frames.push({ f: last, tap: { ...c, p: i / 8, down: i > 5 } });
    await page.locator(sel).first().click();
    if (keep) { await page.waitForTimeout(20); await page.evaluate(v => window.scrollTo(0, v), sy); }
    const k = Math.round(after * FPS);
    for (let i = 0; i < k; i++) await snap(1, i < 8 ? { ...c, p: 1, fade: i / 8 } : null);
  }
  async function type(sel, text) {
    for (const ch of text) { await page.locator(sel).first().type(ch); await snap(3); }
  }
  function save(extra = {}) {
    fs.writeFileSync(path.join(OUT, scene, 'frames.json'), JSON.stringify({ fps: FPS, vw: VW, vh: VH, frames, ...extra }));
    console.log(scene, frames.length, 'Frames', (frames.length / FPS).toFixed(1) + ' s');
  }
  const want = s => !ONLY || ONLY.includes(s);

  // Ausgangslage: leerer Speicher
  await goto('#/'); await page.evaluate(() => localStorage.clear()); await goto('#/', 900);

  // 1 Start: Vorschlag für heute, Würfeln
  if (want('heute')) {
    await start('heute'); await goto('#/', 900);
    await snap(); hold(0.5);
    await scrollTo(250, 0.8); hold(0.3);
    await tap('#tipp-neu', 0.5); hold(0.4);
    await tap('#tipp-neu', 0.5); hold(0.6);
    await scrollTo(560, 0.9); hold(0.5);
    save();
  }

  // 2 Suche
  if (want('suche')) {
    await start('suche'); await goto('#/', 900);
    await snap(); hold(0.3);
    await tap('#q', 0.2);
    await type('#q', 'Feta'); hold(0.5);
    await scrollTo(380, 1.2); hold(0.6);
    save();
  }

  // 3 Rezept, Portionen
  if (want('rezept')) {
    await start('rezept'); await goto('#/r025', 900);
    await snap(); hold(0.7);
    await scrollToEl('[aria-label="Eine Portion mehr"]', 70, 1.1); hold(0.3);
    await tap('[aria-label="Eine Portion mehr"]', 0.35);
    await tap('[aria-label="Eine Portion mehr"]', 0.35); hold(0.3);
    await scrollToEl('h2', 20, 0.8); hold(0.7);
    save();
  }

  // 4 Klassisch / Thermomix
  if (want('varianten')) {
    await start('varianten'); await goto('#/r025', 900);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.$eval('.tabs', el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 120));
    await snap(); hold(0.4);
    await tap('[data-tab="klassisch"]', 0.4); hold(0.8);
    await tap('[data-tab="tm6"]', 0.4); hold(0.6);
    save();
  }

  // 5 Bewerten, Bildschirm an
  if (want('kochen')) {
    await start('kochen'); await goto('#/r025', 900);
    await page.$eval('.stars', el => window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 260));
    await snap(); hold(0.3);
    await tap('[aria-label="5 Sterne"]', 0.4); hold(0.5);
    await scrollToEl('#wake', 430, 1.0); hold(0.2);
    await tap('#wake', 0.4); hold(0.6);
    save();
  }

  // 6 Wochenvorschlag
  if (want('woche')) {
    await start('woche'); await goto('#/vorschlag', 900);
    await snap(); hold(0.3);
    await scrollToEl('#a-in', 250, 0.6);
    await tap('#a-in', 0.15);
    await type('#a-in', 'Feta');
    await page.press('#a-in', 'Enter'); await snap(5);
    await type('#a-in', 'Kürbis');
    await page.press('#a-in', 'Enter'); await snap(5); hold(0.2);
    await scrollToEl('.mgrid', 130, 0.7);
    await tap('[aria-label="Mittwoch Abendessen"]', 0.3);
    await tap('[aria-label="Samstag Mittagessen"]', 0.3);
    await scrollToEl('#a-go', 520, 0.6);
    await tap('#a-go', 1.0, false);
    await scrollTo(await page.evaluate(() => scrollY + 520), 1.4); hold(0.4);
    save();
  }

  // 7 Plan übernehmen, umsortieren per Ziehen
  if (want('umplanen')) {
    await start('umplanen');
    if (!(await page.$('#a-ok'))) throw new Error('erst Szene woche aufnehmen');
    await page.click('#a-ok'); await page.waitForTimeout(4500);   // Toast abwarten
    await page.addStyleTag({ content: css + ' #toast{display:none!important}' });
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200);
    await snap(); hold(0.5);
    await tap('#sortier', 0.4); hold(0.2);
    await scrollToEl('.day', 40, 0.5); hold(0.2);
    // Montag-Frühstück an den Griff fassen und auf Dienstag-Abend ziehen
    const g = await center('[data-grip]');
    const ziel = await page.$$eval('[data-slot]', els => { const e = els[3].getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; });
    await snap(); for (let i = 1; i <= 6; i++) frames.push({ f: last, tap: { ...g, p: i / 6, down: i > 3 } });
    await page.mouse.move(g.x, g.y); await page.mouse.down();
    const steps = 30;
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps), x = g.x + (ziel.x - 60 - g.x) * t, y = g.y + (ziel.y - g.y) * t;
      await page.mouse.move(x, y); await page.waitForTimeout(16); await snap(1, { x, y, p: 1, down: true });
    }
    hold(0.2, { x: ziel.x - 60, y: ziel.y, p: 1, down: true });
    await page.mouse.up(); await page.waitForTimeout(100);
    for (let i = 0; i < 8; i++) await snap(1, { x: ziel.x - 60, y: ziel.y, p: 1, fade: i / 8 });
    hold(0.7);
    await tap('#sortier', 0.3); hold(0.3);
    save();
  }

  // 8 Einkaufsliste und Bring!
  if (want('einkauf')) {
    await start('einkauf'); await goto('#/einkauf', 900);
    await page.addStyleTag({ content: '#toast{display:none!important}' });
    await snap(); hold(0.4);
    await tap('label.cb:nth-of-type(2)', 0.25);
    await tap('label.cb:nth-of-type(4)', 0.25);
    await scrollTo(900, 1.0);
    await scrollToEl('.rb', 200, 0.9); hold(0.2);
    await tap('.rb a.br', 0.5);
    await tap('.rb a.br >> nth=1', 0.5); hold(0.5);
    save();
  }

  // 9 Teilen / Drucken
  if (want('teilen')) {
    await start('teilen'); await goto('#/druck', 3000);
    await page.addStyleTag({ content: '#toast{display:none!important}' });
    await snap(); hold(0.5);
    await scrollTo(260, 1.0); hold(0.6);
    await scrollTo(0, 0.6);
    await tap('#d-wa', 0.4); hold(0.5);
    save();
  }

  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

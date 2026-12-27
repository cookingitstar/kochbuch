"use strict";
// Tagebuch: Tagesziel, Essen eintragen (Rezepte, Schnellauswahl, Suche, Barcode), Gewicht und Auswertung.
// Rechnet mit rechner.js, nutzt plan/rez/iso/toast … aus plan.js. Alles liegt lokal, sync.js gleicht auf Wunsch ab.

const TB_KEY = "kochbuch-tagebuch";
const MZ = MAHL.concat([{ k: "snack", n: "Snacks & Getränke", kurz: "Snacks", e: "🍿" }]);
const GRUPPEN = { rezept: "Eigene Rezepte", lebensmittel: "Sonstiges Essen", suess: "Süßes & süße Getränke", unterwegs: "Knabbern & Imbiss", alkohol: "Alkohol" };

// ---------- Speicher ----------
// eintraege: [{id, datum, mz, name, g, n, eh, w:[kcal,Eiweiß,Fett,KH,Alkohol] je Einheit (bei "g" je 100 g), rid?, plan?}]
// gewicht: {datum: {kg, bauch?}} · eigene: [{id, name, w, portion, g, ean?}] · ziele: {datum: {kcal,p,f,k}} · stueck: {rid: n} · profil
const TB_LEER = () => ({ eintraege: [], gewicht: {}, eigene: [], ziele: {}, stueck: {}, profil: null });
function ladeTb() {
  try { const j = JSON.parse(localStorage.getItem(TB_KEY)); return j && Array.isArray(j.eintraege) ? { ...TB_LEER(), ...j } : TB_LEER(); } catch (_) { return TB_LEER(); }
}
let tb = ladeTb();
function speichereTb() {
  try { localStorage.setItem(TB_KEY, JSON.stringify(tb)); } catch (_) { toast("Speichern hat nicht geklappt. Ist der Speicher voll?"); }
  if (typeof syncBald === "function") syncBald();
}
const tbState = { datum: null, tage: 7, wahl: null, form: null };

// ---------- Rechnen ----------
const NULLW = () => [0, 0, 0, 0, 0];
const mal = (w, f) => w.map(v => v * f);
const plus = (a, b) => a.map((v, i) => v + b[i]);
const faktorVon = e => e.eh === "g" ? e.n / 100 : e.n;
const werteVon = e => mal(e.w, faktorVon(e));
const summe = es => es.reduce((s, e) => plus(s, werteVon(e)), NULLW());
const amTag = ds => tb.eintraege.filter(e => e.datum === ds);
const rezWerte = r => r.nw ? [r.nw.kcal, r.nw.p, r.nw.f, r.nw.k, 0] : null;
// Geplante Gerichte, die noch nicht als gegessen eingetragen sind. "ich" = mein Anteil in Portionen.
const geplantAm = ds => sortiert(plan.filter(e => e.datum === ds && rez(e.rezept) && rezWerte(rez(e.rezept)) && !tb.eintraege.some(t => t.plan === e.id)));
const planWerte = e => mal(rezWerte(rez(e.rezept)), e.ich || 1);
function zielAm(ds) {
  const tage = Object.keys(tb.ziele).sort(); if (!tage.length) return null;
  return tb.ziele[tage.filter(d => d <= ds).pop() || tage[0]];
}
const gewichte = () => Object.entries(tb.gewicht).map(([datum, x]) => ({ datum, ...x })).filter(x => x.kg).sort((a, b) => a.datum.localeCompare(b.datum));
const letztesGewicht = () => { const g = gewichte(); return g.length ? g[g.length - 1].kg : null; };

// ---------- Anzeige ----------
const de = (v, st = 0) => (Math.round(v * 10 ** st) / 10 ** st).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: st });
const kommazahl = s => { const v = parseFloat(String(s).replace(/\s/g, "").replace(",", ".")); return Number.isFinite(v) ? v : null; };
const makroText = w => `${de(w[0])} kcal · ${de(w[1])} g Eiweiß · ${de(w[2])} g Fett · ${de(w[3])} g KH`;
const mengeText = e => e.txt ? e.txt : e.eh === "g" ? `${de(e.n)} g` : e.eh === "Portion" ? `${de(e.n, 2)} ${e.n === 1 ? "Portion" : "Portionen"}` : e.n === 1 ? e.eh : `${de(e.n, 2)} × ${e.eh}`;
const plusTage = (ds, n) => iso(tagN(parse(ds), n));
function tagName(ds) {
  const h = iso(heute());
  return ds === h ? "Heute" : ds === plusTage(h, -1) ? "Gestern" : ds === plusTage(h, 1) ? "Morgen" : wtName(parse(ds));
}
// Balken: gegessen (voll) + geplant (heller) gegen das Ziel. Über dem Ziel wird das Ziel zur Marke im Balken.
function balken(ist, geplant, ziel, klasse = "") {
  const max = Math.max(ziel, ist + geplant) || 1, pz = v => `${Math.min(100, v / max * 100).toFixed(1)}%`;
  return `<div class="bar ${klasse}${ist > ziel * 1.05 ? " drueber" : ""}"><i style="width:${pz(ist)}"></i><u style="width:${pz(geplant)}"></u>${ist + geplant > ziel * 1.005 ? `<b style="left:${pz(ziel)}"></b>` : ""}</div>`;
}
function makroZeile(name, ist, geplant, ziel, eiweiss) {
  const rest = ziel - ist;
  const info = eiweiss && rest <= 0 ? "✓ geschafft" : rest >= 0.5 ? `noch ${de(rest)} g` : ist > ziel * 1.05 ? `▲ ${de(-rest)} g zu viel` : "✓ passt";
  return `<div class="mk-z"><div class="mk-t"><b>${name}</b><span>${de(ist)} / ${de(ziel)} g</span></div>${balken(ist, geplant, ziel, eiweiss ? "gut" : "")}<small>${info}${geplant >= 0.5 ? ` · ${de(geplant)} g geplant` : ""}</small></div>`;
}

// ---------- Blatt von unten ----------
function blatt(titel, html, klasse = "") {
  closeSheet();
  const t = document.getElementById("toast"); if (t) t.classList.remove("show");
  const w = document.createElement("div"); w.id = "sheet-wrap";
  w.innerHTML = `<div class="dim" data-close></div><div class="sheet lang ${klasse}" role="dialog" aria-modal="true" aria-label="${esc(titel)}"><div class="grip"></div>
    <button class="x zu" data-close aria-label="Schließen">✕</button><h3>${esc(titel)}</h3>${html}</div>`;
  document.body.appendChild(w);
  w.querySelectorAll("[data-close]").forEach(b => b.onclick = closeSheet);
  return w;
}
const mzWahl = sel => `<div class="seg vier">${MZ.map(m => `<button class="${m.k === sel ? "sel" : ""}" data-mz="${m.k}"><b>${m.e}</b>${m.kurz}</button>`).join("")}</div>`;
function mzJetzt() { const h = new Date().getHours(); return h < 11 ? "fruehstueck" : h < 15 ? "mittag" : h < 17 || h > 21 ? "snack" : "abend"; }
const tagAktuell = () => tbState.datum || iso(heute());
function neuZeichnen() { if (/^#\/(tag|verlauf|ziele)/.test(location.hash)) route(); else updateNav(); }

function eintragen(e) {
  const neu = { id: uid(), datum: tagAktuell(), mz: mzJetzt(), ...e };
  tb.eintraege.push(neu); speichereTb(); return neu;
}
function loeschen(id) {
  const e = tb.eintraege.find(x => x.id === id); if (!e) return;
  tb.eintraege = tb.eintraege.filter(x => x.id !== id); speichereTb(); neuZeichnen();
  toast(`${e.name} entfernt`, "Rückgängig", () => { tb.eintraege.push(e); speichereTb(); neuZeichnen(); });
}

// Menge wählen und eintragen. x = Eintrag (neu ohne id oder bestehend). opt.planung: nur den eigenen Anteil im Plan ändern.
function mengenBlatt(x, opt = {}) {
  const e = { mz: mzJetzt(), datum: tagAktuell(), ...x }, r = e.rid ? rez(e.rid) : null;
  const gesamtStk = r ? (tb.stueck[r.id] || (r.nw && r.nw.stk && r.nw.stk[0]) || 0) : 0;
  const stkName = r && r.nw && r.nw.stk ? r.nw.stk[1] : "Stück";
  const f = { alsStk: !!(e.txt && e.stk && gesamtStk), ganz: gesamtStk || 8, stk: e.stk || 1 };
  const proStk = () => r.portionen / f.ganz; // Portionen je Stück
  const zeichne = () => {
    const w = werteVon(e), g = e.eh === "g";
    const wahl = g ? `<div class="row2"><label for="m-g">Menge in g oder ml</label><input id="m-g" class="feld kurz" inputmode="decimal" value="${de(e.n, 1).replace(/\./g, "")}"></div>
        <div class="q">${[...new Set([e.portion, 50, 100, 150, 200, 250].filter(Boolean))].slice(0, 6).map(v => `<button class="pill" data-g="${v}">${v === e.portion ? `Portion (${de(v)} g)` : de(v) + " g"}</button>`).join("")}</div>`
      : `${r && !opt.planung ? `<div class="tabs"><button class="pill" data-art="0" aria-pressed="${!f.alsStk}">Portionen</button><button class="pill" data-art="1" aria-pressed="${f.alsStk}">${esc(stkName)}</button></div>` : ""}
        ${f.alsStk ? `<div class="row2"><span>Gegessen</span><div class="step"><button data-s="-1" aria-label="Weniger">−</button><span>${de(f.stk, 1)}</span><button data-s="1" aria-label="Mehr">+</button></div></div>
          <div class="row2"><span>Das ganze Rezept ergab</span><div class="step"><button data-gz="-1" aria-label="Weniger">−</button><span>${f.ganz}</span><button data-gz="1" aria-label="Mehr">+</button></div></div>`
        : `<div class="row2"><span>${r ? "Mein Anteil" : esc(e.eh)}</span><div class="step"><button data-n="-1" aria-label="Weniger">−</button><span>${r ? mengeText({ eh: e.eh, n: e.n }) : `${de(e.n, 2)} ×`}</span><button data-n="1" aria-label="Mehr">+</button></div></div>`}
        ${r ? `<p class="muted">1 Portion = ${r.portionen === 1 ? "das ganze Rezept" : `1/${r.portionen} vom Rezept`}</p>` : ""}`;
    const b = blatt(e.name, `${wahl}${opt.planung ? "" : `<div class="lab">Mahlzeit</div>${mzWahl(e.mz)}`}
      <p class="summe" id="m-sum">${makroText(w)}</p>
      <button class="cta" id="m-ok">${opt.planung ? "Anteil übernehmen" : e.id ? "Speichern" : `${tagName(e.datum)} eintragen`}</button>
      ${e.id ? `<button class="pill weg" id="m-weg">🗑 Eintrag löschen</button>` : ""}`);
    b.querySelectorAll("[data-mz]").forEach(k => k.onclick = () => { e.mz = k.dataset.mz; zeichne(); });
    b.querySelectorAll("[data-n]").forEach(k => k.onclick = () => { const s = r ? 0.25 : 0.5; e.n = Math.max(s, Math.min(20, e.n + s * +k.dataset.n)); zeichne(); });
    b.querySelectorAll("[data-art]").forEach(k => k.onclick = () => { f.alsStk = k.dataset.art === "1"; e.n = f.alsStk ? f.stk * proStk() : 1; zeichne(); });
    b.querySelectorAll("[data-s]").forEach(k => k.onclick = () => { f.stk = Math.max(0.5, f.stk + 0.5 * +k.dataset.s); e.n = f.stk * proStk(); zeichne(); });
    b.querySelectorAll("[data-gz]").forEach(k => k.onclick = () => { f.ganz = Math.max(1, f.ganz + +k.dataset.gz); e.n = f.stk * proStk(); zeichne(); });
    const gi = b.querySelector("#m-g");
    const setzeG = () => { const v = kommazahl(gi.value); e.n = v > 0 ? v : 0; b.querySelector("#m-sum").textContent = makroText(werteVon(e)); };
    if (gi) gi.oninput = setzeG;
    b.querySelectorAll("[data-g]").forEach(k => k.onclick = () => { gi.value = k.dataset.g; setzeG(); });
    const weg = b.querySelector("#m-weg"); if (weg) weg.onclick = () => { closeSheet(); loeschen(e.id); };
    b.querySelector("#m-ok").onclick = () => {
      if (!(e.n > 0)) { toast("Bitte eine Menge eingeben."); return; }
      if (e.n > 5000 && e.eh === "g") { toast("Das sind über 5 kg. Stimmt die Menge?"); return; }
      if (opt.planung) { closeSheet(); opt.planung(e.n); return; }
      delete e.txt; delete e.stk;
      if (f.alsStk) { tb.stueck[r.id] = f.ganz; e.stk = f.stk; e.txt = `${de(f.stk, 1)} ${stkName}`; }
      if (e.id) tb.eintraege = tb.eintraege.map(y => y.id === e.id ? e : y); else eintragen(e);
      speichereTb(); closeSheet(); neuZeichnen();
      toast(`${e.name} ${e.id ? "geändert" : "eingetragen"} ✓`, /^#\/tag/.test(location.hash) ? null : "Zum Tagebuch", () => { location.hash = "#/tag"; });
    };
  };
  zeichne();
}
const ausRezept = (r, mehr = {}) => ({ name: r.name, g: "rezept", n: 1, eh: "Portion", w: rezWerte(r), rid: r.id, ...mehr });

// ---------- Essen hinzufügen ----------
let lmListe = null; // [[Name, kcal, Eiweiß, Fett, KH, Alkohol, Gruppe], …] je 100 g, wird erst bei Bedarf geladen
async function ladeLebensmittel() {
  if (lmListe) return lmListe;
  try { const res = await fetch("lebensmittel.json"); lmListe = res.ok ? await res.json() : []; } catch (_) { lmListe = []; }
  const j = lmListe; if (!j.length) lmListe = null; return j;
}
function zuletzt() {
  const seen = new Set();
  return tb.eintraege.slice().reverse().filter(e => { const k = e.rid || e.name + e.eh; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12);
}
// Eigene Rezepte und Lebensmittel zuerst, dann Schnellauswahl, dann der BLS. Ganze Wörter schlagen Zusammensetzungen.
function sucheEssen(q, liste) {
  const t = norm(q).split(/\s+/).filter(Boolean), treffer = [];
  const pruefe = (name, bonus, x, info) => {
    const n = norm(name), ws = n.split(/[\s,()/&-]+/); if (!t.every(y => y.length < 4 ? ws.some(w => w.startsWith(y)) : n.includes(y))) return;
    const s = bonus + (n === t.join(" ") ? 60 : 0) + (n.startsWith(t[0]) ? 20 : 0) + (n.split(/[\s,()/]+/).includes(t[0]) ? 25 : 0) + (/ roh$/.test(n) ? 4 : 0) - (/ mit | in /.test(n) ? 8 : 0) - n.length / 8;
    treffer.push({ s, x, info });
  };
  state.daten.forEach(r => { if (rezWerte(r)) pruefe(r.name, 80, () => ausRezept(r), () => `Rezept · ${de(r.nw.kcal)} kcal je Portion`); });
  tb.eigene.forEach(o => pruefe(o.name, 90, () => ausEigenem(o), () => `Eigenes · ${de(o.w[0])} kcal je 100 g`));
  SCHNELL.forEach(g => g.x.forEach(z => pruefe(z[0], 40, () => ausSchnell(z, g.g), () => `${z[1]} · ${de(z[2])} kcal`)));
  liste.forEach(z => pruefe(z[0], 0, () => ({ name: z[0], g: z[6], n: 100, eh: "g", w: z.slice(1, 6) }), () => `${de(z[1])} kcal je 100 g`));
  return treffer.sort((a, b) => b.s - a.s).slice(0, 40).map(y => ({ x: y.x(), info: y.info() }));
}
const ausSchnell = (z, g) => ({ name: z[0], g, n: 1, eh: z[1], w: z.slice(2, 7) });
const ausEigenem = o => ({ name: o.name, g: o.g, n: o.portion || 100, eh: "g", w: o.w, portion: o.portion });

function essenBlatt(mz, tab = "schnell") {
  if (mz) tbState.mz = mz;
  // Ohne gewählte Mahlzeit zählen Süßes und Alkohol als Snack, der Rest nach Uhrzeit.
  const ziel = g => ({ datum: tagAktuell(), mz: tbState.mz || (["suess", "alkohol"].includes(g) ? "snack" : mzJetzt()) });
  const tabs = [["schnell", "⚡ Schnell"], ["suche", "🔎 Suchen"], ["scan", "▥ Barcode"]];
  const kopf = `<div class="muted">${tagName(tagAktuell())}${tbState.mz ? " · " + MZ.find(m => m.k === tbState.mz).n : ""}</div>
    <div class="tabs">${tabs.map(([k, n]) => `<button class="pill" data-tab2="${k}" aria-pressed="${k === tab}">${n}</button>`).join("")}</div>`;
  let inhalt = "";
  if (tab === "schnell") inhalt = SCHNELL.map((g, gi) => `<div class="lab">${g.e} ${g.n}</div><div class="kach">${g.x.map((z, i) => `<button data-q="${gi}|${i}"><b>${esc(z[0])}</b><small>${esc(z[1])}</small><em>${de(z[2])} kcal</em></button>`).join("")}</div>`).join("");
  else if (tab === "suche") inhalt = `<label class="sr" for="e-q">Lebensmittel oder Rezept</label><div class="search"><input id="e-q" type="search" autocomplete="off" placeholder="z. B. Magerquark, Banane, Lasagne"></div><div id="e-liste"></div>
    <button class="pill" id="e-eigen">＋ Eigenes Lebensmittel anlegen</button>
    <p class="muted quelle">Nährwerte: <a href="https://www.blsdb.de" target="_blank" rel="noopener">Bundeslebensmittelschlüssel 4.0</a>, Max Rubner-Institut, <a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>, gekürzt und gerundet.</p>`;
  else inhalt = `<div class="scan"><video id="s-v" playsinline muted></video><i></i></div><p class="muted" id="s-info">Kamera startet …</p>
    <div class="row2"><label for="s-ean">Oder Nummer eintippen</label><input id="s-ean" class="feld" inputmode="numeric" autocomplete="off" placeholder="z. B. 4001234567890"></div><button class="cta" id="s-ok">Produkt suchen</button><p class="muted quelle">Produktdaten: <a href="https://de.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> (ODbL). Dorthin geht nur die Barcode-Nummer.</p>`;
  const b = blatt("Essen eintragen", kopf + inhalt, "hoch");
  b.querySelectorAll("[data-tab2]").forEach(k => k.onclick = () => essenBlatt(null, k.dataset.tab2));
  b.querySelectorAll("[data-q]").forEach(k => k.onclick = () => {
    const [gi, i] = k.dataset.q.split("|").map(Number), g = SCHNELL[gi];
    const e = eintragen({ ...ausSchnell(g.x[i], g.g), ...ziel(g.g) });
    closeSheet(); neuZeichnen(); toast(`${e.name} (${e.eh}) eingetragen ✓`, "Ändern", () => mengenBlatt(e));
  });
  if (tab === "suche") {
    const q = b.querySelector("#e-q"), l = b.querySelector("#e-liste"); let treffer = [];
    const zeichne = liste => {
      if (norm(q.value).length < 2) { treffer = zuletzt().map(e => ({ x: { name: e.name, g: e.g, n: e.n, eh: e.eh, w: e.w, ...(e.rid ? { rid: e.rid } : {}), ...(e.txt ? { txt: e.txt, stk: e.stk } : {}) }, info: `${mengeText(e)} · ${de(werteVon(e)[0])} kcal` })); }
      else treffer = sucheEssen(q.value, liste);
      l.innerHTML = (norm(q.value).length < 2 ? (treffer.length ? `<div class="lab">Zuletzt gegessen</div>` : `<p class="muted">Tippe mindestens 2 Buchstaben ein.</p>`) : treffer.length ? "" : `<p class="muted">Nichts gefunden. Versuch ein kürzeres Wort, scanne den Barcode oder lege es selbst an.</p>`)
        + treffer.map((t, i) => `<button class="tz" data-t="${i}"><b>${esc(t.x.name)}</b><small>${esc(t.info)}</small></button>`).join("");
      l.querySelectorAll("[data-t]").forEach(k => k.onclick = () => mengenBlatt({ ...treffer[+k.dataset.t].x, ...ziel(treffer[+k.dataset.t].x.g) }));
    };
    zeichne([]); q.oninput = () => zeichne(lmListe || []);
    ladeLebensmittel().then(j => { if (document.contains(q)) zeichne(j); });
    b.querySelector("#e-eigen").onclick = () => eigenesBlatt({ name: q.value.trim() }, ziel());
    q.focus();
  }
  if (tab === "scan") {
    const los = code => { scanStop(); produktHolen(code, ziel()); };
    const inp = b.querySelector("#s-ean");
    b.querySelector("#s-ok").onclick = () => { const c = inp.value.replace(/\D/g, ""); if (eanOk(c)) los(c); else toast("Die Nummer stimmt nicht. Bitte alle Ziffern unter dem Barcode eingeben."); };
    scanStart(b.querySelector("#s-v"), los).catch(err => { const i = b.querySelector("#s-info"); if (i) i.textContent = err && err.name === "NotAllowedError" ? "Kein Zugriff auf die Kamera. Erlaube sie in den Browser-Einstellungen oder tippe die Nummer ein." : "Keine Kamera gefunden. Tippe die Nummer unter dem Barcode ein."; });
  }
}

function eigenesBlatt(vor, ziel) {
  const fe = (id, l, v = "", einheit = "") => `<div class="row2"><label for="${id}">${l}</label><span class="mit"><input id="${id}" class="feld kurz" inputmode="decimal" value="${v}"> ${einheit}</span></div>`;
  const w = vor.w || [], zeig = v => v == null ? "" : de(v, 1).replace(/\./g, "");
  const b = blatt("Eigenes Lebensmittel", `<div class="muted">Die Werte stehen auf der Packung (je 100 g oder 100 ml).</div>
    <div class="row2"><label for="o-n">Name</label><input id="o-n" class="feld" value="${esc(vor.name || "")}"></div>
    ${fe("o-0", "Energie", zeig(w[0]), "kcal")}${fe("o-2", "Fett", zeig(w[2]), "g")}${fe("o-3", "Kohlenhydrate", zeig(w[3]), "g")}${fe("o-1", "Eiweiß", zeig(w[1]), "g")}${fe("o-p", "Übliche Portion", zeig(vor.portion), "g")}
    <div class="lab">Zählt als</div><div class="q" id="o-g">${Object.entries(GRUPPEN).filter(([k]) => k !== "rezept").map(([k, n]) => `<button class="pill" data-gr="${k}" aria-pressed="${k === (vor.g || "lebensmittel")}">${n}</button>`).join("")}</div>
    <button class="cta" id="o-ok">Speichern und Menge wählen</button>`, "hoch");
  let g = vor.g || "lebensmittel";
  b.querySelectorAll("[data-gr]").forEach(k => k.onclick = () => { g = k.dataset.gr; b.querySelectorAll("[data-gr]").forEach(y => y.setAttribute("aria-pressed", y === k)); });
  b.querySelector("#o-ok").onclick = () => {
    const v = i => kommazahl(b.querySelector("#o-" + i).value), name = b.querySelector("#o-n").value.trim();
    if (!name || v(0) == null) { toast("Name und Kalorien brauche ich mindestens."); return; }
    if (v(0) > 900 || (v(1) || 0) + (v(2) || 0) + (v(3) || 0) > 101) { toast("Das passt nicht zu 100 g. Bitte prüf die Werte."); return; }
    const mk = [v(0), v(1) || 0, v(2) || 0, v(3) || 0];
    // Alkohol steht nicht auf der Packung in Gramm: aus den übrigen Kalorien ableiten.
    const alk = g === "alkohol" ? Math.max(0, (mk[0] - mk[1] * 4 - mk[2] * 9 - mk[3] * 4) / 7) : 0;
    const o = { id: uid(), name, w: [...mk, Math.round(alk * 10) / 10], portion: v("p") || null, g, ...(vor.ean ? { ean: vor.ean } : {}) };
    tb.eigene.push(o); speichereTb(); mengenBlatt({ ...ausEigenem(o), ...ziel });
  };
}

// ---------- Barcode ----------
let scanStrom = null, scanEnde = null;
function scanStop() { if (scanEnde) { scanEnde(); scanEnde = null; } if (scanStrom) { scanStrom.getTracks().forEach(t => t.stop()); scanStrom = null; } }
function eanOk(c) {
  if (!/^(\d{8}|\d{12,13})$/.test(c)) return false;
  const z = c.split("").map(Number), p = z.pop();
  return (10 - z.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === p;
}
const ladeSkript = src => new Promise((ok, nein) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = nein; document.head.appendChild(s); });
async function scanStart(video, fertig) {
  scanStop();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("keine Kamera");
  const strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
  if (!document.contains(video)) { strom.getTracks().forEach(t => t.stop()); return; } // Blatt schon wieder zu
  scanStrom = strom; video.srcObject = strom; await video.play();
  const info = document.getElementById("s-info"); if (info) info.textContent = "Halte den Barcode in den Rahmen.";
  const treffer = c => { if (scanStrom === strom && eanOk(c)) { if (navigator.vibrate) navigator.vibrate(60); fertig(c); } };
  let nativ = false;
  try { nativ = "BarcodeDetector" in window && (await window.BarcodeDetector.getSupportedFormats()).includes("ean_13"); } catch (_) {}
  if (nativ) {
    const d = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a"] });
    const takt = setInterval(async () => { try { const r = await d.detect(video); if (r.length) treffer(r[0].rawValue); } catch (_) {} }, 250);
    scanEnde = () => clearInterval(takt);
  } else { // z. B. iPhone: Safari kann es nicht selbst
    if (!window.ZXingBrowser) await ladeSkript("vendor/zxing-browser.min.js");
    if (scanStrom !== strom) return;
    const st = await new window.ZXingBrowser.BrowserMultiFormatOneDReader().decodeFromVideoElement(video, r => { if (r) treffer(r.getText()); });
    if (scanStrom !== strom) st.stop(); else scanEnde = () => st.stop();
  }
}
function offGruppe(p, alk) {
  const t = (p.categories_tags || []).join(" ");
  if (alk > 0.8 || /alcoholic-beverages/.test(t) && !/non-alcoholic/.test(t)) return "alkohol";
  if (/sweet-snacks|chocolates|confectioneries|desserts|ice-creams|biscuits|sodas|sweetened-beverages/.test(t)) return "suess";
  if (/salty-snacks|crisps|fast-foods/.test(t)) return "unterwegs";
  return "lebensmittel";
}
// Produkt aus Open Food Facts in ein eigenes Lebensmittel umrechnen; null, wenn die Kalorien fehlen.
function ausOff(code, p) {
  const m = p.nutriments || {}, z = k => { const v = parseFloat(m[k]); return Number.isFinite(v) ? v : null; };
  const kcal = z("energy-kcal_100g") ?? (z("energy_100g") != null ? z("energy_100g") / 4.184 : null);
  const alk = (z("alcohol_100g") || 0) * 0.789; // % vol -> g
  const name = [p.product_name_de || p.product_name, (p.brands || "").split(",")[0]].filter(Boolean).join(", ");
  const runde = v => Math.round((v || 0) * 10) / 10;
  return { voll: kcal != null && !!name, o: { name, ean: code, g: offGruppe(p, alk), portion: parseFloat(p.serving_quantity) || null, w: [kcal == null ? null : Math.round(kcal), runde(z("proteins_100g")), runde(z("fat_100g")), runde(z("carbohydrates_100g")), runde(alk)] } };
}
async function produktHolen(code, ziel) {
  const da = tb.eigene.find(o => o.ean === code); if (da) { mengenBlatt({ ...ausEigenem(da), ...ziel }); return; }
  blatt("Produkt suchen", `<p class="muted">Suche ${esc(code)} bei Open Food Facts …</p>`);
  const wrap = document.getElementById("sheet-wrap"), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  let antwort = null, netz = true;
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_de,brands,nutriments,serving_quantity,categories_tags`, { signal: ctl.signal });
    if (res.ok) antwort = await res.json(); else if (res.status !== 404) netz = false;
  } catch (_) { netz = false; } finally { clearTimeout(t); }
  if (!document.contains(wrap)) return; // inzwischen geschlossen
  if (!netz) { eigenesBlatt({ ean: code }, ziel); toast("Open Food Facts ist gerade nicht erreichbar. Du kannst die Werte von der Packung eintippen."); return; }
  const r = antwort && antwort.product ? ausOff(code, antwort.product) : null;
  if (!r || !r.voll) { eigenesBlatt(r ? r.o : { ean: code }, ziel); toast(r ? "Zu diesem Produkt fehlen Werte. Bitte von der Packung ergänzen." : "Produkt nicht gefunden. Leg es einmal an, danach kennt es die App."); return; }
  const o = { id: uid(), ...r.o }; tb.eigene.push(o); speichereTb(); mengenBlatt({ ...ausEigenem(o), ...ziel });
}

// ---------- Gewicht ----------
function gewichtBlatt() {
  const ds = tagAktuell(), g = tb.gewicht[ds] || {}, vor = letztesGewicht();
  const b = blatt("Gewicht eintragen", `<div class="muted">${tagName(ds)}, ${kurzDatum(parse(ds))} Am besten morgens nach dem Aufstehen, immer gleich.</div>
    <div class="row2"><label for="g-kg">Gewicht</label><span class="mit"><input id="g-kg" class="feld kurz" inputmode="decimal" value="${g.kg ? de(g.kg, 1) : ""}" placeholder="${vor ? de(vor, 1) : ""}"> kg</span></div>
    <div class="row2"><label for="g-b">Bauchumfang (optional)</label><span class="mit"><input id="g-b" class="feld kurz" inputmode="decimal" value="${g.bauch ? de(g.bauch, 1) : ""}"> cm</span></div>
    <button class="cta" id="g-ok">Speichern</button>${g.kg ? `<button class="pill weg" id="g-weg">🗑 Eintrag löschen</button>` : ""}`);
  b.querySelector("#g-ok").onclick = () => {
    const kg = kommazahl(b.querySelector("#g-kg").value), bauch = kommazahl(b.querySelector("#g-b").value);
    if (!(kg >= 35 && kg <= 300)) { toast("Bitte ein Gewicht zwischen 35 und 300 kg eingeben."); return; }
    tb.gewicht[ds] = { kg, ...(bauch >= 40 && bauch <= 220 ? { bauch } : {}) }; speichereTb(); closeSheet(); neuZeichnen(); toast("Gewicht gespeichert ✓");
  };
  const w = b.querySelector("#g-weg"); if (w) w.onclick = () => { delete tb.gewicht[ds]; speichereTb(); closeSheet(); neuZeichnen(); };
  b.querySelector("#g-kg").focus();
}

// ---------- Tagesansicht ----------
// Rezepte, die in den Rest des Tages passen: viel Eiweiß zuerst, solange davon noch etwas fehlt.
function passtNoch(rest, restP, schon) {
  if (rest < 250) return [];
  return state.daten.filter(r => r.nw && !schon.has(r.id) && !r.nw.fehlt && r.nw.kcal <= rest * 1.05 && r.nw.kcal >= rest * 0.35 && !["Desserts", "Snacks & Süßes"].includes(r.kategorie))
    .map(r => ({ r, s: (restP > 15 ? Math.min(r.nw.p, restP) / restP : 0) * 2 + r.nw.kcal / rest + sterne(r) * 0.1 })).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.r);
}
// Ausgleich nach Feiern: Überschuss dieser Woche auf die restlichen Tage verteilen, aber höchstens 15 % pro Tag.
function wochenBilanz(ds) {
  const mo = iso(montagVon(parse(ds))); let ist = 0, soll = 0, n = 0;
  for (let i = 0; i < 7; i++) { const d = plusTage(mo, i); if (d >= ds) break; const es = amTag(d), z = zielAm(d); if (!es.length || !z) continue; ist += summe(es)[0]; soll += z.kcal; n++; }
  if (!n) return "";
  const diff = ist - soll, rest = 7 - (parse(ds).getDay() + 6) % 7, z = zielAm(ds), je = diff / rest;
  if (Math.abs(diff) < z.kcal * 0.05 * n) return `Diese Woche liegst du bisher genau im Plan.`;
  if (diff < 0) return `Diese Woche bist du bisher ${de(-diff)} kcal unter deinem Ziel. Du hast also etwas Luft.`;
  if (je <= z.kcal * 0.15) return `Diese Woche liegst du ${de(diff)} kcal über deinem Ziel. Mit ${de(rund(je, 10))} kcal weniger pro Tag bis Sonntag ist das ausgeglichen.`;
  return `Diese Woche liegst du ${de(diff)} kcal über deinem Ziel. Hak es ab und iss normal nach Plan weiter, hungern bringt nichts.`;
}

function renderTag(ds) {
  const h = iso(heute()); tbState.datum = ds === h ? null : ds; tbState.mz = null; planState.pick = null;
  const z = zielAm(ds), es = amTag(ds), ges = geplantAm(ds), ist = summe(es), gep = ges.reduce((s, e) => plus(s, planWerte(e)), NULLW());
  const rest = z ? z.kcal - ist[0] : 0, restPlan = rest - gep[0];
  const kopf = z ? `<section class="tziel${rest < -z.kcal * 0.05 ? " drueber" : ""}">
      <div class="zahl"><b>${de(Math.abs(rest))}</b><span>kcal ${rest >= 0 ? "übrig" : "über dem Ziel"}</span></div>
      <p>${de(ist[0])} von ${de(z.kcal)} kcal gegessen${gep[0] ? `, ${de(gep[0])} geplant` : ""}</p>${balken(ist[0], gep[0], z.kcal)}
      <div class="mks">${makroZeile("Eiweiß", ist[1], gep[1], z.p, true)}${makroZeile("Fett", ist[2], gep[2], z.f)}${makroZeile("Kohlenhydrate", ist[3], gep[3], z.k)}</div>
      ${ist[4] >= 1 ? `<p class="alk">🍺 Alkohol: ${de(ist[4])} g, das sind ${de(ist[4] * KCAL.a)} kcal ohne Nährwert</p>` : ""}</section>`
    : `<section class="tziel leer"><b>Wie viel darfst du am Tag essen?</b><p>Gib einmal Größe, Gewicht und Alltag ein. Danach siehst du hier deine Kalorien und Makros.</p><a class="cta" href="#/ziele">Tagesziel berechnen</a></section>`;
  const block = m => {
    const e1 = es.filter(e => e.mz === m.k), p1 = ges.filter(e => e.mahlzeit === m.k), s = summe(e1);
    return `<section class="day"><div class="dh">${m.e} ${m.n} ${s[0] ? `<span>${de(s[0])} kcal</span>` : ""}<button class="plusk" data-add2="${m.k}" aria-label="${m.n}: Essen eintragen">＋</button></div>
      ${e1.map(e => `<button class="ez" data-e="${e.id}"><span><b>${esc(e.name)}</b><small>${esc(mengeText(e))} · ${de(werteVon(e)[1])} g Eiweiß</small></span><em>${de(werteVon(e)[0])}</em></button>`).join("")}
      ${p1.map(e => `<div class="ez geplant"><button class="ant" data-ant="${e.id}"><b>${esc(rez(e.rezept).name)}</b><small>Geplant · ${mengeText({ eh: "Portion", n: e.ich || 1 })} für dich · ${de(planWerte(e)[0])} kcal</small></button><button class="gegessen" data-ok="${e.id}">✓ Gegessen</button></div>`).join("")}</section>`;
  };
  const gewicht = tb.gewicht[ds], tipps = z && ds >= h && restPlan >= 250 ? passtNoch(restPlan, z.p - ist[1] - gep[1], new Set([...es.map(e => e.rid), ...ges.map(e => e.rezept)])) : [];
  const alt = tb.profil && letztesGewicht() && Math.abs(letztesGewicht() - tb.profil.kg) >= 2;
  $app.innerHTML = `
    <div class="wk"><a class="wk-btn" href="#/tag/${plusTage(ds, -1)}" aria-label="Voriger Tag">‹</a><h1 class="tagh">${tagName(ds)} <span>${kurzDatum(parse(ds))}</span></h1><a class="wk-btn" href="#/tag/${plusTage(ds, 1)}" aria-label="Nächster Tag">›</a></div>
    ${ds !== h ? `<p class="mitte"><a class="pill klein" href="#/tag">Zu heute</a></p>` : ""}
    ${kopf}
    <button class="cta" id="t-neu">＋ Essen eintragen</button>
    <p class="row knoepfe"><button class="pill" id="t-kg">⚖️ ${gewicht ? de(gewicht.kg, 1) + " kg" : "Gewicht"}</button><a class="pill" href="#/verlauf">📈 Verlauf</a><a class="pill" href="#/ziele">🎯 Ziel</a></p>
    ${alt ? `<p class="note">Dein Gewicht hat sich seit der letzten Berechnung um ${de(Math.abs(letztesGewicht() - tb.profil.kg), 1)} kg geändert. <a href="#/ziele">Ziel neu berechnen</a></p>` : ""}
    ${z && ds <= h && wochenBilanz(ds) ? `<p class="note">${wochenBilanz(ds)}</p>` : ""}
    ${MZ.map(block).join("")}
    ${tipps.length ? `<h2>Passt heute noch rein</h2><p class="muted">Rezepte für die offenen ${de(restPlan)} kcal${z.p - ist[1] - gep[1] > 15 ? `, viel Eiweiß zuerst` : ""}:</p>${tipps.map(r => karte({ r, zt: [], nt: [], fehlt: [] })).join("")}`.replace("heute", ds === h ? "heute" : "an dem Tag") : ""}`;
  document.getElementById("t-neu").onclick = () => { tbState.mz = null; essenBlatt(null); };
  document.getElementById("t-kg").onclick = gewichtBlatt;
  $app.querySelectorAll("[data-add2]").forEach(b => b.onclick = () => essenBlatt(b.dataset.add2, b.dataset.add2 === "snack" ? "schnell" : "suche"));
  $app.querySelectorAll("[data-e]").forEach(b => b.onclick = () => mengenBlatt(tb.eintraege.find(e => e.id === b.dataset.e)));
  $app.querySelectorAll("[data-ok]").forEach(b => b.onclick = () => {
    const p = plan.find(e => e.id === b.dataset.ok), e = eintragen(ausRezept(rez(p.rezept), { n: p.ich || 1, datum: p.datum, mz: p.mahlzeit, plan: p.id }));
    neuZeichnen(); toast(`${e.name} eingetragen ✓`, "Ändern", () => mengenBlatt(e));
  });
  $app.querySelectorAll("[data-ant]").forEach(b => b.onclick = () => {
    const p = plan.find(e => e.id === b.dataset.ant);
    mengenBlatt(ausRezept(rez(p.rezept), { n: p.ich || 1 }), { planung: n => { p.ich = n; speicherePlan(); neuZeichnen(); } });
  });
}

// ---------- Ziel berechnen ----------
const PROFIL_START = { sex: "m", geburt: "", groesse: "", kg: "", zielgewicht: "", bauch: "", hals: "", huefte: "", kfa: "", alltag: 1.4, sport: 0, tempo: 20, formel: "haaf", eiweiss: 2, fett: 0.9, verbrauch: null };
function profilAusForm(f) {
  const n = k => typeof f[k] === "number" ? f[k] : kommazahl(f[k] ?? "");
  const p = { ...f }; ["groesse", "kg", "zielgewicht", "bauch", "hals", "huefte", "kfa"].forEach(k => { p[k] = n(k); });
  const fehler = [];
  if (!/^\d{4}-\d\d-\d\d$/.test(f.geburt)) fehler.push("Geburtsdatum"); else p.alter = alterAm(f.geburt, iso(heute()));
  if (!(p.groesse >= 130 && p.groesse <= 230)) fehler.push("Größe in cm");
  if (!(p.kg >= 35 && p.kg <= 300)) fehler.push("Gewicht in kg");
  if (p.zielgewicht != null && !(p.zielgewicht >= 35 && p.zielgewicht <= 300)) fehler.push("Zielgewicht in kg");
  if (p.kfa != null && !(p.kfa >= 3 && p.kfa <= 65)) fehler.push("Körperfett in %");
  if (!fehler.length && !(p.alter >= 18 && p.alter <= 100)) return { fehler: ["alter"] };
  return { p, fehler };
}
function gemessen() { return echterVerbrauch(tageMitEssen(42), gewichte().filter(g => g.datum >= plusTage(iso(heute()), -42))); }
function tageMitEssen(n) {
  const h = iso(heute()), res = [];
  for (let i = n - 1; i >= 0; i--) { const d = plusTage(h, -i), es = amTag(d); if (es.length) res.push({ datum: d, es, w: summe(es), kcal: summe(es)[0], ziel: zielAm(d) }); }
  return res;
}

function renderZiele() {
  if (!tbState.form) { const g = letztesGewicht(), p = tb.profil || {}; tbState.form = { ...PROFIL_START, ...p, ...(g ? { kg: g } : {}) }; }
  const f = tbState.form, m = gemessen();
  const wert = k => typeof f[k] === "number" ? de(f[k], 1).replace(/\./g, "") : esc(f[k] ?? "");
  const feld = (k, l, eh, zusatz = "") => `<div class="row2"><label for="z-${k}">${l}${zusatz ? `<small>${zusatz}</small>` : ""}</label><span class="mit"><input id="z-${k}" class="feld kurz" data-f="${k}" inputmode="decimal" value="${wert(k)}"> ${eh}</span></div>`;
  const wahl = (k, liste) => `<div class="wahl" role="radiogroup">${liste.map(x => `<label><input type="radio" name="z-${k}" data-r="${k}" value="${x.v}" ${String(f[k]) === String(x.v) ? "checked" : ""}><span><b>${x.n}</b>${x.h ? `<small>${x.h}</small>` : ""}</span></label>`).join("")}</div>`;
  $app.innerHTML = `<a class="back muted" href="#/tag">← Tagebuch</a><h1>Mein Tagesziel</h1>
    <p class="muted">Deine Angaben bleiben auf diesem Gerät${typeof syncAn === "function" && syncAn() ? " und in deinem eigenen Online-Speicher" : ""}.</p>
    <h2>Über dich</h2>
    <div class="row2"><span>Formel rechnen für<small>Die Formeln kennen nur diese zwei</small></span><div class="seg zwei"><button data-sex="m" class="${f.sex === "m" ? "sel" : ""}">Mann</button><button data-sex="w" class="${f.sex === "w" ? "sel" : ""}">Frau</button></div></div>
    <div class="row2"><label for="z-geburt">Geburtsdatum</label><input id="z-geburt" class="feld" type="date" data-f="geburt" value="${esc(f.geburt)}"></div>
    ${feld("groesse", "Größe", "cm")}${feld("kg", "Gewicht", "kg")}${feld("zielgewicht", "Zielgewicht", "kg", "danach richten sich Eiweiß und Fett")}
    <details ${f.bauch || f.hals || f.kfa ? "open" : ""}><summary>Körperfett (optional)</summary><p class="muted">Miss locker mit dem Maßband: Bauch auf Höhe des Nabels, Hals unter dem Kehlkopf. Hast du einen gemessenen Wert, trag ihn direkt ein.</p>
      ${feld("bauch", "Bauchumfang", "cm")}${feld("hals", "Halsumfang", "cm")}${f.sex === "w" ? feld("huefte", "Hüftumfang", "cm") : ""}${feld("kfa", "Körperfett gemessen", "%")}</details>
    <h2>Dein Alltag</h2>${wahl("alltag", ALLTAG)}
    <div class="lab">Sport (30–60 Min.)</div>${wahl("sport", SPORT)}
    <h2>Wie schnell?</h2>${wahl("tempo", TEMPO)}
    <h2>Rechenweg</h2><div id="z-formeln"></div>
    ${m ? `<div class="note"><b>Aus deinem Tagebuch gerechnet: ${de(m.kcal)} kcal Verbrauch pro Tag.</b><br>Du hast im Schnitt ${de(m.essen)} kcal gegessen und dabei ${de(Math.abs(m.proWoche), 2)} kg pro Woche ${m.proWoche <= 0 ? "abgenommen" : "zugenommen"} (${m.tage} Tage). Das ist genauer als jede Formel, wenn du vollständig einträgst.
      <p class="row"><button class="pill" id="z-mess" aria-pressed="${!!f.verbrauch}">${f.verbrauch ? "✓ Wird verwendet" : "Diesen Wert verwenden"}</button></p></div>` : ""}
    <details><summary>Eiweiß und Fett anpassen</summary>
      <div class="lab">Eiweiß je kg Zielgewicht</div><div class="q">${[1.6, 1.8, 2, 2.2].map(v => `<button class="pill" data-ew="${v}" aria-pressed="${f.eiweiss === v}">${de(v, 1)} g</button>`).join("")}</div>
      <div class="lab">Fett je kg Zielgewicht</div><div class="q">${[0.7, 0.8, 0.9, 1].map(v => `<button class="pill" data-fe="${v}" aria-pressed="${f.fett === v}">${de(v, 1)} g</button>`).join("")}</div>
      <p class="muted">Viel Eiweiß schützt beim Abnehmen die Muskeln und macht satt. Der Rest der Kalorien wird mit Kohlenhydraten aufgefüllt.</p></details>
    <div id="z-erg" aria-live="polite"></div>
    <p class="muted">Das sind Schätzwerte und kein ärztlicher Rat. Bei Vorerkrankungen, Medikamenten, einer Essstörung, in Schwangerschaft oder Stillzeit sprich bitte vorher mit einer Ärztin oder einem Arzt.</p>
    <p class="row weiter"><a class="pill" href="#/sync">🔄 Handy & PC abgleichen, Daten sichern</a></p>`;
  const rechne = () => {
    const { p, fehler } = profilAusForm(f), fo = document.getElementById("z-formeln"), er = document.getElementById("z-erg");
    const ok = !fehler.length;
    fo.innerHTML = `<div class="wahl" role="radiogroup">${FORMELN.map(x => { const v = ok ? ruheumsatz(p, x.k) : null; return `<label class="${x.ffm && ok && !v ? "aus" : ""}"><input type="radio" name="z-formel" value="${x.k}" ${f.formel === x.k ? "checked" : ""} ${x.ffm && ok && !v ? "disabled" : ""}><span><b>${x.n}</b><small>${x.hinweis}</small></span><em>${v ? de(v) + " kcal" : "–"}</em></label>`; }).join("")}</div>
      <p class="muted">Das ist dein Verbrauch in völliger Ruhe. ten Haaf wurde an Freizeitsportlern zwischen 18 und 35 entwickelt. Bist du älter oder trainierst wenig, rechnet sie eher zu hoch. Mifflin ist dann vorsichtiger.</p>`;
    fo.querySelectorAll("input").forEach(i => i.onchange = () => { f.formel = i.value; rechne(); });
    if (!ok) { er.innerHTML = `<p class="note">${fehler[0] === "alter" ? "Der Rechner ist für Erwachsene ab 18 gedacht. Bitte prüf das Geburtsdatum." : `Mir fehlt noch: ${fehler.join(", ")}.`}</p>`; return; }
    const z = berechneZiel(p), b = bmi(p.kg, p.groesse), kf = kfa(p), an = v => Math.round(v / z.kcal * 100);
    er.innerHTML = `<section class="tziel erg"><div class="zahl"><b>${de(z.kcal)}</b><span>kcal pro Tag</span></div>
        <div class="drei"><div><b>${z.p} g</b>Eiweiß<small>${an(z.p * 4)} %</small></div><div><b>${z.f} g</b>Fett<small>${an(z.f * 9)} %</small></div><div><b>${z.k} g</b>Kohlenhydrate<small>${an(z.k * 4)} %</small></div></div>
        <p>Verbrauch rund ${de(rund(z.umsatz, 10))} kcal${p.verbrauch ? " (aus deinem Tagebuch)" : ""}${z.defizit > 20 ? `, also ${de(rund(z.defizit, 10))} kcal Defizit. Das sind etwa ${de(z.proWoche, 1)} kg weniger pro Woche${z.wochen ? `, rechnerisch ${z.wochen} Wochen bis ${de(p.zielgewicht, 1)} kg` : ""}.` : "."}</p>
        <p>BMI ${de(b, 1)} (${bmiText(b)})${kf ? ` · Körperfett ${p.kfa ? "" : "ca. "}${de(kf)} %` : ""}${p.bauch ? ` · Bauch zu Größe ${de(p.bauch / p.groesse, 2)} (${p.bauch / p.groesse < 0.5 ? "gut, unter 0,5" : "Ziel: unter 0,5"})` : ""}</p>
        ${z.hinweise.map(t => `<p class="warn">⚠ ${t}</p>`).join("")}
        <button class="cta" id="z-ok">Ziel speichern</button></section>`;
    document.getElementById("z-ok").onclick = () => {
      const { alter, ...rest } = p; tb.profil = rest;
      tb.ziele[iso(heute())] = { kcal: z.kcal, p: z.p, f: z.f, k: z.k };
      if (tb.gewicht[iso(heute())]) tb.gewicht[iso(heute())].kg = p.kg; else if (letztesGewicht() !== p.kg) tb.gewicht[iso(heute())] = { kg: p.kg };
      tbState.form = null; speichereTb(); location.hash = "#/tag"; toast("Tagesziel gespeichert ✓");
    };
  };
  const neu = () => { const y = scrollY; renderZiele(); window.scrollTo(0, y); };
  $app.querySelectorAll("[data-f]").forEach(i => i.oninput = () => { f[i.dataset.f] = i.value; rechne(); });
  $app.querySelectorAll("[data-r]").forEach(i => i.onchange = () => { f[i.dataset.r] = +i.value; rechne(); });
  $app.querySelectorAll("[data-sex]").forEach(b => b.onclick = () => { f.sex = b.dataset.sex; neu(); });
  const pillen = (attr, k) => $app.querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => { f[k] = +b.dataset[attr]; $app.querySelectorAll(`[data-${attr}]`).forEach(x => x.setAttribute("aria-pressed", x === b)); rechne(); });
  pillen("ew", "eiweiss"); pillen("fe", "fett");
  const mb = document.getElementById("z-mess"); if (mb) mb.onclick = () => { f.verbrauch = f.verbrauch ? null : m.kcal; neu(); };
  rechne();
}

// ---------- Verlauf ----------
function kcalDiagramm(tage, von, n) {
  const B = 340, H = 150, u = 18, max = Math.max(...tage.map(t => t.kcal), ...tage.map(t => t.ziel ? t.ziel.kcal : 0), 1000) * 1.08;
  const y = v => (H - u) * (1 - v / max) + 4, bw = B / n, b = Math.min(24, bw - 2);
  const nach = Object.fromEntries(tage.map(t => [t.datum, t]));
  let s = "", linie = "", vorY = null;
  for (let i = 0; i < n; i++) {
    const d = plusTage(von, i), t = nach[d], x = i * bw + (bw - b) / 2, dt = parse(d), z = zielAm(d);
    if (t) {
      const oben = y(t.kcal), grund = H - u + 4, ueber = z && t.kcal > z.kcal * 1.05;
      s += `<path class="${ueber ? "ueber" : "ok"}" d="M${x} ${grund}V${oben + 4}q0-4 4-4h${Math.max(0, b - 8)}q4 0 4 4V${grund}z"/>`;
    }
    s += `<rect class="hit" x="${i * bw}" y="0" width="${bw}" height="${H}" data-tag="${d}"/>`;
    if (n <= 7 || dt.getDay() === 1) s += `<text x="${i * bw + bw / 2}" y="${H}">${n <= 7 ? WT_KURZ[(dt.getDay() + 6) % 7] : kurzDatum(dt)}</text>`;
    if (z) { const yy = y(z.kcal); linie += `${vorY == null ? "M" : "L"}${i * bw} ${yy}L${(i + 1) * bw} ${yy}`; vorY = yy; }
  }
  return `<svg class="dia" viewBox="0 0 ${B} ${H + 4}" role="img" aria-label="Kalorien pro Tag gegen das Ziel, Zahlen in der Tabelle darunter">${s}<path class="soll" d="${linie}"/></svg>`;
}
function gewichtDiagramm(g) {
  const t = gewichtsTrend(g), B = 340, H = 140, x0 = tagNr(t[0].datum), sp = Math.max(1, tagNr(t[t.length - 1].datum) - x0);
  const alle = t.flatMap(p => [p.kg, p.trend]), lo = Math.floor(Math.min(...alle) - 0.5), hi = Math.ceil(Math.max(...alle) + 0.5);
  const x = p => 30 + (tagNr(p.datum) - x0) / sp * (B - 42), y = v => 6 + (H - 28) * (1 - (v - lo) / (hi - lo));
  const gitter = [lo, (lo + hi) / 2, hi].map(v => `<path class="gitter" d="M30 ${y(v)}H${B}"/><text class="li" x="24" y="${y(v) + 3}">${de(v, 1)}</text>`).join("");
  return `<svg class="dia" viewBox="0 0 ${B} ${H}" role="img" aria-label="Gewichtsverlauf, Zahlen in der Tabelle darunter">${gitter}
    <path class="trend" d="${t.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)} ${y(p.trend).toFixed(1)}`).join("")}"/>${t.map(p => `<circle cx="${x(p).toFixed(1)}" cy="${y(p.kg).toFixed(1)}" r="4"><title>${kurzDatum(parse(p.datum))} ${de(p.kg, 1)} kg</title></circle>`).join("")}
    <text x="30" y="${H - 2}" style="text-anchor:start">${kurzDatum(parse(t[0].datum))}</text><text x="${B - 4}" y="${H - 2}" style="text-anchor:end">${kurzDatum(parse(t[t.length - 1].datum))}</text></svg>`;
}
function renderVerlauf() {
  const n = tbState.tage, h = iso(heute()), von = plusTage(h, -(n - 1)), alle = tageMitEssen(n), g = gewichte().filter(x => x.datum >= plusTage(h, -Math.max(n, 30) + 1));
  // Der heutige Tag läuft noch und würde den Schnitt drücken: nur mitzählen, wenn es sonst nichts gibt.
  const fertig = alle.filter(t => t.datum !== h), tage = fertig.length ? fertig : alle, ohneHeute = fertig.length > 0 && fertig.length < alle.length;
  const mitZiel = tage.filter(t => t.ziel), schnitt = i => tage.reduce((s, t) => s + t.w[i], 0) / (tage.length || 1);
  const soll = k => mitZiel.reduce((s, t) => s + t.ziel[k], 0) / (mitZiel.length || 1);
  const urteil = (ist, ziel, eh, eiweiss) => { const d = ist - ziel; return Math.abs(d) <= ziel * 0.07 || (eiweiss && d > 0) ? `<td class="gut">✓ passt</td>` : d > 0 ? `<td class="hoch">▲ ${de(d)} ${eh} zu viel</td>` : `<td class="tief">▼ ${de(-d)} ${eh} zu wenig</td>`; };
  const grp = {}; let ges = 0; tage.forEach(t => t.es.forEach(e => { const k = werteVon(e)[0]; grp[e.g] = (grp[e.g] || 0) + k; ges += k; }));
  const gl = Object.entries(grp).sort((a, b) => b[1] - a[1]), extra = (grp.suess || 0) + (grp.unterwegs || 0) + (grp.alkohol || 0);
  const we = mitZiel.filter(t => [0, 5, 6].includes(parse(t.datum).getDay())), wo = mitZiel.filter(t => ![0, 5, 6].includes(parse(t.datum).getDay()));
  const mittel = l => l.reduce((s, t) => s + t.kcal, 0) / l.length, saetze = [];
  if (mitZiel.length) { const u = mitZiel.filter(t => t.kcal > t.ziel.kcal * 1.05).length; saetze.push(u ? `An ${u} von ${mitZiel.length} Tagen lagst du über deinem Ziel.` : `An keinem der ${mitZiel.length} Tage lagst du über deinem Ziel.`); }
  if (extra > ges * 0.05) saetze.push(`Süßes, Knabbereien und Alkohol machen ${de(extra / tage.length)} kcal pro Tag aus, das sind ${de(extra / ges * 100)} % von allem.`);
  if (we.length && wo.length && mittel(we) > mittel(wo) * 1.1) saetze.push(`Von Freitag bis Sonntag isst du im Schnitt ${de(mittel(we) - mittel(wo))} kcal mehr als unter der Woche.`);
  const zeile = (nm, i, k, eh, ew) => `<tr><th>${nm}</th><td>${de(schnitt(i))}</td><td>${de(soll(k))}</td>${urteil(schnitt(i), soll(k), eh, ew)}</tr>`;
  $app.innerHTML = `<a class="back muted" href="#/tag">← Tagebuch</a><h1>Verlauf</h1>
    <div class="tabs">${[7, 30, 90].map(v => `<button class="pill" data-n="${v}" aria-pressed="${v === n}">${v} Tage</button>`).join("")}</div>
    ${tage.length ? `
      <h2>Kalorien pro Tag</h2>${kcalDiagramm(alle, von, n)}<p class="leg"><span><i class="ok"></i>im Ziel</span><span><i class="ueber"></i>über dem Ziel</span><span><i class="soll"></i>Tagesziel</span></p>
      <p class="muted" id="v-info">Tippe auf einen Balken für die Einzelheiten.</p>
      ${saetze.length ? `<div class="note">${saetze.map(s => `<p>${s}</p>`).join("")}</div>` : ""}
      ${mitZiel.length ? `<h2>Zu viel, zu wenig?</h2><p class="muted">Schnitt aus ${tage.length} ${tage.length === 1 ? "Tag" : "Tagen"} mit Einträgen${ohneHeute ? ", heute zählt noch nicht mit" : ""}</p>
        <table class="tab"><thead><tr><th></th><th>Gegessen</th><th>Ziel</th><th></th></tr></thead><tbody>${zeile("Kalorien", 0, "kcal", "kcal")}${zeile("Eiweiß, g", 1, "p", "g", true)}${zeile("Fett, g", 2, "f", "g")}${zeile("Kohlenhydrate, g", 3, "k", "g")}</tbody></table>` : `<p class="note"><a href="#/ziele">Berechne dein Tagesziel</a>, dann siehst du hier auch, was zu viel und was zu wenig war.</p>`}
      <h2>Woher kommen die Kalorien?</h2>${gl.map(([k, v]) => `<div class="mk-z"><div class="mk-t"><b>${GRUPPEN[k] || k}</b><span>${de(v / tage.length)} kcal/Tag · ${de(v / ges * 100)} %</span></div><div class="bar"><i style="width:${(v / gl[0][1] * 100).toFixed(1)}%"></i></div></div>`).join("")}
      <details><summary>Alle Tage als Tabelle</summary><table class="tab"><thead><tr><th>Tag</th><th>kcal</th><th>Eiweiß</th><th>Fett</th><th>KH</th><th>Alkohol</th></tr></thead><tbody>${alle.slice().reverse().map(t => `<tr><th><a href="#/tag/${t.datum}">${WT_KURZ[(parse(t.datum).getDay() + 6) % 7]} ${kurzDatum(parse(t.datum))}</a></th>${t.w.map(v => `<td>${de(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></details>`
    : `<p class="muted">In diesem Zeitraum gibt es noch keine Einträge. <a href="#/tag">Zum Tagebuch</a></p>`}
    <h2>Gewicht</h2>${g.length >= 2 ? `${gewichtDiagramm(g)}<p class="muted">Punkte sind Wiegungen, die Linie ist der Trend. Auf den Trend kommt es an, einzelne Tage schwanken durch Wasser und Salz.</p>
      <details><summary>Alle Wiegungen</summary><table class="tab"><tbody>${g.slice().reverse().map(x => `<tr><th>${kurzDatum(parse(x.datum))}</th><td>${de(x.kg, 1)} kg</td><td>${x.bauch ? de(x.bauch, 1) + " cm Bauch" : ""}</td></tr>`).join("")}</tbody></table></details>`
    : `<p class="muted">Ab zwei Wiegungen siehst du hier deine Kurve. Zwei- bis dreimal pro Woche reicht.</p>`}
    <p class="row"><button class="pill" id="v-kg">⚖️ Gewicht eintragen</button></p>`;
  $app.querySelectorAll("[data-n]").forEach(b => b.onclick = () => { tbState.tage = +b.dataset.n; renderVerlauf(); });
  $app.querySelectorAll("[data-tag]").forEach(r => { const zeig = () => { const t = alle.find(x => x.datum === r.dataset.tag), i = document.getElementById("v-info"); i.innerHTML = `<b>${WT_KURZ[(parse(r.dataset.tag).getDay() + 6) % 7]} ${kurzDatum(parse(r.dataset.tag))}</b> ${t ? makroText(t.w) : "keine Einträge"} · <a href="#/tag/${r.dataset.tag}">öffnen</a>`; }; r.onclick = zeig; r.onmouseenter = zeig; });
  document.getElementById("v-kg").onclick = () => { tbState.datum = null; gewichtBlatt(); };
}

// ---------- Einbau in Rezept, Liste und Wochenplan ----------
const nwKurz = r => r.nw ? ` · ${de(r.nw.kcal)} kcal · ${de(r.nw.p)} g Eiweiß` : "";
function nwKasten(r) {
  if (!r.nw) return "";
  const z = zielAm(iso(heute())), pz = (v, s) => z && s ? `<small>${de(v / s * 100)} %</small>` : "";
  return `<h2>Nährwerte pro Portion</h2><div class="drei vier"><div><b>${de(r.nw.kcal)}</b>kcal${pz(r.nw.kcal, z && z.kcal)}</div><div><b>${de(r.nw.p)} g</b>Eiweiß${pz(r.nw.p, z && z.p)}</div><div><b>${de(r.nw.f)} g</b>Fett${pz(r.nw.f, z && z.f)}</div><div><b>${de(r.nw.k)} g</b>KH${pz(r.nw.k, z && z.k)}</div></div>
    <p class="muted">Aus den Zutaten berechnet${z ? ", Prozent von deinem Tagesziel" : ""}.${r.nw.fehlt ? ` Nicht dabei: ${esc(r.nw.fehlt.join(", "))}.` : ""}</p>
    <button class="planbtn" id="ess-btn"><span class="ico">🍽</span><span>Gegessen? Ins Tagebuch eintragen</span></button>`;
}
function bindNw(r) { const b = document.getElementById("ess-btn"); if (b) b.onclick = () => { tbState.datum = null; mengenBlatt(ausRezept(r)); }; }
// Tagessumme im Wochenplan: Gegessenes plus noch Geplantes, jeweils nur mein Anteil.
function planSumme(ds) {
  const g = geplantAm(ds), e = amTag(ds); if (!g.length && !e.length) return "";
  const w = plus(summe(e), g.reduce((s, x) => plus(s, planWerte(x)), NULLW())), z = zielAm(ds);
  return `<a class="ps" href="#/tag/${ds}">Für dich: ${de(w[0])}${z ? ` von ${de(z.kcal)}` : ""} kcal · ${de(w[1])}${z ? ` von ${z.p}` : ""} g Eiweiß${z && w[0] > z.kcal * 1.05 ? " <b>▲ zu viel</b>" : ""}</a>`;
}
// Bewertung für den Wochenvorschlag: wie gut passt das Rezept in das Kalorienbudget dieser Mahlzeit?
const ANTEIL = { fruehstueck: 0.25, mittag: 0.35, abend: 0.3 };
function zielPunkte(r, mk) {
  const z = zielAm(iso(heute())); if (!z || !r.nw) return 0;
  const soll = z.kcal * ANTEIL[mk], ab = Math.abs(r.nw.kcal - soll) / soll, dichte = (r.nw.p / r.nw.kcal) / (z.p / z.kcal);
  return -12 * Math.min(ab, 1.5) + 6 * Math.min(dichte, 1.4);
}
function vorschlagSumme(rs, ds) {
  const w = rs.filter(r => r.nw).reduce((s, r) => plus(s, rezWerte(r)), NULLW()), z = zielAm(ds);
  return w[0] ? `<div class="ps">1 Portion je Gericht: ${de(w[0])}${z ? ` von ${de(z.kcal)}` : ""} kcal · ${de(w[1])}${z ? ` von ${z.p}` : ""} g Eiweiß</div>` : "";
}

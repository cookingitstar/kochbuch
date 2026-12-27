"use strict";
// Kochbuch-App: Suche nach vorhandenen Zutaten, Rezeptansicht mit Portionsrechner.
// Der Wochenplan steckt in plan.js.
// Die Daten kommen aus daten.json (erzeugt von _daten/bauen.py).

const DATA_URL = "daten.json";
const LS_KEY = "kochbuch-daten";

// Gleichbedeutende Wörter (kleingeschrieben). Jede Gruppe zählt als dieselbe Zutat.
const SYNONYME = [
  ["ei", "eier"], ["möhre", "möhren", "karotte", "karotten"], ["feta", "schafskäse", "hirtenkäse"],
  ["hähnchen", "hühnchen", "huhn", "chicken", "geflügel"], ["hack", "hackfleisch", "rinderhack"],
  ["kartoffel", "kartoffeln"], ["tomate", "tomaten"], ["zwiebel", "zwiebeln"],
  ["haferflocken", "hafer", "oats", "haferflocke"], ["süßkartoffel", "süsskartoffel", "süßkartoffeln"],
  ["spinat", "blattspinat"], ["knoblauch", "knoblauchzehe", "knoblauchzehen"], ["gurke", "gurken"],
  ["linse", "linsen"], ["bohne", "bohnen"], ["apfel", "äpfel"], ["zitrone", "zitronen"],
  ["frischkäse", "frischkaese"], ["joghurt", "jogurt"], ["käse", "kaese"],
];
const SYN = new Map();
SYNONYME.forEach((g, i) => g.forEach(w => SYN.set(w, i)));

// Lebensmittelfarben je Kategorie: [Farbe, Schriftfarbe auf der Farbe, Symbol]
const KAT = {
  "Frühstück": ["#f5c400", "#2d2a20", "🥣"], "Hauptgerichte": ["#d9461a", "#fff", "🍲"], "Suppen & Vorspeisen": ["#14a89d", "#fff", "🍜"],
  "Salate": ["#5c8a24", "#fff", "🥗"], "Snacks & Süßes": ["#e8467c", "#fff", "🍪"], "Desserts": ["#8f5fa8", "#fff", "🍰"],
};
const katStil = k => { const [c, t] = KAT[k] || ["#9a8f78", "#fff"]; return `--k:${c};--kt:${t}`; };
const katText = k => `${(KAT[k] || [])[2] || "🍽"} ${esc(k)}`;

const state = { daten: [], tokens: [], draft: "", kat: "", alle: false, tm6: false, zeit: 0, tab: null, portionen: null };
const $app = document.getElementById("app");

const norm = s => s.toLowerCase().replace(/ß/g, "ß").trim();
const words = s => norm(s).split(/[^a-zäöüß0-9]+/).filter(Boolean);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Passt ein Suchwort (t) auf ein Wort einer Zutat (w)?
function wordMatch(t, w) {
  if (t === w) return true;
  if (SYN.has(t) && SYN.get(t) === SYN.get(w)) return true;
  if (t.length < 4) return false;
  return w.includes(t) || (w.length >= 4 && t.includes(w)); // "bohne" ↔ "Kidneybohnen"
}
// Passt der ganze Suchbegriff auf eine Zutat? Bei mehreren Wörtern müssen alle vorkommen.
function matches(token, zutat) {
  const zw = words(zutat.name);
  return words(token).every(t => zw.some(w => wordMatch(t, w)));
}
// Passt der Suchbegriff auf den Rezeptnamen oder die Kategorie? ("Wraps" → "Haferflocken-Chia-Wraps")
function nameMatches(token, r) {
  const rw = words(r.name + " " + r.kategorie);
  return words(token).every(t => rw.some(w => wordMatch(t, w)));
}
const activeTokens = () => state.tokens.concat(state.draft.trim() ? [state.draft.trim()] : []);

function suche() {
  const tokens = activeTokens();
  let list = state.daten.map(r => {
    const zt = tokens.filter(t => r.zutaten.some(z => matches(t, z)));           // Treffer bei den Zutaten
    const nt = tokens.filter(t => !zt.includes(t) && nameMatches(t, r));          // Treffer im Namen/der Kategorie
    const fehlt = r.zutaten.filter(z => !z.basis && !tokens.some(t => matches(t, z)));
    return { r, treffer: zt.concat(nt), zt, nt, fehlt };
  });
  if (state.kat) list = list.filter(x => x.r.kategorie === state.kat);
  if (state.tm6) list = list.filter(x => x.r.tm6stufe !== "nein");
  if (state.zeit) list = list.filter(x => x.r.gesamt <= state.zeit);
  if (tokens.length) {
    list = list.filter(x => x.treffer.length);
    list.sort((a, b) => b.treffer.length - a.treffer.length || a.fehlt.length - b.fehlt.length || a.r.gesamt - b.r.gesamt);
  } else {
    list.sort((a, b) => a.r.name.localeCompare(b.r.name, "de"));
  }
  return list;
}

// ---------- Mengen formatieren ----------
const BRUCH = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
function zahl(v, einheit) {
  if (einheit === "g" || einheit === "ml") {
    if (v >= 20) return String(Math.round(v / 5) * 5);
    return String(Math.round(v * 10) / 10).replace(".", ",");
  }
  const q = Math.round(v * 4) / 4 || 0.25;
  const ganz = Math.floor(q), rest = q - ganz;
  return (ganz ? String(ganz) : "") + (rest ? (ganz ? "" : "") + BRUCH[rest] : "");
}
const EINHEIT_PL = { Prise: "Prisen", Glas: "Gläser", Stiel: "Stiele" };
function zutatText(z, faktor) {
  if (z.menge == null) return z.text;
  const v = z.menge * faktor;
  const mehr = v > 1.01;
  let name = z.name, einheit = z.einheit;
  if (einheit) { if (mehr && EINHEIT_PL[einheit]) einheit = EINHEIT_PL[einheit]; }
  else if (mehr && z.plural) name = z.plural;
  return [zahl(v, z.einheit), einheit, name].filter(Boolean).join(" ");
}

// ---------- Ansichten ----------
const anz = n => `${n} ${n === 1 ? "Rezept" : "Rezepte"}`;
// Startseite mit Kacheln, solange nichts gesucht oder gefiltert wird.
const zeigeKacheln = () => !(state.tokens.length || state.draft.trim() || state.kat || state.alle || state.tm6 || state.zeit);
function zuruecksetzen() {
  Object.assign(state, { tokens: [], draft: "", kat: "", alle: false, tm6: false, zeit: 0 });
  renderListe(); window.scrollTo(0, 0);
}

// Startseite im Magazin-Stil: Vorschlag für heute, Kapitel zum Wischen, Wochenplan.
const TIPP_KATS = ["Hauptgerichte", "Suppen & Vorspeisen", "Salate"];
function tippListe() {
  const l = state.daten.filter(r => r.bild && TIPP_KATS.includes(r.kategorie)).sort((a, b) => a.id.localeCompare(b.id));
  const t = heute(), tag = Math.floor((t - new Date(t.getFullYear(), 0, 0)) / 864e5);
  const n = l.length; if (!n) return [];
  const start = (tag * 7) % n;
  return l.slice(start).concat(l.slice(0, start));
}
function tippHtml() {
  const geplant = plan.filter(e => e.datum === iso(heute()) && rez(e.rezept)).sort((a, b) => MAHL_REIHE_START(b.mahlzeit) - MAHL_REIHE_START(a.mahlzeit))[0];
  const liste = tippListe();
  let r, label;
  if (geplant && !state.tippNr) { r = rez(geplant.rezept); label = "Heute geplant"; }
  else { r = liste[(state.tippNr || 0) % (liste.length || 1)]; label = "Vorschlag für heute"; }
  if (!r) return "";
  const bg = r.bild ? `background-image:url('${esc(bildUrl(r.bild))}')` : "";
  return `<h2 class="lab">${label}</h2>
    <div class="tipp"><a class="tipp-bild" style="${bg}" href="#/${r.id}" aria-label="${esc(r.name)}"><span class="min"><b>${r.gesamt}</b>Min.</span>
      <span class="tipp-txt"><small>${katText(r.kategorie)}</small><b>${esc(r.name)}</b></span></a>
      <div class="tipp-btn"><a class="pill an" href="#/${r.id}">Das koche ich</a><button class="pill" id="tipp-neu">🎲 Anderer Vorschlag</button></div></div>`;
}
const MAHL_REIHE_START = m => ({ fruehstueck: 0, mittag: 1, abend: 2 }[m] ?? 0);
function wochenKarte() {
  const m = montag(0), heuteS = iso(heute());
  const chips = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((n, i) => {
    const d = tagN(m, i), ds = iso(d), c = plan.filter(e => e.datum === ds && rez(e.rezept)).length;
    return `<span class="wt${ds === heuteS ? " heute" : ""}${c ? " voll" : ""}"><small>${n}</small><b>${d.getDate()}</b><i>${c ? c : ""}</i></span>`;
  }).join("");
  const n = plan.filter(e => e.datum >= iso(m) && e.datum <= iso(tagN(m, 6)) && rez(e.rezept)).length;
  return `<h2 class="lab">Wochenplan</h2>
    <div class="wochen"><div class="wk"><b>KW ${kw(m)}</b><span>${n ? `${n} Mahlzeiten geplant` : "noch nichts geplant"}</span></div>
      <div class="wtage">${chips}</div>
      <div class="tipp-btn"><a class="pill an" href="#/vorschlag">✨ Woche vorschlagen</a><a class="pill" href="#/plan">Plan öffnen</a></div></div>`;
}
function kacheln() {
  const zahl = {};
  state.daten.forEach(r => { zahl[r.kategorie] = (zahl[r.kategorie] || 0) + 1; });
  const reihe = k => (Object.keys(KAT).includes(k) ? Object.keys(KAT).indexOf(k) : 99);
  const kats = Object.keys(zahl).sort((x, y) => reihe(x) - reihe(y) || x.localeCompare(y, "de"));
  const kap = k => {
    const bild = state.daten.filter(r => r.kategorie === k && r.bild).sort((a, b) => a.id.localeCompare(b.id))[0];
    const bg = bild ? `background-image:url('${esc(bildUrl(bild.bild))}');` : "";
    return `<button class="kap" style="${bg}--k:${(KAT[k] || ["#888"])[0]}" data-kat="${esc(k)}"><span class="n">${zahl[k]}</span>
      <span class="kt"><b>${esc(k)}</b></span></button>`;
  };
  const schnell = state.daten.filter(r => r.gesamt <= 30).length;
  const tm6 = state.daten.filter(r => r.tm6stufe !== "nein").length;
  return `${tippHtml()}
    <h2 class="lab">Was möchtest du kochen? <button class="link" data-alle>Alle ${state.daten.length} Rezepte →</button></h2>
    <div class="kaps">${kats.map(kap).join("")}</div>
    ${wochenKarte()}
    <h2 class="lab">Schnell gefunden</h2>
    <div class="q"><button class="pill" data-schnell="zeit">⏱ bis 30 Min. (${schnell})</button><button class="pill" data-schnell="tm6">🔶 Thermomix (${tm6})</button></div>`;
}

function renderListe() {
  const start = zeigeKacheln();
  const kategorien = [...new Set(state.daten.map(r => r.kategorie))].sort();
  const treffer = start ? [] : suche();
  const tags = state.tokens.map((t, i) => `<span class="tag">${esc(t)}<button data-del="${i}" aria-label="${esc(t)} entfernen">×</button></span>`).join("");
  const opt = (v, l, cur) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`;
  const platz = state.tokens.length ? "weitere Zutat …" : state.kat ? `In ${state.kat} suchen …` : "Zutat oder Rezept, z. B. Feta, Wraps";
  const kopf = start
    ? `<span class="tag-rot">Video · Post · Foto</span><h1 class="gross">Dein<br>Kochbuch</h1><p class="sub">Nie wieder Rezepte suchen. Du sammelst, wir machen den Rest.</p>`
    : `<a class="back muted" href="#/" id="zurueck">← Alle Kategorien</a>` +
      (state.kat ? `<h1 class="kat">${(KAT[state.kat] || [])[2] || "🍽"} ${esc(state.kat)}</h1>` : "<h1>Kochbuch</h1>");
  const liste = start ? kacheln() : `
    <div class="filters">
      <button class="pill" id="tm6" aria-pressed="${state.tm6}">🔶 Thermomix</button>
      ${state.kat ? "" : `<select id="kat" aria-label="Kategorie">${opt("", "Alle Kategorien", state.kat)}${kategorien.map(k => opt(k, k, state.kat)).join("")}</select>`}
      <select id="zeit" aria-label="Zeit">${opt(0, "Beliebige Zeit", state.zeit)}${opt(30, "bis 30 Min.", state.zeit)}${opt(45, "bis 45 Min.", state.zeit)}${opt(60, "bis 60 Min.", state.zeit)}</select>
    </div>
    <p class="muted" id="count">${anz(treffer.length)}${activeTokens().length ? " gefunden" : ""}</p>
    <div id="liste">${treffer.map(karte).join("") || '<p class="muted">Nichts gefunden. Probier eine andere Zutat oder lockere die Filter.</p>'}</div>`;
  const suchfeld = `<label class="sr" for="q">Zutaten</label>
    <div class="search">${tags}<input id="q" type="search" enterkeyhint="done" autocomplete="off" autocapitalize="none"
      placeholder="${esc(platz)}" value="${esc(state.draft)}"></div>`;
  $app.innerHTML = start
    ? `${pickBanner()}<header class="startkopf"><i class="k1"></i><i class="k2"></i>${kopf}${suchfeld}</header>${liste}`
    : `${pickBanner()}${kopf}${suchfeld}${liste}`;
  document.body.classList.toggle("start", start);
  const tn = document.getElementById("tipp-neu"); if (tn) tn.onclick = () => { state.tippNr = (state.tippNr || 0) + 1; renderListe(); };
  const q = document.getElementById("q");
  q.addEventListener("input", () => {
    if (q.value.includes(",")) { addTokens(q.value); return; }
    const vorher = zeigeKacheln();
    state.draft = q.value;
    if (vorher !== zeigeKacheln()) { renderListe(); focusQ(); } else updateListe();
  });
  q.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); addTokens(q.value); }
    else if (e.key === "Backspace" && !q.value && state.tokens.length) { state.tokens.pop(); renderListe(); focusQ(); }
  });
  $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { state.tokens.splice(+b.dataset.del, 1); renderListe(); focusQ(); });
  const los = () => { renderListe(); window.scrollTo(0, 0); };
  $app.querySelectorAll("[data-kat]").forEach(b => b.onclick = () => { state.kat = b.dataset.kat; los(); });
  const alle = $app.querySelector("[data-alle]"); if (alle) alle.onclick = () => { state.alle = true; los(); };
  $app.querySelectorAll("[data-schnell]").forEach(b => b.onclick = () => { if (b.dataset.schnell === "zeit") state.zeit = 30; else state.tm6 = true; los(); });
  const zu = document.getElementById("zurueck"); if (zu) zu.onclick = e => { e.preventDefault(); zuruecksetzen(); };
  const t = document.getElementById("tm6"); if (t) t.onclick = () => { state.tm6 = !state.tm6; renderListe(); };
  const k = document.getElementById("kat"); if (k) k.onchange = e => { state.kat = e.target.value; renderListe(); };
  const z = document.getElementById("zeit"); if (z) z.onchange = e => { state.zeit = +e.target.value; renderListe(); };
}
const focusQ = () => { const q = document.getElementById("q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };

function addTokens(text) {
  text.split(",").map(s => s.trim()).filter(Boolean).forEach(t => { if (!state.tokens.some(x => norm(x) === norm(t))) state.tokens.push(t); });
  state.draft = ""; renderListe(); focusQ();
}
// Nur die Trefferliste neu zeichnen, damit die Tastatur beim Tippen offen bleibt.
function updateListe() {
  if (!document.getElementById("liste")) return;
  const treffer = suche();
  document.getElementById("liste").innerHTML = treffer.map(karte).join("") || '<p class="muted">Nichts gefunden. Probier eine andere Zutat oder lockere die Filter.</p>';
  document.getElementById("count").textContent = `${anz(treffer.length)}${activeTokens().length ? " gefunden" : ""}`;
}

function karte({ r, zt, nt, fehlt }) {
  let info = "";
  if (activeTokens().length) {
    if (zt.length) {
      info += `<br><span class="ok">✓ ${zt.map(esc).join(", ")}</span>`;
      info += fehlt.length
        ? `<br><span class="miss">Fehlt: ${fehlt.slice(0, 4).map(z => esc(z.name)).join(", ")}${fehlt.length > 4 ? ` +${fehlt.length - 4}` : ""}</span>`
        : `<br><span class="ok">Alles da!</span>`;
    }
    if (nt.length) info += `<br><span class="ok">✓ im Rezeptnamen: ${nt.map(esc).join(", ")}</span>`;
  }
  const ziel = planState.pick ? `href="#/" data-pick="${r.id}"` : `href="#/${r.id}"`;
  const th = r.thumb ? `<img class="th" src="${esc(bildUrl(r.thumb))}" alt="" width="76" height="76" loading="lazy">` : "";
  return `<a class="card${th ? " mitbild" : ""}" style="${katStil(r.kategorie)}" ${ziel}>${th}<span class="ct"><b>${esc(r.name)}</b><br><span class="bd">${katText(r.kategorie)}</span><span class="muted">${r.gesamt} Min.${nwKurz(r)} · ${esc(r.eignung)}</span>${info}</span></a>`;
}

let wakeLock = null;
function renderRezept(id) {
  const r = state.daten.find(x => x.id === id);
  if (!r) { location.hash = "#/"; return; }
  if (state.portionen == null || state.portionen.id !== id) state.portionen = { id, n: r.portionen };
  if (!state.tab || state.tab.id !== id) state.tab = { id, v: r.tm6stufe === "nein" ? "klassisch" : "tm6" };
  const faktor = state.portionen.n / r.portionen;
  const tokens = activeTokens();
  const hatTm6 = r.tm6stufe !== "nein";
  const tabs = hatTm6 ? `<div class="tabs" role="tablist">
      <button class="pill" role="tab" data-tab="tm6" aria-pressed="${state.tab.v === "tm6"}">Thermomix TM6</button>
      <button class="pill" role="tab" data-tab="klassisch" aria-pressed="${state.tab.v === "klassisch"}">Klassisch</button></div>` : `<h2>Zubereitung</h2>`;
  const schritte = (state.tab.v === "tm6" && hatTm6 ? r.tm6 : r.klassisch).map(s => `<li>${esc(s)}</li>`).join("");
  $app.innerHTML = `
    <a class="back muted" href="#/">← Alle Rezepte</a>
    ${r.bild ? `<figure class="hero"><img src="${esc(bildUrl(r.bild))}" alt="${esc(r.name)}" width="800" height="600"><figcaption>Bild KI-generiert, kein Foto des echten Gerichts</figcaption></figure>` : ""}
    <h1>${esc(r.name)}</h1><p>${esc(r.beschreibung)}</p>
    <div class="chips">${r.nw ? `<span><b>${de(r.nw.kcal)} kcal</b> · ${de(r.nw.p)} g Eiweiß pro Portion</span>` : ""}<span>${r.vorbereitung} Min. aktiv</span><span>${r.gesamt} Min. gesamt</span><span class="bd" style="${katStil(r.kategorie)}">${katText(r.kategorie)}</span><span>${esc(r.eignung)}</span></div>
    ${typeof sterneHtml === "function" ? sterneHtml(r) : ""}
    <div class="row"><div class="step"><button data-p="-1" aria-label="Eine Portion weniger">−</button>
      <span>${state.portionen.n} ${state.portionen.n === 1 ? "Portion" : "Portionen"}</span>
      <button data-p="1" aria-label="Eine Portion mehr">+</button></div>
      </div>
    <button class="planbtn" id="plan-btn"><span class="ico">📅</span><span>Zum Wochenplan hinzufügen</span></button>
    <a class="bring" id="bring" href="${esc(bringLink(r, state.portionen.n))}" target="_blank" rel="noopener">
      <span class="ico">🛒</span><span><b>Zutaten an Bring! senden</b><small>Öffnet die Zutaten für ${state.portionen.n} ${state.portionen.n === 1 ? "Portion" : "Portionen"} in deiner Bring!-App</small></span></a>
    <p class="row weiter"><button class="pill" id="share-link">🔗 Link teilen</button><button class="pill" id="share-text">📋 Zutaten als Text</button></p>
    ${faktor !== 1 ? `<p class="note">Die Mengen in den Zubereitungsschritten gelten für ${r.portionen} Portionen.</p>` : ""}
    <h2>Zutaten</h2>
    <ul class="z">${r.zutaten.map(z => `<li${tokens.some(t => matches(t, z)) ? ' class="hit"' : ""}>${esc(zutatText(z, faktor))}</li>`).join("")}</ul>
    ${tabs}<ol>${schritte}</ol>
    ${nwKasten(r)}
    <p class="row" style="margin-top:22px"><button class="pill" id="wake" aria-pressed="${!!wakeLock}">☀ Bildschirm anlassen</button></p>`;
  window.scrollTo(0, 0);
  $app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { state.portionen.n = Math.max(1, Math.min(24, state.portionen.n + +b.dataset.p)); renderRezept(id); });
  $app.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { state.tab.v = b.dataset.tab; renderRezept(id); window.scrollTo(0, window.scrollY); });
  document.getElementById("plan-btn").onclick = () => oeffneSheet(r, state.portionen.n);
  document.getElementById("share-link").onclick = () => linkTeilen(r);
  document.getElementById("share-text").onclick = () => teilen(r, faktor);
  document.getElementById("wake").onclick = toggleWake;
  if (typeof bindSterne === "function") bindSterne(r);
  bindNw(r);
}

// Bring! liest die Zutaten aus der öffentlichen Rezeptseite (schema.org-Daten), nicht aus Text.
const SEITEN_BASIS = "https://cookingitstar.github.io/kochbuch/rezepte/";
// Bilder liegen im Wurzelordner (bilder/…); in der Android-App kommen sie von GitHub Pages.
const bildUrl = p => (IST_APP ? "https://cookingitstar.github.io/kochbuch/" : "../") + p;
const seitenLink = r => `${SEITEN_BASIS}${r.id}.html`;
const bringLink = (r, n) => "https://api.getbring.com/rest/bringrecipes/deeplink?url=" + encodeURIComponent(seitenLink(r)) +
  `&source=web&baseQuantity=${r.portionen}&requestedQuantity=${n}`;
async function linkTeilen(r) {
  try {
    if (navigator.share) await navigator.share({ title: r.name, url: seitenLink(r) });
    else { await navigator.clipboard.writeText(seitenLink(r)); alert("Link kopiert."); }
  } catch (_) { /* abgebrochen */ }
}
async function teilen(r, faktor) {
  const text = `${r.name} (${state.portionen.n} Portionen)\n` + r.zutaten.map(z => "• " + zutatText(z, faktor)).join("\n");
  try {
    if (navigator.share) await navigator.share({ title: r.name, text });
    else { await navigator.clipboard.writeText(text); alert("Zutaten kopiert."); }
  } catch (_) { /* abgebrochen */ }
}
async function toggleWake() {
  try {
    if (wakeLock) { await wakeLock.release(); wakeLock = null; }
    else if (navigator.wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); }
    else alert("Dein Gerät unterstützt das leider nicht.");
  } catch (_) { wakeLock = null; }
  const b = document.getElementById("wake"); if (b) b.setAttribute("aria-pressed", !!wakeLock);
}

// ---------- Start ----------
function route() {
  const h = location.hash;
  const id = (h.match(/^#\/(r\d+)/) || [])[1];
  if (typeof closeSheet === "function") closeSheet();
  document.body.classList.remove("start");
  if (id) renderRezept(id);
  else if (h.startsWith("#/plan")) { renderPlan(); window.scrollTo(0, 0); }
  else if (h.startsWith("#/einkauf")) { renderEinkauf(); window.scrollTo(0, 0); }
  else if (h.startsWith("#/bestellen")) { renderBestellen(h.split("/")[2]); window.scrollTo(0, 0); }
  else if (h.startsWith("#/vorschlag")) { renderAuto(); window.scrollTo(0, 0); }
  else if (h.startsWith("#/druck")) { renderDruck(); window.scrollTo(0, 0); }
  else if (h.startsWith("#/tag")) { const d = (h.match(/^#\/tag\/(\d{4}-\d\d-\d\d)$/) || [])[1]; const y = route.vor === h ? scrollY : 0; renderTag(d || iso(heute())); window.scrollTo(0, y); }
  else if (h.startsWith("#/ziele")) { renderZiele(); window.scrollTo(0, 0); }
  else if (h.startsWith("#/verlauf")) { const y = route.vor === h ? scrollY : 0; renderVerlauf(); window.scrollTo(0, y); }
  else if (h.startsWith("#/sync")) { renderSync(); window.scrollTo(0, 0); }
  else renderListe();
  document.body.classList.toggle("druck", h.startsWith("#/druck"));
  if (!h.startsWith("#/ziele")) tbState.form = null;
  route.vor = h;
  updateNav();
  const titel = id ? (state.daten.find(r => r.id === id) || {}).name : h.startsWith("#/plan") ? "Wochenplan" : h.startsWith("#/einkauf") ? "Einkaufsliste" : h.startsWith("#/vorschlag") ? "Wochenvorschlag" : h.startsWith("#/druck") ? "Wochenplan drucken" : h.startsWith("#/tag") ? "Tagebuch" : h.startsWith("#/ziele") ? "Mein Tagesziel" : h.startsWith("#/verlauf") ? "Verlauf" : h.startsWith("#/bestellen") ? "Bestellen" : h.startsWith("#/sync") ? "Abgleich" : "";
  document.title = titel ? titel + " · Kochbuch" : "Kochbuch";
}

// In der Android-App (Capacitor) kommen die Rezepte frisch von GitHub Pages;
// ohne Netz greift die zuletzt gespeicherte Fassung, zuletzt die mitgelieferte daten.json.
const IST_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const REMOTE_URL = "https://cookingitstar.github.io/kochbuch/app/daten.json";

async function holen(url, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { cache: "no-cache", signal: ctl.signal });
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    JSON.parse(text); // nur gültige Daten übernehmen
    try { localStorage.setItem(LS_KEY, text); } catch (_) {}
    return text;
  } finally { clearTimeout(t); }
}
function gespeichert() { try { return localStorage.getItem(LS_KEY); } catch (_) { return null; } }

async function laden() {
  const quellen = IST_APP
    ? [() => holen(REMOTE_URL, 6000), async () => { const a = gespeichert(); if (!a) throw 0; return a; }, () => holen(DATA_URL, 6000)]
    : [() => holen(DATA_URL, 8000), async () => { const a = gespeichert(); if (!a) throw 0; return a; }];
  for (const q of quellen) { try { return JSON.parse(await q()).rezepte; } catch (_) {} }
  throw new Error("keine Daten");
}

laden().then(d => {
  state.daten = d;
  window.addEventListener("hashchange", route);
  route();
}).catch(() => { $app.innerHTML = '<h1>Kochbuch</h1><p>Die Rezepte konnten nicht geladen werden. Bitte mit Internet erneut öffnen.</p>'; });

if (!IST_APP && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
  // Bei einer neuen App-Version einmal automatisch neu laden.
  const hatteSW = !!navigator.serviceWorker.controller;
  let neu = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hatteSW && !neu) { neu = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

"use strict";
// Wochenplan: Rezepte auf Tage und Mahlzeiten verteilen, Einkaufsliste zusammenrechnen.
// Alles liegt lokal im Browserspeicher dieses Geräts (keine Anmeldung, kein Server).
// Nutzt Funktionen aus app.js (state, esc, zutatText, bringLink, katStil, norm …).

const PLAN_KEY = "kochbuch-plan";
const MAHL = [
  { k: "fruehstueck", n: "Frühstück", kurz: "Frühstück", e: "🌅" },
  { k: "mittag", n: "Mittagessen", kurz: "Mittag", e: "☀️" },
  { k: "abend", n: "Abendessen", kurz: "Abend", e: "🌙" },
];
const mahl = k => MAHL.find(m => m.k === k) || MAHL[2];
const WT = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const WT_KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const planState = { woche: 0, pick: null, scope: "woche", mahl: { fruehstueck: true, mittag: true, abend: true }, haben: new Set(), basis: false, sheet: null };

// ---------- Speicher ----------
function ladePlan() {
  try { const j = JSON.parse(localStorage.getItem(PLAN_KEY)); return Array.isArray(j) ? j : []; } catch (_) { return []; }
}
let plan = ladePlan();
function speicherePlan() { try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch (_) {} if (typeof syncBald === "function") syncBald(); }
const rez = id => state.daten.find(r => r.id === id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- Datum ----------
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const heute = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
function montagVon(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function montag(offset) { const d = montagVon(heute()); d.setDate(d.getDate() + offset * 7); return d; }
function tagN(m, i) { const d = new Date(m); d.setDate(d.getDate() + i); return d; }
const wochenOffset = d => Math.round((montagVon(d) - montag(0)) / (7 * 864e5));
const kurzDatum = d => `${d.getDate()}.${d.getMonth() + 1}.`;
function kw(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
const wochenText = m => `KW ${kw(m)} <span>· ${kurzDatum(m)} – ${kurzDatum(tagN(m, 6))}</span>`;
const wtName = d => WT[(d.getDay() + 6) % 7];

function vorschlag(kategorie) {
  if (kategorie === "Frühstück") return "fruehstueck";
  if (["Suppen & Vorspeisen", "Salate", "Desserts"].includes(kategorie)) return "mittag";
  return "abend";
}
const sortiert = list => list.slice().sort((a, b) => MAHL.findIndex(m => m.k === a.mahlzeit) - MAHL.findIndex(m => m.k === b.mahlzeit));

function addEintrag(rid, datum, mahlzeit, n) {
  plan.push({ id: uid(), datum, mahlzeit, rezept: rid, portionen: n, gesendet: false });
  speicherePlan(); updateNav();
}

// ---------- Navigation unten ----------
function updateNav() {
  const nav = document.getElementById("nav"); if (!nav) return;
  const imPlan = /^#\/(plan|einkauf|bestellen|vorschlag|druck)/.test(location.hash);
  const imTagebuch = /^#\/(tag|ziele|verlauf|sync)/.test(location.hash);
  const offen = plan.filter(e => e.datum >= iso(heute())).length;
  nav.innerHTML = `<a href="#/" class="${imPlan || imTagebuch ? "" : "on"}"><span>🏠</span>Rezepte</a>
    <a href="#/plan" class="${imPlan ? "on" : ""}"><span>📅</span>Wochenplan${offen ? ` <b class="badge">${offen}</b>` : ""}</a>
    <a href="#/tag" class="${imTagebuch ? "on" : ""}"><span>🎯</span>Tagebuch</a>`;
}

// ---------- Hinweis-Einblendung ----------
let toastTimer = null;
function toast(text, linkText, linkFn) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.innerHTML = `<span>${esc(text)}</span>${linkText ? `<button id="toast-link">${esc(linkText)}</button>` : ""}`;
  t.classList.add("show");
  if (linkText) document.getElementById("toast-link").onclick = () => { t.classList.remove("show"); linkFn(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 4500);
}

// ---------- Wochenansicht ----------
function renderPlan() {
  planState.pick = null; closeSheet();
  const m = montag(planState.woche), hd = iso(heute());
  const woche = [...Array(7)].map((_, i) => tagN(m, i));
  const inWoche = plan.filter(e => e.datum >= iso(woche[0]) && e.datum <= iso(woche[6]) && rez(e.rezept));
  const tage = woche.map(d => {
    const ds = iso(d), es = sortiert(plan.filter(e => e.datum === ds));
    const zeilen = es.map(e => {
      const r = rez(e.rezept), mh = mahl(e.mahlzeit);
      if (!r) return `<div class="ml"><div class="t">${mh.e}</div><div class="r" style="--k:#9a8f78">Rezept nicht mehr vorhanden</div><button class="x" data-del="${e.id}" aria-label="Entfernen">✕</button></div>`;
      return `<div class="ml" data-slot="${e.datum}|${e.mahlzeit}"><div class="t" title="${mh.n}">${mh.e}</div>
        <a class="r" style="${katStil(r.kategorie)}" href="#/${r.id}" data-open="${e.portionen}">${esc(r.name)}<small>${e.portionen} ${e.portionen === 1 ? "Portion" : "Portionen"} · ${r.gesamt} Min.</small></a>
        ${planState.sortieren ? `<button class="x grip" data-grip="${e.id}" aria-label="${esc(r.name)}: ziehen, um das Gericht zu verschieben oder zu tauschen" title="Ziehen">⇅</button>` : ""}
        <button class="x" data-del="${e.id}" aria-label="${esc(r.name)} entfernen">✕</button></div>`;
    }).join("");
    const frei = MAHL.filter(mh => !es.some(e => e.mahlzeit === mh.k))
      .map(mh => `<button class="addchip" data-add="${ds}|${mh.k}" data-slot="${ds}|${mh.k}">${mh.e} ${mh.n} ＋</button>`).join("");
    return `<section class="day${ds === hd ? " heute" : ""}${ds < hd ? " vorbei" : ""}" data-karte="${ds}">
      <div class="dh">${WT[(d.getDay() + 6) % 7]} <span>${kurzDatum(d)}</span>${ds === hd ? "<em>Heute</em>" : ""}</div>${zeilen}${planSumme(ds)}
      ${frei ? `<div class="add">${frei}</div>` : ""}</section>`;
  }).join("");
  $app.innerHTML = `
    <h1>Wochenplan</h1>
    <div class="wk"><button class="wk-btn" data-w="-1" aria-label="Vorige Woche">‹</button>
      <div>${wochenText(m)}${planState.woche !== 0 ? ` <button class="pill klein" data-heute>Diese Woche</button>` : ""}</div>
      <button class="wk-btn" data-w="1" aria-label="Nächste Woche">›</button></div>
    <p class="row"><a class="pill" href="#/vorschlag">✨ Woche vorschlagen</a>${inWoche.length ? `<button class="pill" id="sortier" aria-pressed="${!!planState.sortieren}">${planState.sortieren ? "✓ Fertig" : "↕ Umsortieren"}</button><a class="pill" href="#/druck">📤 Teilen / Drucken</a>` : ""}</p>
    ${planState.sortieren ? `<div class="note pick">↕ <b>Umsortieren:</b> Zieh ein Gericht am Griff ⇅ auf ein anderes Gericht (tauscht) oder auf einen anderen Tag bzw. eine freie Mahlzeit (verschiebt). Zum Scrollen erst auf „Fertig“ tippen.</div>` : ""}
    ${inWoche.length ? "" : `<p class="muted">Noch nichts geplant. Tippe unten bei einer Mahlzeit auf „＋“ oder öffne ein Rezept und wähle „Zum Wochenplan hinzufügen“.</p>`}
    ${tage}
    ${inWoche.length ? `<a class="bring" href="#/einkauf"><span class="ico">🛒</span><span><b>Einkaufsliste (${anz(inWoche.length)})</b><small>Zutaten zusammenfassen, prüfen und an Bring! senden</small></span></a>
      <p class="row weiter"><button class="pill" id="woche-leeren">🗑 Woche leeren</button></p>` : ""}`;
  $app.querySelectorAll("[data-w]").forEach(b => b.onclick = () => { planState.woche += +b.dataset.w; renderPlan(); });
  const hb = $app.querySelector("[data-heute]"); if (hb) hb.onclick = () => { planState.woche = 0; renderPlan(); };
  $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { plan = plan.filter(e => e.id !== b.dataset.del); speicherePlan(); updateNav(); renderPlan(); });
  const so = document.getElementById("sortier"); if (so) so.onclick = () => { planState.sortieren = !planState.sortieren; renderPlan(); };
  if (planState.sortieren && typeof ziehbar === "function") ziehbar($app, verschiebeEintrag);
  $app.querySelectorAll("[data-open]").forEach(a => a.addEventListener("click", () => { const id = a.getAttribute("href").slice(2); state.portionen = { id, n: +a.dataset.open }; }));
  $app.querySelectorAll("[data-add]").forEach(b => b.onclick = () => {
    const [datum, mahlzeit] = b.dataset.add.split("|");
    planState.pick = { datum, mahlzeit };
    Object.assign(state, { tokens: [], draft: "", kat: "", alle: false, tm6: false, zeit: 0 });
    location.hash = "#/";
  });
  const wl = document.getElementById("woche-leeren");
  if (wl) wl.onclick = () => {
    if (!confirm(`Alle ${inWoche.length} Rezepte dieser Woche aus dem Plan nehmen?`)) return;
    const ids = new Set(inWoche.map(e => e.id)); plan = plan.filter(e => !ids.has(e.id)); speicherePlan(); updateNav(); renderPlan();
  };
}

// Gericht per Ziehen verschieben: auf freie Mahlzeit/anderen Tag = umziehen, auf ein Gericht = tauschen.
function verschiebeEintrag(id, ziel, dy) {
  const e = plan.find(x => x.id === id); if (!e) return;
  const p = zielPlatz(ziel, { tag: e.datum, mk: e.mahlzeit, schluessel: `${e.datum}|${e.mahlzeit}` }, (d, m) => !plan.some(x => x !== e && x.datum === d && x.mahlzeit === m), 7, dy);
  if (!p) return;
  if (p.tag < iso(heute())) { toast("Das liegt schon in der Vergangenheit."); return; }
  const andere = plan.find(x => x !== e && x.datum === p.tag && x.mahlzeit === p.mk);
  if (andere) { andere.datum = e.datum; andere.mahlzeit = e.mahlzeit; }
  e.datum = p.tag; e.mahlzeit = p.mk; speicherePlan(); renderPlan();
  toast(andere ? "Gerichte getauscht" : `Jetzt ${wtName(parse(e.datum))} · ${mahl(e.mahlzeit).n}`);
}

// Auswahlmodus: Rezept für einen freien Platz aussuchen (Banner über der Liste, Klick fügt hinzu).
function pickBanner() {
  const p = planState.pick; if (!p) return "";
  const d = parse(p.datum);
  return `<div class="note pick">📅 Rezept für <b>${WT_KURZ[(d.getDay() + 6) % 7]} ${kurzDatum(d)} · ${mahl(p.mahlzeit).n}</b> auswählen · <a href="#/plan">Abbrechen</a></div>`;
}
$app.addEventListener("click", e => {
  const a = e.target.closest("[data-pick]"); if (!a || !planState.pick) return;
  e.preventDefault();
  const r = rez(a.dataset.pick), p = planState.pick; if (!r) return;
  addEintrag(r.id, p.datum, p.mahlzeit, r.portionen);
  planState.woche = wochenOffset(parse(p.datum)); planState.pick = null;
  location.hash = "#/plan";
  toast(`${r.name} eingeplant ✓`);
});

// ---------- Rezept einplanen (Auswahl von unten) ----------
function oeffneSheet(r, n) {
  const t = document.getElementById("toast"); if (t) t.classList.remove("show");
  planState.sheet = { rid: r.id, n, woche: 0, datum: iso(heute()), mahlzeit: vorschlag(r.kategorie) };
  renderSheet();
}
function closeSheet() { if (typeof scanStop === "function") scanStop(); const w = document.getElementById("sheet-wrap"); if (w) w.remove(); planState.sheet = null; }
function renderSheet() {
  const s = planState.sheet; if (!s) return;
  const r = rez(s.rid), hd = iso(heute()), m = montag(s.woche);
  let wrap = document.getElementById("sheet-wrap");
  if (!wrap) { wrap = document.createElement("div"); wrap.id = "sheet-wrap"; document.body.appendChild(wrap); }
  const tage = [...Array(7)].map((_, i) => {
    const d = tagN(m, i), ds = iso(d), vorbei = ds < hd;
    return `<button class="d${ds === s.datum ? " sel" : ""}${plan.some(e => e.datum === ds) ? " has" : ""}" data-d="${ds}" ${vorbei ? "disabled" : ""}>${WT_KURZ[i]}<b>${d.getDate()}</b></button>`;
  }).join("");
  const d = parse(s.datum);
  wrap.innerHTML = `<div class="dim" data-close></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Rezept einplanen">
      <div class="grip"></div><button class="x zu" data-close aria-label="Schließen">✕</button>
      <h3>Wann möchtest du kochen?</h3><div class="muted">${esc(r.name)}</div>
      <div class="wk"><button class="wk-btn" data-sw="-1" aria-label="Vorige Woche" ${s.woche <= 0 ? "disabled" : ""}>‹</button><div>${wochenText(m)}</div><button class="wk-btn" data-sw="1" aria-label="Nächste Woche">›</button></div>
      <div class="days">${tage}</div>
      <div class="lab">Mahlzeit</div>
      <div class="seg">${MAHL.map(mh => `<button class="${mh.k === s.mahlzeit ? "sel" : ""}" data-m="${mh.k}"><b>${mh.e}</b>${mh.n === "Mittagessen" ? "Mittag" : mh.n === "Abendessen" ? "Abend" : mh.n}</button>`).join("")}</div>
      ${s.mahlzeit === vorschlag(r.kategorie) ? `<div class="hint">✓ Vorschlag für ${esc(r.kategorie)}</div>` : ""}
      <div class="row2"><span>Portionen</span><div class="step"><button data-sp="-1" aria-label="Weniger">−</button><span>${s.n}</span><button data-sp="1" aria-label="Mehr">+</button></div></div>
      <button class="cta" id="sheet-ok">${wtName(d)} · ${mahl(s.mahlzeit).n} hinzufügen</button>
    </div>`;
  wrap.querySelectorAll("[data-close]").forEach(b => b.onclick = closeSheet);
  wrap.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { s.datum = b.dataset.d; renderSheet(); });
  wrap.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { s.mahlzeit = b.dataset.m; renderSheet(); });
  wrap.querySelectorAll("[data-sp]").forEach(b => b.onclick = () => { s.n = Math.max(1, Math.min(24, s.n + +b.dataset.sp)); renderSheet(); });
  wrap.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => {
    s.woche = Math.max(0, s.woche + +b.dataset.sw);
    const neu = montag(s.woche), von = s.woche === 0 ? heute() : neu;
    s.datum = iso(von); renderSheet();
  });
  document.getElementById("sheet-ok").onclick = () => {
    addEintrag(r.id, s.datum, s.mahlzeit, s.n);
    const dd = parse(s.datum), off = wochenOffset(dd), mh = mahl(s.mahlzeit);
    closeSheet();
    toast(`${wtName(dd)} · ${mh.n} hinzugefügt ✓`, "Zum Wochenplan", () => { planState.woche = off; location.hash = "#/plan"; });
  };
}

// ---------- Einkaufsliste ----------
function einkaufsEintraege() {
  const m = montag(planState.woche), von = iso(m), bis = iso(tagN(m, 6)), hd = iso(heute());
  return sortiert(plan.filter(e => rez(e.rezept) && planState.mahl[e.mahlzeit] &&
    (planState.scope === "heute" ? e.datum === hd : e.datum >= von && e.datum <= bis)))
    .sort((a, b) => a.datum.localeCompare(b.datum));
}
function sammeln(eintraege) {
  const map = new Map(), basis = new Set();
  eintraege.forEach(e => {
    const r = rez(e.rezept), f = e.portionen / r.portionen;
    r.zutaten.forEach(z => {
      if (z.basis) { basis.add(norm(z.name)); if (!planState.basis) return; }
      const key = norm(z.name) + "|" + z.einheit;
      const it = map.get(key) || { key, name: z.name, einheit: z.einheit, plural: z.plural, summe: 0, hatMenge: false, n: 0 };
      if (z.menge != null) { it.summe += z.menge * f; it.hatMenge = true; }
      it.n++; map.set(key, it);
    });
  });
  const items = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
  return { items, basisAnzahl: basis.size };
}

function renderEinkauf() {
  closeSheet(); planState.pick = null;
  const m = montag(planState.woche), eintraege = einkaufsEintraege();
  const { items, basisAnzahl } = sammeln(eintraege);
  const kaufen = items.filter(i => !planState.haben.has(i.key)).length;
  const text = i => i.hatMenge ? zutatText({ menge: i.summe, einheit: i.einheit, name: i.name, plural: i.plural, text: i.name }, 1) : i.name;
  const chip = (aktiv, attr, label) => `<button class="pill" ${attr} aria-pressed="${aktiv}">${label}</button>`;
  const dsp = e => { const d = parse(e.datum); return `${WT_KURZ[(d.getDay() + 6) % 7]} ${mahl(e.mahlzeit).kurz}`; };
  $app.innerHTML = `
    <a class="back muted" href="#/plan">← Wochenplan</a>
    <h1>Einkaufsliste</h1>
    <p class="muted">${planState.scope === "heute" ? "Heute" : `KW ${kw(m)}`} · ${anz(eintraege.length)} · ${items.length} Artikel</p>
    <div class="filters">${chip(planState.scope === "woche", 'data-scope="woche"', "Ganze Woche")}${chip(planState.scope === "heute", 'data-scope="heute"', "Heute")}
      ${MAHL.map(mh => chip(planState.mahl[mh.k], `data-mahl="${mh.k}"`, mh.e + " " + mh.kurz)).join("")}</div>
    ${eintraege.length ? `
      <div class="z einkauf">${items.map(i => `<label class="cb${planState.haben.has(i.key) ? " off" : ""}"><input type="checkbox" data-h="${esc(i.key)}" ${planState.haben.has(i.key) ? "" : "checked"}><i></i><span>${esc(text(i))}</span>${i.n > 1 ? `<em>${i.n} Rezepte</em>` : ""}</label>`).join("")}</div>
      <p class="muted" style="margin-top:8px">${kaufen} von ${items.length} Artikeln zu kaufen. Was du schon hast, einfach abwählen.
        ${basisAnzahl ? `<button class="pill klein" id="basis">${planState.basis ? "Basiszutaten ausblenden" : `${basisAnzahl} Basiszutaten (Salz, Öl, Gewürze) anzeigen`}</button>` : ""}</p>
      ${bestellKnoepfe()}
      <h2>An Bring! senden</h2>
      <p class="muted">Bring! übernimmt immer ein ganzes Rezept. Abgewählte Zutaten streichst du dort selbst.</p>
      ${eintraege.map(e => { const r = rez(e.rezept); return `<div class="rb" style="${katStil(r.kategorie)}"><div>${esc(r.name)}<small>${e.portionen} ${e.portionen === 1 ? "Portion" : "Portionen"} · ${dsp(e)}</small></div>
        <a class="br${e.gesendet ? " ok" : ""}" href="${esc(bringLink(r, e.portionen))}" target="_blank" rel="noopener" data-sent="${e.id}">${e.gesendet ? "✓ gesendet" : "🛒 An Bring!"}</a></div>`; }).join("")}`
    : `<p class="muted">Für diesen Zeitraum ist nichts geplant. <a href="#/plan">Zum Wochenplan</a></p>`}`;
  $app.querySelectorAll("[data-scope]").forEach(b => b.onclick = () => { planState.scope = b.dataset.scope; renderEinkauf(); });
  $app.querySelectorAll("[data-mahl]").forEach(b => b.onclick = () => { planState.mahl[b.dataset.mahl] = !planState.mahl[b.dataset.mahl]; renderEinkauf(); });
  $app.querySelectorAll("[data-h]").forEach(c => c.onchange = () => { const k = c.dataset.h; if (c.checked) planState.haben.delete(k); else planState.haben.add(k); renderEinkauf(); });
  const bs = document.getElementById("basis"); if (bs) bs.onclick = () => { planState.basis = !planState.basis; renderEinkauf(); };
  $app.querySelectorAll("[data-sent]").forEach(a => a.addEventListener("click", () => {
    const e = plan.find(x => x.id === a.dataset.sent); if (!e) return;
    e.gesendet = true; speicherePlan(); a.classList.add("ok"); a.textContent = "✓ gesendet";
  }));
}

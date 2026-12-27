"use strict";
// Wochenvorschlag, Bewertung und Druckansicht (A4 quer) für den Wochenplan.
// Läuft komplett im Browser; nutzt plan, planState, rez, addEintrag … aus plan.js und app.js.

// ---------- Bewertung (Sterne, lokal im Browser) ----------
const BEW_KEY = "kochbuch-bewertung";
function ladeBew() { try { const j = JSON.parse(localStorage.getItem(BEW_KEY)); return j && typeof j === "object" ? j : {}; } catch (_) { return {}; } }
let bew = ladeBew();
const sterne = r => bew[r.id] || r.bewertung || 0;
function sterneHtml(r) {
  const n = sterne(r);
  return `<div class="stars" role="group" aria-label="Bewertung">${[1, 2, 3, 4, 5].map(i => `<button data-star="${i}" aria-label="${i} ${i === 1 ? "Stern" : "Sterne"}" class="${i <= n ? "on" : ""}">★</button>`).join("")}
    <span class="muted">${n ? "Gut bewertete Rezepte kommen im Wochenvorschlag zuerst" : "Bewerten: gute Rezepte kommen im Wochenvorschlag zuerst"}</span></div>`;
}
function bindSterne(r) {
  const box = $app.querySelector(".stars"); if (!box) return;
  box.querySelectorAll("[data-star]").forEach(b => b.onclick = () => {
    const i = +b.dataset.star, neu = sterne(r) === i ? 0 : i;
    if (neu) bew[r.id] = neu; else delete bew[r.id];
    try { localStorage.setItem(BEW_KEY, JSON.stringify(bew)); } catch (_) {}
    box.querySelectorAll("[data-star]").forEach(x => x.classList.toggle("on", +x.dataset.star <= neu));
  });
}

// ---------- Vorschlag ----------
const auto = { ziel: true, woche: 1, personen: 2, aus: new Set(), haben: [], eingabe: "", vor: null, seed: 1 };
const AUTO_POOL = {
  fruehstueck: r => r.kategorie === "Frühstück",
  mittag: r => ["Suppen & Vorspeisen", "Salate", "Hauptgerichte"].includes(r.kategorie),
  abend: r => ["Suppen & Vorspeisen", "Salate", "Hauptgerichte"].includes(r.kategorie),
};
const AUTO_PASST = { mittag: { "Suppen & Vorspeisen": 1, "Salate": 1 }, abend: { "Hauptgerichte": 1 } };
const SPAET = 45; // Rezepte über 45 Minuten nur am Wochenende

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function nutztZutat(r, t) {
  return r.zutaten.some(z => !z.basis && norm(z.name).split(/[\s\-\/(),]+/).some(w => w.startsWith(t) || (t.length >= 4 && w.includes(t))));
}
function waehle(ti, mk, belegt, rnd, ausser, streuung = 3) {
  const we = ti >= 5;
  let kand = state.daten.filter(AUTO_POOL[mk]);
  const passend = kand.filter(r => we || r.gesamt <= SPAET);
  if (passend.length) kand = passend;
  const benutzt = {}, tokNutz = {};
  belegt.forEach(b => {
    benutzt[b.rid] = (benutzt[b.rid] || 0) + 1;
    const r = rez(b.rid); if (r) auto.haben.forEach(t => { if (nutztZutat(r, t)) tokNutz[t] = (tokNutz[t] || 0) + 1; });
  });
  const wertung = kand.filter(r => !(ausser instanceof Set ? ausser.has(r.id) : r.id === ausser)).map(r => {
    const abst = belegt.filter(b => b.rid === r.id).map(b => Math.abs(b.tag - ti));
    const nah = abst.length ? Math.min(...abst) : 99;
    let s = 0;
    if (nah === 0) s -= 100; else if (nah < 3) s -= 40; // gleiche Rezepte frühestens nach 3 Tagen
    s -= (benutzt[r.id] || 0) * 8;
    const b = sterne(r); if (b) s += (b - 3) * 4;
    auto.haben.forEach(t => { if (nutztZutat(r, t)) s += 6 / (1 + (tokNutz[t] || 0)); });
    s += (AUTO_PASST[mk] || {})[r.kategorie] || 0;
    if (auto.ziel) s += zielPunkte(r, mk);
    if (!we) s -= Math.max(0, r.gesamt - 30) / 8;
    s += rnd() * streuung;
    return { r, s };
  }).sort((a, b) => b.s - a.s);
  return wertung.length ? wertung[0].r.id : null;
}
function autoSlots() {
  const m = montag(auto.woche), hd = iso(heute()), res = [];
  for (let ti = 0; ti < 7; ti++) {
    const ds = iso(tagN(m, ti));
    MAHL.forEach(mh => { if (ds >= hd && !auto.aus.has(ds + "|" + mh.k)) res.push({ tag: ti, mk: mh.k }); });
  }
  return res;
}
function erzeugeVorschlag() {
  auto.seed++;
  const rnd = mulberry(auto.seed * 7919 + 13), slots = autoSlots(), belegt = [];
  slots.forEach(s => { s.rid = waehle(s.tag, s.mk, belegt, rnd); if (s.rid) belegt.push(s); });
  auto.vor = { slots: slots.filter(s => s.rid) };
}
function neuFuer(i) {
  auto.seed++;
  const s = auto.vor.slots[i], rnd = mulberry(auto.seed * 104729 + 7);
  const rest = auto.vor.slots.filter((_, j) => j !== i);
  s.gesehen = s.gesehen || new Set([s.rid]);
  let neu = waehle(s.tag, s.mk, rest, rnd, s.gesehen, 8);
  if (!neu) { s.gesehen = new Set([s.rid]); neu = waehle(s.tag, s.mk, rest, rnd, s.gesehen, 8); } // alle gesehen: von vorn
  if (neu) { s.rid = neu; s.gesehen.add(neu); }
}

// ---------- Verschieben (Mittag ⇄ Abend …) per Ziehen am Griff ----------
const MAHL_REIHE = MAHL.map(m => m.k);
function zielMahlzeit(mk, richtung) { const n = MAHL_REIHE.indexOf(mk) + richtung; return n >= 0 && n < MAHL_REIHE.length ? MAHL_REIHE[n] : null; }
// Griff ⇅ ziehen: auf ein anderes Gericht = tauschen, auf freie Mahlzeit oder anderen Tag = verschieben.
// bewege(id, zielElement, dy) bekommt das Element unter dem Finger ([data-slot] oder [data-karte]) und die Ziehstrecke.
function zielUnter(row, x, y) {
  const pe = row.style.pointerEvents; row.style.pointerEvents = "none";
  const el = document.elementFromPoint(x, y); row.style.pointerEvents = pe; return el;
}
function ziehbar(root, bewege) {
  root.querySelectorAll("[data-grip]").forEach(g => {
    const row = g.closest(".ml"), id = g.dataset.grip; let y0 = null, s0 = 0, px = 0, py = 0, raf = 0, markiert = null;
    const markiere = el => { if (markiert) markiert.classList.remove("ziel"); markiert = el; if (el) el.classList.add("ziel"); };
    const zeige = () => {
      if (y0 == null) return;
      if (py < 90) window.scrollBy(0, -14); else if (py > innerHeight - 90) window.scrollBy(0, 14); // am Rand mitscrollen
      row.style.transform = `translateY(${py - y0 + (scrollY - s0)}px)`;
      const el = zielUnter(row, px, py), z = el && el.closest("[data-slot],[data-karte]");
      markiere(z && z !== row && !row.contains(z) ? z : null);
      raf = requestAnimationFrame(zeige);
    };
    const ende = () => { cancelAnimationFrame(raf); y0 = null; row.style.transform = ""; row.classList.remove("zieht"); markiere(null); };
    g.addEventListener("pointerdown", e => { y0 = py = e.clientY; px = e.clientX; s0 = scrollY; try { g.setPointerCapture(e.pointerId); } catch (_) {} row.classList.add("zieht"); e.preventDefault(); raf = requestAnimationFrame(zeige); });
    g.addEventListener("pointermove", e => { px = e.clientX; py = e.clientY; });
    g.addEventListener("pointerup", e => {
      if (y0 == null) return;
      const dy = e.clientY - y0 + (scrollY - s0), ziel = zielUnter(row, e.clientX, e.clientY);
      ende(); bewege(id, ziel, dy);
    });
    g.addEventListener("pointercancel", ende);
    g.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); bewege(id, null, e.key === "ArrowDown" ? 100 : -100); } });
  });
}
// Neuer Platz aus Ziel und Ziehstrecke: {tag, mk} oder null (dann ist Hinweis schon angezeigt / nichts zu tun).
function zielPlatz(ziel, aktuell, istFrei, tage, dy) {
  const slotEl = ziel && ziel.closest("[data-slot]"), karte = ziel && ziel.closest("[data-karte]");
  if (slotEl && slotEl.dataset.slot !== aktuell.schluessel) { const [t, m] = slotEl.dataset.slot.split("|"); return { tag: t, mk: m }; }
  if (karte && karte.dataset.karte !== String(aktuell.tag)) {
    const tag = karte.dataset.karte, mk = istFrei(tag, aktuell.mk) ? aktuell.mk : MAHL_REIHE.find(m => istFrei(tag, m));
    if (!mk) { toast("Der Tag ist voll. Zieh das Gericht auf eine Mahlzeit, um zu tauschen."); return null; }
    return { tag, mk };
  }
  if (Math.abs(dy) < 24) return null;
  const mk = zielMahlzeit(aktuell.mk, dy > 0 ? 1 : -1);
  if (!mk) { toast(dy > 0 ? "Weiter nach unten geht es nicht." : "Weiter nach oben geht es nicht."); return null; }
  return { tag: aktuell.tag, mk };
}
function verschiebeSlot(i, ziel, dy) {
  const slots = auto.vor.slots, s = slots[+i];
  const p = zielPlatz(ziel, { tag: String(s.tag), mk: s.mk, schluessel: `${s.tag}|${s.mk}` }, (t, m) => !slots.some(x => x !== s && String(x.tag) === t && x.mk === m), 7, dy);
  if (!p) return;
  const andere = slots.find(x => x !== s && String(x.tag) === p.tag && x.mk === p.mk);
  if (andere) { andere.tag = s.tag; andere.mk = s.mk; }
  s.tag = +p.tag; s.mk = p.mk; renderAuto();
  toast(andere ? "Gerichte getauscht" : `Jetzt ${WT[s.tag]} · ${mahl(s.mk).n}`);
}

function renderAuto() {
  closeSheet(); planState.pick = null;
  const m = montag(auto.woche), hd = iso(heute());
  const raster = [...Array(7)].map((_, ti) => {
    const d = tagN(m, ti), ds = iso(d), vorbei = ds < hd;
    return `<div class="mg-tag${vorbei ? " vorbei" : ""}">${WT_KURZ[ti]} <span>${kurzDatum(d)}</span></div>` + MAHL.map(mh => {
      const an = !vorbei && !auto.aus.has(ds + "|" + mh.k);
      return `<button class="mg-z${an ? " an" : ""}" data-aus="${ds}|${mh.k}" ${vorbei ? "disabled" : ""} aria-pressed="${an}" aria-label="${WT[ti]} ${mh.n}">${an ? "✓" : "–"}</button>`;
    }).join("");
  }).join("");
  const haben = auto.haben.map((t, i) => `<span class="tag">${esc(t)}<button data-rm="${i}" aria-label="${esc(t)} entfernen">✕</button></span>`).join("");
  $app.innerHTML = `
    <a class="back muted" href="#/plan">← Wochenplan</a>
    <h1>Wochenvorschlag</h1>
    <p class="muted">Ich plane Frühstück, Mittag und Abend aus deinen ${state.daten.length} Rezepten. Lange Gerichte (über ${SPAET} Min.) kommen nur aufs Wochenende, Wiederholungen frühestens nach 3 Tagen.</p>
    <div class="wk"><button class="wk-btn" data-w="-1" aria-label="Vorige Woche" ${auto.woche <= 0 ? "disabled" : ""}>‹</button>
      <div>${wochenText(m)}</div><button class="wk-btn" data-w="1" aria-label="Nächste Woche">›</button></div>
    <h2>Was habt ihr zu Hause?</h2>
    <p class="muted">Bis zu 5 Zutaten, die verbraucht werden sollen (Basics wie Salz oder Öl weglassen).</p>
    <div class="search"><span>${haben}</span>
      <input id="a-in" placeholder="${auto.haben.length >= 5 ? "Maximal 5 Zutaten" : "z. B. Linsen, Feta, Kürbis"}" value="${esc(auto.eingabe)}" enterkeyhint="done" ${auto.haben.length >= 5 ? "disabled" : ""}>
      <button class="pill klein" id="a-add" ${auto.haben.length >= 5 ? "disabled" : ""}>＋</button></div>
    <h2>Welche Mahlzeiten brauchst du?</h2>
    <p class="muted">Tippe auf ein Feld, um es freizulassen, zum Beispiel wenn du eingeladen bist.</p>
    <div class="mgrid"><div></div>${MAHL.map(mh => `<div class="mg-kopf">${mh.e}<small>${mh.kurz}</small></div>`).join("")}${raster}</div>
    <div class="row2"><span>Personen</span><div class="step"><button data-ap="-1" aria-label="Weniger">−</button><span>${auto.personen}</span><button data-ap="1" aria-label="Mehr">+</button></div></div>
    ${zielAm(iso(heute())) ? `<p class="row"><button class="pill" id="a-ziel" aria-pressed="${auto.ziel}">🎯 Passend zu meinem Tagesziel</button></p>` : `<p class="muted"><a href="#/ziele">Berechne dein Tagesziel</a>, dann plane ich passend zu deinen Kalorien und deinem Eiweiß.</p>`}
    <button class="cta" id="a-go" style="margin-top:14px">✨ ${auto.vor ? "Neuen Vorschlag erstellen" : "Vorschlag erstellen"}</button>
    ${auto.vor ? vorschlagHtml(m) : ""}`;
  $app.querySelectorAll("[data-w]").forEach(b => b.onclick = () => { auto.woche = Math.max(0, auto.woche + +b.dataset.w); auto.vor = null; renderAuto(); });
  $app.querySelectorAll("[data-aus]").forEach(b => b.onclick = () => { const k = b.dataset.aus; if (auto.aus.has(k)) auto.aus.delete(k); else auto.aus.add(k); auto.vor = null; renderAuto(); });
  $app.querySelectorAll("[data-ap]").forEach(b => b.onclick = () => { auto.personen = Math.max(1, Math.min(12, auto.personen + +b.dataset.ap)); renderAuto(); });
  $app.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { auto.haben.splice(+b.dataset.rm, 1); auto.vor = null; renderAuto(); });
  const az = document.getElementById("a-ziel"); if (az) az.onclick = () => { auto.ziel = !auto.ziel; auto.vor = null; renderAuto(); };
  const inp = document.getElementById("a-in");
  const addTok = () => {
    inp.value.split(",").map(s => norm(s)).filter(Boolean).forEach(t => { if (auto.haben.length < 5 && !auto.haben.includes(t)) auto.haben.push(t); });
    auto.eingabe = ""; auto.vor = null; renderAuto();
  };
  inp.oninput = () => { auto.eingabe = inp.value; };
  inp.onkeydown = e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTok(); } };
  document.getElementById("a-add").onclick = addTok;
  document.getElementById("a-go").onclick = () => { if (auto.eingabe.trim()) addTokQuiet(); erzeugeVorschlag(); renderAuto(); setTimeout(() => { const el = document.getElementById("a-ergebnis"); if (el) el.scrollIntoView({ behavior: "smooth" }); }, 30); };
  function addTokQuiet() { auto.eingabe.split(",").map(s => norm(s)).filter(Boolean).forEach(t => { if (auto.haben.length < 5 && !auto.haben.includes(t)) auto.haben.push(t); }); auto.eingabe = ""; }
  $app.querySelectorAll("[data-neu]").forEach(b => b.onclick = () => { neuFuer(+b.dataset.neu); renderAuto(); });
  $app.querySelectorAll("[data-weg]").forEach(b => b.onclick = () => { auto.vor.slots.splice(+b.dataset.weg, 1); renderAuto(); });
  const as = document.getElementById("a-sort"); if (as) as.onclick = () => { auto.sortieren = !auto.sortieren; renderAuto(); };
  if (auto.sortieren) ziehbar($app, verschiebeSlot);
  const ok = document.getElementById("a-ok"); if (ok) ok.onclick = uebernehmen;
}

function vorschlagHtml(m) {
  const s = auto.vor.slots;
  if (!s.length) return `<p class="muted" style="margin-top:14px">Keine Mahlzeit ausgewählt.</p>`; // (leere Tage bleiben als Ziel sichtbar)
  const tage = [...Array(7)].map((_, ti) => {
    const es = s.map((x, i) => ({ ...x, i })).filter(x => x.tag === ti).sort((a, b) => MAHL_REIHE.indexOf(a.mk) - MAHL_REIHE.indexOf(b.mk));
    const d = tagN(m, ti); if (iso(d) < iso(heute())) return "";
    return `<section class="day" data-karte="${ti}"><div class="dh">${WT[ti]} <span>${kurzDatum(d)}</span></div>${es.length ? "" : `<p class="muted leer">Frei. Zieh ein Gericht (⇅) hierher.</p>`}${es.map(x => {
      const r = rez(x.rid), mh = mahl(x.mk);
      return `<div class="ml" data-slot="${x.tag}|${x.mk}"><div class="t" title="${mh.n}">${mh.e}</div>
        <a class="r" style="${katStil(r.kategorie)}" href="#/${r.id}">${esc(r.name)}<small>${r.gesamt} Min.${nwKurz(r)}${sterne(r) ? " · " + "★".repeat(sterne(r)) : ""}</small></a>
        ${auto.sortieren ? `<button class="x grip" data-grip="${x.i}" aria-label="${esc(mh.n)}: ziehen, um das Gericht zu verschieben oder zu tauschen" title="Ziehen">⇅</button>` : ""}
        <button class="x" data-neu="${x.i}" aria-label="Anderes Rezept für ${esc(mh.n)}" title="Anderes Rezept">🎲</button>
        <button class="x" data-weg="${x.i}" aria-label="Mahlzeit freilassen" title="Freilassen">✕</button></div>`;
    }).join("")}${vorschlagSumme(es.map(x => rez(x.rid)), iso(d))}</section>`;
  }).join("");
  const stat = auto.haben.map(t => {
    const n = s.filter(x => nutztZutat(rez(x.rid), t)).length;
    return `<li>${n ? "✓" : "✗"} ${esc(t)} <span class="muted">${n ? `in ${n} ${n === 1 ? "Gericht" : "Gerichten"}` : "kein passendes Rezept gefunden"}</span></li>`;
  }).join("");
  const anzR = new Set(s.map(x => x.rid)).size;
  return `<h2 id="a-ergebnis">Dein Vorschlag</h2>
    <p class="muted">${s.length} Mahlzeiten, ${anzR} verschiedene Rezepte, je ${auto.personen} ${auto.personen === 1 ? "Portion" : "Portionen"}. 🎲 zeigt das nächste Gericht, ✕ lässt die Mahlzeit frei.</p>
    <p class="row"><button class="pill" id="a-sort" aria-pressed="${!!auto.sortieren}">${auto.sortieren ? "✓ Fertig" : "↕ Umsortieren"}</button></p>
    ${auto.sortieren ? `<div class="note pick">↕ <b>Umsortieren:</b> Zieh ein Gericht am Griff ⇅ auf ein anderes Gericht (tauscht) oder auf einen anderen Tag bzw. eine freie Mahlzeit (verschiebt). Zum Scrollen erst auf „Fertig“ tippen.</div>` : ""}
    ${stat ? `<ul class="auto-stat">${stat}</ul>` : ""}${tage}
    <button class="cta" id="a-ok" style="margin-top:14px">✓ Plan übernehmen</button>`;
}

function uebernehmen() {
  const m = montag(auto.woche), slots = auto.vor.slots;
  const key = s => iso(tagN(m, s.tag)) + "|" + s.mk, keys = new Set(slots.map(key));
  const koll = plan.filter(e => keys.has(e.datum + "|" + e.mahlzeit));
  if (koll.length && !confirm(`${koll.length} bereits eingeplante ${koll.length === 1 ? "Mahlzeit wird" : "Mahlzeiten werden"} ersetzt. Fortfahren?`)) return;
  plan = plan.filter(e => !keys.has(e.datum + "|" + e.mahlzeit));
  slots.forEach(s => plan.push({ id: uid(), datum: iso(tagN(m, s.tag)), mahlzeit: s.mk, rezept: s.rid, portionen: auto.personen, gesendet: false }));
  speicherePlan(); updateNav();
  planState.woche = auto.woche; auto.vor = null;
  location.hash = "#/plan";
  toast(`${slots.length} Mahlzeiten eingeplant ✓`, "🖨 Drucken", () => { location.hash = "#/druck"; });
}

// ---------- Druckansicht (A4 quer, Kochbuch-Look) ----------
const BEREICHE = [
  ["🥩 Fleisch & Fisch", /\b(hack|hähnchen|pute|rind|steak|schinken|wiener|lachs|räucherlachs|thunfisch|garnele|speck|fleisch|wurst)/i],
  ["🥫 Vorrat", /dose|linse|reis\b|nudel|couscous|quinoa|mehl|haferflocken|kichererbse|kidney|bohnen|mais\b|passiert|getrocknet|brühe|\bmus\b|honig|nüsse|nuss|kerne|mandel|schokolade|kakao|datteln|chia|flohsamen|öl\b|essig|senf|soja|sirup|zucker|backpulver|salz|pfeffer|gewürz|pulver|teig|tortilla|wrap|brot|lasagne|buchweizen|dinkel|kokosmilch|oliven|spekulatius|erythrit|soße|sauce/i],
  ["🥛 Kühlregal & Eier", /milch|joghurt|skyr|quark|käse|feta|halloumi|mozzarella|parmesan|mascarpone|\bbutter(?!nut)|\bei\b|\beier\b|eiklar|sahne|schmand|cheddar|frischkäse/i],
  ["🥬 Obst & Gemüse", /kartoffel|zwiebel|knoblauch|tomate|paprika|gurke|zucchini|karotte|möhre|brokkoli|spinat|salat|kürbis|butternut|apfel|äpfel|zitrone|mango|avocado|kohl|rote bete|ingwer|petersilie|dill|schnittlauch|salbei|thymian|kräuter|rucola|banane|beere|kirsche|granatapfel|edamame|sellerie|suppengrün|lauch|pilz|orange|limette|guacamole/i],
];
const bereichVon = n => (BEREICHE.find(([, re]) => re.test(n)) || ["🛒 Sonstiges"])[0];

function listeGruppen(eintr) {
  const { items } = sammeln(eintr), grp = new Map();
  items.forEach(i => {
    const text = i.hatMenge ? zutatText({ menge: i.summe, einheit: i.einheit, name: i.name, plural: i.plural, text: i.name }, 1) : i.name;
    const b = bereichVon(i.name); if (!grp.has(b)) grp.set(b, []); grp.get(b).push(text);
  });
  return [...BEREICHE.map(b => b[0]), "🛒 Sonstiges"].filter(b => grp.has(b)).map(b => [b, grp.get(b)]);
}
function druckListe(eintr) {
  return listeGruppen(eintr).map(([b, t]) => `<div class="bereich"><h3>${b}</h3>${t.map(x => `<div class="pos"><i></i>${esc(x)}</div>`).join("")}</div>`).join("");
}

function renderDruck() {
  closeSheet(); planState.pick = null;
  const m = montag(planState.woche);
  const eintr = plan.filter(e => e.datum >= iso(m) && e.datum <= iso(tagN(m, 6)) && rez(e.rezept));
  const titel = `KW ${kw(m)}`, zeitraum = `${kurzDatum(m)} – ${kurzDatum(tagN(m, 6))}${tagN(m, 6).getFullYear()}`;
  const gitter = `<div></div>` + [...Array(7)].map((_, ti) => `<div class="tk">${WT[ti]}<small>${kurzDatum(tagN(m, ti))}</small></div>`).join("") +
    MAHL.map(mh => `<div class="mk"><b>${mh.e}</b>${mh.n}</div>` + [...Array(7)].map((_, ti) => {
      const e = eintr.find(x => x.datum === iso(tagN(m, ti)) && x.mahlzeit === mh.k), r = e && rez(e.rezept);
      if (!r) return `<div class="zelle leer"></div>`;
      const tm = r.tm6stufe === "voll" ? "Thermomix" : r.tm6stufe === "teil" ? "Thermomix teils" : "klassisch";
      return `<div class="zelle" style="${katStil(r.kategorie)}"><b>${esc(r.name)}</b><small>${r.gesamt} Min. · ${tm}${e.portionen !== 2 ? ` · ${e.portionen} P.` : ""}</small></div>`;
    }).join("")).join("");
  const kopf = (pille, zusatz) => `<div class="deko1"></div><div class="deko2"></div><div class="kopf"><span class="pillrot">${pille}</span><h2 class="titel">${zusatz}</h2></div>`;
  const z = Math.min(1, (window.innerWidth - 24) / 1123);
  $app.innerHTML = `
    <div class="druckbar">
      <a class="back muted" href="#/plan">← Wochenplan</a>
      <div class="wk"><button class="wk-btn" data-w="-1" aria-label="Vorige Woche">‹</button><div>${wochenText(m)}</div><button class="wk-btn" data-w="1" aria-label="Nächste Woche">›</button></div>
      ${eintr.length ? `<button class="cta" id="d-share" disabled>⏳ PDF wird erstellt …</button>
        <p class="row weiter"><a class="pill" id="d-wa" target="_blank" rel="noopener" href="${esc(waLink(planText(eintr, m)))}">💬 Plan als Text (WhatsApp)</a>
          <a class="pill" target="_blank" rel="noopener" href="${esc(waLink(listeText(eintr, m)))}">🛒 Einkaufsliste als Text</a>
          <button class="pill" id="d-print">🖨 Drucken</button></p>
        <p class="muted">„PDF teilen“ öffnet das Teilen-Menü deines Geräts (WhatsApp, Mail, Speichern). Seite 1: Wochenplan zum Aufhängen, Seite 2: Einkaufsliste. Beim Drucken „Querformat“ und „Hintergrundgrafiken“ wählen.</p>`
      : `<p class="muted">Für diese Woche ist noch nichts geplant. <a href="#/vorschlag">Wochenvorschlag erstellen</a></p>`}
    </div>
    ${eintr.length ? `<div class="bogenwrap" style="zoom:${z}">
      <section class="bogen">${kopf("WOCHENPLAN", `${titel} <span>${zeitraum}</span>`)}<div class="pgrid">${gitter}</div><div class="fuss">Mein Kochbuch · Guten Appetit!</div></section>
      <section class="bogen liste">${kopf("EINKAUFSLISTE", `${titel} <span>${zeitraum}</span>`)}<div class="spalten">${druckListe(eintr)}</div></section></div>` : ""}`;
  $app.querySelectorAll("[data-w]").forEach(b => b.onclick = () => { planState.woche += +b.dataset.w; renderDruck(); });
  const p = document.getElementById("d-print"); if (p) p.onclick = () => window.print();
  if (eintr.length && typeof druckVorbereiten === "function") druckVorbereiten(eintr, m);
}

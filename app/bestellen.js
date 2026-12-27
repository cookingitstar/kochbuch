"use strict";
// Einkauf beim Lieferdienst: REWE Zutat für Zutat über die Shop-Suche, Picnic mit kopierter Liste.
// Es gibt keine offene Warenkorb-Schnittstelle; bestellt und bezahlt wird immer beim Anbieter selbst.

const ANDROID = /Android/i.test(navigator.userAgent), IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// Diese Adressen öffnet die REWE-App selbst (Liste: www.rewe.de/.well-known/apple-app-site-association).
// Android bekommt die App ausdrücklich genannt; fehlt sie, geht dieselbe Seite im Browser auf.
const reweLink = pfad => ANDROID ? `intent://www.rewe.de${pfad}#Intent;scheme=https;package=de.rewe.app.mobile;S.browser_fallback_url=${encodeURIComponent("https://www.rewe.de" + pfad)};end` : "https://www.rewe.de" + pfad;
const NEUER_TAB = ANDROID || IOS ? "" : 'target="kochbuch-markt" rel="noopener"'; // am Handy würde ein neuer Tab die App umgehen
const MARKT = {
  rewe: { n: "REWE", suche: q => reweLink("/shop/productList?search=" + encodeURIComponent(q)), korb: reweLink("/shop/checkout/basket") },
  picnic: { n: "Picnic", app: ANDROID ? "intent://#Intent;package=com.picnic.android;end" : IOS ? "https://apps.apple.com/de/app/id1018175041" : "https://picnic.app/de/app-herunterladen/" },
};
const BEST_KEY = "kochbuch-bestellung"; // {fuer: "2026-12-28|woche", fertig: [Schlüssel]}
const ladeBest = fuer => { try { const j = JSON.parse(localStorage.getItem(BEST_KEY)); if (j && j.fuer === fuer && Array.isArray(j.fertig)) return new Set(j.fertig); } catch (_) {} return new Set(); };
const speichereBest = (fuer, s) => { try { localStorage.setItem(BEST_KEY, JSON.stringify({ fuer, fertig: [...s] })); } catch (_) {} };

// "gekochte Kartoffeln (vom Vortag)" -> "Kartoffeln": Zubereitung und Zusätze stören die Shop-Suche.
function suchwort(name) {
  const s = name.replace(/\([^)]*\)/g, " ").replace(/^[\d.,/¼½¾⅓⅔–\s]+/, "").split(",")[0]
    .replace(/^(EL|TL|Bund|Handvoll|Dose|Glas|Päckchen|Stiele?|Scheiben?|Zweige|Blätter|Röschen|Spritzer|Schale)\s+/i, "")
    .replace(/\b(frische[rsn]?|gekochte?|rohe|kleine[rsn]?|große|weiche|heiße|gemahlene|geröstete|flüssiges|magere[rs]?|türkisches|reife?)\s+/gi, "")
    .replace(/\s+(in|mit|im|aus|nach|zum|ohne)\s.*$/i, "").replace(/\s+/g, " ").trim();
  const leicht = /leicht|fettarm|fettreduziert/i.test(name) && !/light|leicht/i.test(s);
  return (s || name) + (leicht ? " light" : "");
}
function bestellListe() {
  const text = i => i.hatMenge ? zutatText({ menge: i.summe, einheit: i.einheit, name: i.name, plural: i.plural, text: i.name }, 1) : i.name;
  const nach = new Map(); // gleiche Suche nur einmal: "2 Eier" und "2 Eier (Größe M)" gehören zusammen
  sammeln(einkaufsEintraege()).items.filter(i => !planState.haben.has(i.key)).forEach(i => {
    const wort = suchwort(i.name), da = nach.get(norm(wort));
    if (da) { da.key += "+" + i.key; da.text += " + " + text(i); } else nach.set(norm(wort), { key: i.key, text: text(i), wort });
  });
  return [...nach.values()];
}
function bestellKnoepfe() {
  return `<h2>Online bestellen</h2><div class="maerkte"><a class="markt" href="#/bestellen/rewe"><b>REWE</b><small>Zutat für Zutat suchen und in den Warenkorb legen</small></a>
    <a class="markt" href="#/bestellen/picnic"><b>Picnic</b><small>Liste kopieren und in der Picnic-App einkaufen</small></a></div>`;
}

function renderBestellen(k) {
  closeSheet();
  const m = MARKT[k] || MARKT.rewe, rewe = m === MARKT.rewe, fuer = iso(planState.scope === "heute" ? heute() : montag(planState.woche)) + "|" + planState.scope;
  const liste = bestellListe(), fertig = ladeBest(fuer), offen = liste.filter(i => !fertig.has(i.key)), n = offen[0];
  const zeile = i => `<div class="bz${fertig.has(i.key) ? " fertig" : ""}"><button class="haken" data-ok="${esc(i.key)}" aria-pressed="${fertig.has(i.key)}" aria-label="${esc(i.text)} im Warenkorb"></button>
    <span>${esc(i.text)}</span>${rewe ? `<a class="pill klein" href="${esc(m.suche(i.wort))}" ${NEUER_TAB}>Suchen</a>` : `<button class="pill klein" data-kopie="${esc(i.wort)}">Kopieren</button>`}</div>`;
  $app.innerHTML = `<a class="back muted" href="#/einkauf">← Einkaufsliste</a><h1>Bei ${m.n} bestellen</h1>
    ${!liste.length ? `<p class="muted">Deine Einkaufsliste ist leer. Plane zuerst ein paar Gerichte. <a href="#/plan">Zum Wochenplan</a></p>` : `
    <p class="muted">${liste.length - offen.length} von ${liste.length} Artikeln erledigt</p><div class="bar"><i style="width:${((liste.length - offen.length) / liste.length * 100).toFixed(1)}%"></i></div>
    ${n ? `<section class="tzielb"><small>Als Nächstes</small><b>${esc(n.text)}</b>
        ${rewe ? `<a class="cta" href="${esc(m.suche(n.wort))}" ${NEUER_TAB}>„${esc(n.wort)}“ bei REWE suchen</a>` : `<button class="cta" data-kopie="${esc(n.wort)}">„${esc(n.wort)}“ kopieren</button>`}
        <button class="btn alt" data-ok="${esc(n.key)}">✓ Liegt im Warenkorb, weiter</button></section>`
      : `<section class="tzielb"><b>Alles im Warenkorb ✓</b><a class="cta" href="${esc(rewe ? m.korb : m.app)}" ${rewe ? NEUER_TAB : ""}>${m.n} öffnen und bestellen</a></section>`}
    ${rewe ? `<p class="note">Melde dich vorher einmal bei REWE an und wähle deine Postleitzahl, sonst siehst du keine Lieferung. Bestellt und bezahlt wird bei REWE.</p>`
      : `<p class="row"><button class="pill" id="b-alles">📋 Ganze Liste kopieren</button><a class="pill" href="${esc(m.app)}">Picnic öffnen</a></p><p class="note">Picnic gibt es nur als App. Kopiere eine Zutat, füge sie dort in die Suche ein und hake sie hier ab.</p>`}
    <div class="z">${liste.map(zeile).join("")}</div>
    ${fertig.size ? `<p class="row weiter"><button class="pill" id="b-neu">Haken zurücksetzen</button></p>` : ""}`}`;
  const kopiere = async (t, ok) => { try { await navigator.clipboard.writeText(t); toast(ok); } catch (_) { toast("Kopieren hat nicht geklappt."); } };
  const neu = () => { const y = scrollY; renderBestellen(k); window.scrollTo(0, y); };
  $app.querySelectorAll("[data-ok]").forEach(b => b.onclick = () => { const x = b.dataset.ok; if (fertig.has(x)) fertig.delete(x); else fertig.add(x); speichereBest(fuer, fertig); neu(); });
  $app.querySelectorAll("[data-kopie]").forEach(b => b.onclick = () => kopiere(b.dataset.kopie, `„${b.dataset.kopie}“ kopiert ✓`));
  const al = document.getElementById("b-alles"); if (al) al.onclick = () => kopiere(offen.map(i => i.text).join("\n"), "Liste kopiert ✓");
  const nb = document.getElementById("b-neu"); if (nb) nb.onclick = () => { fertig.clear(); speichereBest(fuer, fertig); neu(); };
}

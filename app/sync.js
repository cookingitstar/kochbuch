"use strict";
// Abgleich zwischen Geräten über ein eigenes Supabase-Projekt (freiwillig) und Sicherung als Datei.
// Jeder Datensatz (Eintrag, Wiegung, geplantes Gericht …) ist eine Zeile. Ein "Schatten" merkt sich den zuletzt
// abgeglichenen Stand; so ist klar, was hier und was auf dem anderen Gerät geändert oder gelöscht wurde.

const SYNC_KEY = "kochbuch-sync"; // {url, key, sitzung, nutzer, email, schatten, stand, zuletzt}
const SYNC_TAB = "kochbuch_sync";
const ladeSync = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (_) { return {}; } };
const speichereSync = s => { try { localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch (_) {} };
const syncAn = () => !!ladeSync().sitzung;
const syncState = { laeuft: null, nochmal: false, fehler: "" };

// ---------- Daten <-> Datensätze ----------
// Immer gleiche Schreibweise, weil die Datenbank Felder umsortiert.
const kanon = v => v === undefined ? "null" : v === null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(kanon).join(",")}]`
  : `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ":" + kanon(v[k])).join(",")}}`;
function sammle() {
  const d = {};
  if (tb.profil) d.profil = tb.profil;
  tb.eintraege.forEach(e => { d["ess:" + e.id] = e; });
  tb.eigene.forEach(o => { d["eig:" + o.id] = o; });
  Object.entries(tb.gewicht).forEach(([k, v]) => { d["kg:" + k] = v; });
  Object.entries(tb.ziele).forEach(([k, v]) => { d["ziel:" + k] = v; });
  Object.entries(tb.stueck).forEach(([k, v]) => { d["stk:" + k] = v; });
  plan.forEach(e => { d["plan:" + e.id] = e; });
  return d;
}
const zahlen5 = w => Array.isArray(w) && w.length === 5 && w.every(Number.isFinite);
const TAG = /^\d{4}-\d\d-\d\d$/;
// Nur brauchbare Datensätze übernehmen, damit eine kaputte Datei die App nicht lahmlegt.
function gueltig(art, id, v) {
  if (v === null) return true;
  if (art === "stk") return v > 0;
  if (typeof v !== "object") return false;
  if (art === "ess") return v.id === id && TAG.test(v.datum) && typeof v.name === "string" && Number.isFinite(v.n) && zahlen5(v.w);
  if (art === "eig") return v.id === id && typeof v.name === "string" && zahlen5(v.w);
  if (art === "kg") return TAG.test(id) && Number.isFinite(v.kg);
  if (art === "ziel") return TAG.test(id) && ["kcal", "p", "f", "k"].every(k => Number.isFinite(v[k]));
  if (art === "plan") return v.id === id && TAG.test(v.datum) && typeof v.rezept === "string" && v.portionen > 0;
  return art === "profil";
}
function wendeAn(schluessel, v) {
  const i = schluessel.indexOf(":"), art = i < 0 ? schluessel : schluessel.slice(0, i), id = schluessel.slice(i + 1);
  if (!gueltig(art, id, v)) return false;
  const inListe = l => { const j = l.findIndex(x => x.id === id); if (v === null) return l.filter(x => x.id !== id); if (j < 0) return l.concat([v]); const k = l.slice(); k[j] = v; return k; };
  const inKarte = o => { if (v === null) delete o[id]; else o[id] = v; };
  if (art === "profil") tb.profil = v;
  else if (art === "ess") tb.eintraege = inListe(tb.eintraege);
  else if (art === "eig") tb.eigene = inListe(tb.eigene);
  else if (art === "plan") plan = inListe(plan);
  else inKarte({ kg: tb.gewicht, ziel: tb.ziele, stk: tb.stueck }[art]);
  return true;
}
function sichereLokal() {
  try { localStorage.setItem(TB_KEY, JSON.stringify(tb)); localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch (_) {}
}

// ---------- Supabase (nur fetch, keine Bibliothek) ----------
class SyncFehler extends Error { constructor(t, abgemeldet) { super(t); this.abgemeldet = abgemeldet; } }
async function anfrage(s, pfad, opt = {}, token) {
  let res;
  try { res = await fetch(s.url + pfad, { ...opt, headers: { apikey: s.key, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(opt.headers || {}) } }); }
  catch (_) { throw new SyncFehler("Keine Verbindung. Deine Einträge sind hier gespeichert und werden später abgeglichen."); }
  const text = await res.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (_) {}
  if (!res.ok) { const e = new SyncFehler((j && (j.msg || j.error_description || j.message)) || `Fehler ${res.status}`); e.status = res.status; e.code = j && (j.code || j.error_code || j.error); throw e; }
  return j;
}
const sitzungAus = j => ({ zugang: j.access_token, erneuern: j.refresh_token, bis: Date.now() + (j.expires_in || 3600) * 1000 });
async function anmelden(url, key, email, passwort) {
  let u; try { u = new URL(url.trim()); } catch (_) { throw new SyncFehler("Die Projekt-Adresse sieht nicht richtig aus. Sie beginnt mit https://"); }
  if (u.protocol !== "https:" && u.hostname !== "localhost") throw new SyncFehler("Die Projekt-Adresse muss mit https:// beginnen.");
  key = key.trim(); let rolle = ""; try { rolle = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch (_) {}
  if (key.startsWith("sb_secret_") || rolle === "service_role") throw new SyncFehler("Das ist der geheime Schlüssel, der gehört nicht in die App. Nimm den „Publishable key“ (oder „anon“).");
  const s = { url: u.origin, key };
  let j;
  try { j = await anfrage(s, "/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email.trim(), password: passwort }) }); }
  catch (e) { if (e.status === 400) throw new SyncFehler("E-Mail oder Passwort stimmt nicht."); if (e.status === 401) throw new SyncFehler("Der Schlüssel passt nicht zu diesem Projekt."); throw e; }
  const alt = ladeSync(), gleich = alt.url === s.url && alt.nutzer === j.user.id;
  speichereSync({ ...s, sitzung: sitzungAus(j), nutzer: j.user.id, email: j.user.email, schatten: gleich ? alt.schatten || {} : {}, stand: gleich ? alt.stand : null });
}
async function zugang(s) {
  if (s.sitzung.bis - Date.now() > 60000) return s.sitzung.zugang;
  try { s.sitzung = sitzungAus(await anfrage(s, "/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: s.sitzung.erneuern }) })); }
  catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) throw new SyncFehler("Bitte melde dich neu an.", true); throw e; }
  speichereSync({ ...ladeSync(), sitzung: s.sitzung });
  return s.sitzung.zugang;
}

async function abgleichen() {
  const s = ladeSync(); if (!s.sitzung) return;
  // Wurde der Gerätespeicher geleert, ist das kein Löschen: dann alles neu holen statt überall zu entfernen.
  const kennt = art => Object.keys(s.schatten).some(k => art === "plan" ? k.startsWith("plan:") : !k.startsWith("plan:"));
  if ((kennt("plan") && localStorage.getItem(PLAN_KEY) == null) || (kennt("tb") && localStorage.getItem(TB_KEY) == null)) { s.schatten = {}; s.stand = null; }
  const token = await zugang(s), erst = !s.stand, zeilen = [];
  // 1. Holen: alles seit dem letzten Stand (10 s Überlappung für gleichzeitige Schreibvorgänge)
  const ab = s.stand ? `&stand=gte.${encodeURIComponent(new Date(Date.parse(s.stand) - 10000).toISOString())}` : "";
  for (let o = 0; ; o += 500) {
    const j = await anfrage(s, `/rest/v1/${SYNC_TAB}?select=schluessel,wert,stand${ab}&order=stand.asc,schluessel.asc&limit=500&offset=${o}`, {}, token);
    zeilen.push(...j); if (j.length < 500) break;
  }
  const hier = sammle(); let neu = 0;
  zeilen.forEach(z => {
    const fern = z.wert === null ? null : kanon(z.wert), alt = s.schatten[z.schluessel] ?? null, lokal = z.schluessel in hier ? kanon(hier[z.schluessel]) : null;
    if (!s.stand || Date.parse(z.stand) > Date.parse(s.stand)) s.stand = z.stand;
    if (fern === alt) return;
    // Beide geändert: der Stand dieses Geräts gilt. Beim allerersten Abgleich gilt der gespeicherte Stand.
    if (fern !== lokal && (lokal === alt || erst)) { if (wendeAn(z.schluessel, z.wert)) neu++; }
    if (fern === null) delete s.schatten[z.schluessel]; else s.schatten[z.schluessel] = fern;
  });
  if (neu) sichereLokal();
  const merke = () => speichereSync({ ...ladeSync(), schatten: s.schatten, stand: s.stand || new Date(0).toISOString() });
  merke();
  // 2. Senden: alles, was sich hier gegenüber dem Schatten geändert hat
  const jetzt = sammle(), senden = [];
  Object.keys(jetzt).forEach(k => { if (kanon(jetzt[k]) !== s.schatten[k]) senden.push({ schluessel: k, wert: jetzt[k] }); });
  Object.keys(s.schatten).forEach(k => { if (!(k in jetzt)) senden.push({ schluessel: k, wert: null }); });
  const fest = senden.map(x => ({ ...x, k: x.wert === null ? null : kanon(x.wert) })); // Stand beim Absenden festhalten
  for (let i = 0; i < fest.length; i += 500) {
    const teil = fest.slice(i, i + 500);
    await anfrage(s, `/rest/v1/${SYNC_TAB}?on_conflict=nutzer,schluessel`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: `[${teil.map(x => `{"schluessel":${JSON.stringify(x.schluessel)},"wert":${x.k}}`).join(",")}]` }, token);
    teil.forEach(x => { if (x.k === null) delete s.schatten[x.schluessel]; else s.schatten[x.schluessel] = x.k; });
    merke();
  }
  speichereSync({ ...ladeSync(), zuletzt: Date.now() });
  return neu;
}
// Nie zwei Abgleiche gleichzeitig (auch nicht aus zwei Tabs).
async function syncJetzt() {
  if (!syncAn()) return;
  if (syncState.laeuft) { syncState.nochmal = true; return syncState.laeuft; }
  const lauf = () => navigator.locks ? navigator.locks.request("kochbuch-sync", abgleichen) : abgleichen();
  syncState.laeuft = (async () => {
    try { const neu = await lauf(); syncState.fehler = ""; if (neu) { if (typeof updateNav === "function") updateNav(); if (!document.getElementById("sheet-wrap") && /^#\/(tag|verlauf|plan)/.test(location.hash)) { const y = scrollY; route(); window.scrollTo(0, y); } } }
    catch (e) {
      syncState.fehler = e.code === "42P01" || e.code === "PGRST205" ? "Die Tabelle fehlt noch. Führe zuerst Schritt 2 der Einrichtung aus." : e.message;
      if (e.abgemeldet) { const s = ladeSync(); delete s.sitzung; speichereSync(s); toast("Abgleich: Bitte neu anmelden.", "Öffnen", () => { location.hash = "#/sync"; }); }
    }
    syncState.laeuft = null;
    if (location.hash.startsWith("#/sync")) renderSync();
    if (syncState.nochmal) { syncState.nochmal = false; syncBald(); }
  })();
  return syncState.laeuft;
}
let syncTimer = null;
function syncBald() { if (!syncAn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncJetzt, 1500); }
document.addEventListener("visibilitychange", () => { if (syncAn()) { if (document.visibilityState === "visible") syncBald(); else { clearTimeout(syncTimer); syncJetzt(); } } });
window.addEventListener("online", syncBald);
// Änderungen aus einem zweiten Tab übernehmen, damit keiner den anderen überschreibt.
window.addEventListener("storage", e => { if (e.key === TB_KEY) tb = ladeTb(); else if (e.key === PLAN_KEY) plan = ladePlan(); });

// ---------- Datei ----------
function exportieren() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ kochbuch: 1, erstellt: new Date().toISOString(), daten: sammle() })], { type: "application/json" }));
  a.download = `kochbuch-daten-${iso(heute())}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importieren(datei) {
  let j; try { j = JSON.parse(await datei.text()); } catch (_) {}
  if (!j || j.kochbuch !== 1 || !j.daten) { toast("Das ist keine Kochbuch-Sicherung."); return; }
  const ks = Object.keys(j.daten);
  if (!confirm(`${ks.length} Datensätze einlesen? Einträge von hier bleiben erhalten, gleiche werden durch die Datei ersetzt.`)) return;
  const n = ks.filter(k => j.daten[k] !== null && wendeAn(k, j.daten[k])).length;
  sichereLokal(); syncBald(); updateNav(); toast(`${n} Datensätze eingelesen ✓`);
}

// ---------- Seite ----------
function renderSync() {
  closeSheet();
  const s = ladeSync(), an = !!s.sitzung;
  const wann = s.zuletzt ? new Date(s.zuletzt).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "noch nie";
  const feld = (id, l, typ, v = "", auto = "off", ph = "") => `<label class="fl" for="${id}">${l}<input id="${id}" class="feld" type="${typ}" value="${esc(v)}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" placeholder="${ph}"></label>`;
  $app.innerHTML = `<a class="back muted" href="#/tag">← Tagebuch</a><h1>Abgleich & Sicherung</h1>
    ${an ? `<section class="tziel"><b>✓ Angemeldet als ${esc(s.email || "")}</b><p>Tagebuch, Gewicht, Tagesziel und Wochenplan werden zwischen deinen Geräten abgeglichen. Letzter Abgleich: ${wann}.</p>
        ${syncState.fehler ? `<p class="warn">⚠ ${esc(syncState.fehler)}</p>` : ""}
        <p class="row"><button class="pill" id="y-jetzt">${syncState.laeuft ? "Läuft …" : "🔄 Jetzt abgleichen"}</button><button class="pill" id="y-ab">Abmelden</button></p></section>
        <p class="muted">Anderes Gerät dazunehmen: dort das Kochbuch öffnen, auf diese Seite gehen und mit denselben vier Angaben anmelden.</p>`
      : `<p>Damit Handy und PC denselben Stand haben, brauchst du einen eigenen kostenlosen Online-Speicher bei Supabase. Nur du hast darauf Zugriff.</p>
        <details ${s.url ? "" : "open"}><summary>Einmalig einrichten (etwa 10 Minuten, am besten am PC)</summary><ol class="schritte">
          <li>Auf <a href="https://supabase.com/dashboard" target="_blank" rel="noopener">supabase.com</a> kostenlos registrieren und ein neues Projekt anlegen. Als Region „Central EU (Frankfurt)“ wählen.</li>
          <li>Links „SQL Editor“ öffnen, diesen Text einfügen und auf „Run“ tippen: <button class="pill klein" id="y-sql">📋 Text kopieren</button></li>
          <li>Unter „Authentication“ → „Users“ → „Add user“ → „Create new user“ deine E-Mail und ein neues Passwort eintragen. „Auto Confirm User“ angehakt lassen.</li>
          <li>Unter „Authentication“ → „Sign In / Providers“ die Option „Allow new users to sign up“ ausschalten. Dann kann sich niemand sonst anmelden.</li>
          <li>Unter „Project Settings“ → „API Keys“ den „Publishable key“ kopieren. Die Projekt-Adresse (https://….supabase.co) steht unter „Data API“.</li></ol></details>
        <h2>Anmelden</h2>${syncState.fehler ? `<p class="warn">⚠ ${esc(syncState.fehler)}</p>` : ""}<form id="y-form">
        ${feld("y-url", "Projekt-Adresse", "url", s.url, "url", "https://abc.supabase.co")}${feld("y-key", "Publishable key", "text", s.key, "off", "sb_publishable_…")}
        ${feld("y-mail", "E-Mail", "email", s.email, "username")}${feld("y-pw", "Passwort", "password", "", "current-password")}
        <button class="cta" id="y-an">Anmelden und abgleichen</button></form>`}
    <h2>Sicherung als Datei</h2><p class="muted">Geht auch ohne Online-Speicher. Die Datei enthält dein Tagebuch, Gewicht, Ziel und den Wochenplan.</p>
    <p class="row"><button class="pill" id="y-ex">⬇ Sicherung speichern</button><button class="pill" id="y-im">⬆ Sicherung einlesen</button><input id="y-datei" type="file" accept="application/json,.json" hidden></p>`;
  const el = id => document.getElementById(id);
  el("y-ex").onclick = exportieren; el("y-im").onclick = () => el("y-datei").click();
  el("y-datei").onchange = e => { if (e.target.files[0]) importieren(e.target.files[0]); e.target.value = ""; };
  if (an) {
    el("y-jetzt").onclick = () => { syncJetzt(); el("y-jetzt").textContent = "Läuft …"; };
    el("y-ab").onclick = () => { if (!confirm("Auf diesem Gerät abmelden? Deine Daten bleiben hier und online erhalten.")) return; const x = ladeSync(); delete x.sitzung; speichereSync(x); syncState.fehler = ""; renderSync(); };
    return;
  }
  el("y-sql").onclick = async () => { try { await navigator.clipboard.writeText(await (await fetch("supabase.sql")).text()); toast("Text kopiert ✓"); } catch (_) { window.open("supabase.sql", "_blank"); } };
  el("y-form").onsubmit = async e => {
    e.preventDefault(); const b = el("y-an"); b.disabled = true; b.textContent = "Einen Moment …";
    try { await anmelden(el("y-url").value, el("y-key").value, el("y-mail").value, el("y-pw").value); syncState.fehler = ""; tbState.form = null; await syncJetzt(); toast(syncState.fehler || "Angemeldet und abgeglichen ✓"); }
    catch (err) { toast(err.message); b.disabled = false; b.textContent = "Anmelden und abgleichen"; }
  };
}
syncBald();

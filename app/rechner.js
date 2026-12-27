"use strict";
// Rechenkern für Kalorien und Makros: reine Funktionen ohne Oberfläche und ohne Speicher.
// Gewicht in kg, Größe und Umfänge in cm, Energie in kcal.

const log10 = Math.log10;
const rund = (v, s = 1) => Math.round(v / s) * s;
const KCAL = { p: 4, f: 9, k: 4, a: 7 }; // je g Eiweiß, Fett, Kohlenhydrate, Alkohol
const KCAL_JE_KG = 7700;                 // Energie in 1 kg Körperfett (Faustwert)

function alterAm(geburt, tag) {
  const [y, m, d] = geburt.split("-").map(Number), [ty, tm, td] = tag.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}
const bmi = (kg, cm) => kg / (cm / 100) ** 2;
const bmiText = b => b < 18.5 ? "Untergewicht" : b < 25 ? "Normalgewicht" : b < 30 ? "Übergewicht" : "Adipositas";

// Körperfett nach der Navy-Methode (Hodgdon & Beckett 1984). Fehler rund ±3,5 Prozentpunkte.
function navyKfa(p) {
  const { sex, groesse, bauch, hals, huefte } = p;
  if (!groesse || !bauch || !hals || (sex === "w" && !huefte)) return null;
  const u = sex === "w" ? bauch + huefte - hals : bauch - hals;
  if (u <= 0) return null;
  const v = sex === "w" ? 495 / (1.29579 - 0.35004 * log10(u) + 0.22100 * log10(groesse)) - 450
    : 495 / (1.0324 - 0.19077 * log10(u) + 0.15456 * log10(groesse)) - 450;
  return v >= 3 && v <= 65 ? v : null;
}
const kfa = p => p.kfa || navyKfa(p);

// Ruheumsatz (kcal/Tag). ten Haaf & Weijs 2014 (PLoS One 9:e108460), Original in kJ, hier durch 4,184 geteilt.
const FORMELN = [
  { k: "haaf", n: "ten Haaf", hinweis: "Gewicht, Größe, Alter", f: p => 11.936 * p.kg + 5.87728 * p.groesse - 8.129 * p.alter + (p.sex === "m" ? 191.027 : 0) + 29.279 },
  { k: "haaf-ffm", n: "ten Haaf (Magermasse)", hinweis: "braucht Körperfett", ffm: true, f: p => 22.771 * p.ffm + 484.264 },
  { k: "mifflin", n: "Mifflin-St Jeor", hinweis: "Standard in vielen Apps", f: p => 10 * p.kg + 6.25 * p.groesse - 5 * p.alter + (p.sex === "m" ? 5 : -161) },
  { k: "harris", n: "Harris-Benedict", hinweis: "Fassung von 1984", f: p => p.sex === "m" ? 88.362 + 13.397 * p.kg + 4.799 * p.groesse - 5.677 * p.alter : 447.593 + 9.247 * p.kg + 3.098 * p.groesse - 4.330 * p.alter },
  { k: "katch", n: "Katch-McArdle", hinweis: "braucht Körperfett", ffm: true, f: p => 370 + 21.6 * p.ffm },
];
function ruheumsatz(p, k) {
  const f = FORMELN.find(x => x.k === k) || FORMELN[0], fett = kfa(p);
  if (f.ffm && !fett) return null;
  return f.f({ ...p, ffm: fett ? p.kg * (1 - fett / 100) : null });
}

const ALLTAG = [
  { v: 1.4, n: "Fast nur sitzend", h: "Büro oder Homeoffice, wenig Wege" },
  { v: 1.6, n: "Sitzend, öfter auf den Beinen", h: "Büro mit Wegen, Haushalt, Kinder" },
  { v: 1.8, n: "Überwiegend gehend oder stehend", h: "Verkauf, Gastronomie, Handwerk" },
  { v: 2.0, n: "Körperlich anstrengend", h: "Bau, Landwirtschaft" },
];
const SPORT = [
  { v: 0, n: "Kein Sport" }, { v: 0.1, n: "1–2× pro Woche" }, { v: 0.2, n: "3× pro Woche" }, { v: 0.3, n: "4–5× pro Woche" },
];
const TEMPO = [
  { v: 0, n: "Gewicht halten" }, { v: 10, n: "Gemütlich (−10 %)" }, { v: 20, n: "Moderat (−20 %)" }, { v: 25, n: "Zügig (−25 %)" },
];

// Tagesziel aus dem Profil. `verbrauch` (gemessen) ersetzt die Schätzung aus Ruheumsatz × Aktivität.
function berechneZiel(p) {
  const ruhe = ruheumsatz(p, p.formel) ?? ruheumsatz(p, "haaf");
  const geschaetzt = ruhe * (p.alltag + p.sport);
  const umsatz = p.verbrauch || geschaetzt;
  const hinweise = [];
  const b = bmi(p.kg, p.groesse);
  let tempo = p.tempo;
  if (tempo && b < 18.5) { tempo = 0; hinweise.push("Du liegst im Untergewicht. Deshalb rechne ich ohne Defizit."); }
  let kcal = umsatz * (1 - tempo / 100);
  const boden = p.sex === "m" ? 1500 : 1200;
  if (tempo && kcal < boden) { kcal = Math.min(boden, umsatz); hinweise.push(`Unter ${boden} kcal gehe ich nicht. Mit so wenig Essen deckst du deine Nährstoffe kaum.`); }
  else if (tempo && kcal < ruhe) hinweise.push("Das Ziel liegt unter deinem Ruheumsatz. Ein kleineres Defizit oder mehr Bewegung hält auf Dauer besser.");
  if (p.zielgewicht && bmi(p.zielgewicht, p.groesse) < 18.5) hinweise.push("Dein Zielgewicht läge im Untergewicht. Bitte prüf den Wert.");
  kcal = rund(kcal, 10);
  // Eiweiß und Fett richten sich nach dem Zielgewicht: Fettmasse braucht kein zusätzliches Eiweiß.
  const bezug = Math.min(p.kg, p.zielgewicht || p.kg);
  const eiweiss = rund(p.eiweiss * bezug), fett = rund(p.fett * bezug);
  let k = Math.round((kcal - eiweiss * KCAL.p - fett * KCAL.f) / KCAL.k);
  if (k < 50) hinweise.push("Es bleiben kaum Kohlenhydrate übrig. Nimm weniger Eiweiß, weniger Fett oder ein kleineres Defizit.");
  k = Math.max(0, k);
  const defizit = umsatz - kcal, proWoche = defizit * 7 / KCAL_JE_KG;
  if (proWoche > p.kg * 0.01) hinweise.push("Das wäre mehr als 1 % deines Gewichts pro Woche. Dabei geht leicht auch Muskelmasse verloren.");
  const wochen = p.zielgewicht && p.zielgewicht < p.kg && proWoche > 0.05 ? Math.ceil((p.kg - p.zielgewicht) / proWoche) : null;
  return { kcal, p: eiweiss, f: fett, k, ruhe, umsatz, geschaetzt, defizit, proWoche, wochen, hinweise };
}

// ---------- Auswertung ----------
const tagNr = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
// Trend: an jedem Tag eine Gerade durch die Wiegungen der Umgebung (rund eine Woche zählt am meisten).
// Ein einzelner Ausreißer (Wasser, Salz) zieht kaum, und die Linie hinkt nicht hinterher.
function gewichtsTrend(punkte) {
  const l = punkte.slice().sort((a, b) => a.datum.localeCompare(b.datum)).map(x => ({ ...x, t: tagNr(x.datum) }));
  return l.map(({ t, ...x }) => {
    let s = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    l.forEach(p => { const d = p.t - t, g = Math.exp(-0.5 * (d / 7) ** 2); s += g; sx += g * d; sy += g * p.kg; sxx += g * d * d; sxy += g * d * p.kg; });
    const n = s * sxx - sx * sx;
    return { ...x, trend: l.length > 3 && n > 1e-6 ? (sxx * sy - sx * sxy) / n : sy / s };
  });
}
// Echter Verbrauch aus Tagebuch und Waage: Ø gegessen − Gewichtsänderung pro Tag × 7700.
// Braucht 14 Tage Abstand, 5 Wiegungen und Einträge an mindestens 70 % der Tage, sonst null.
function echterVerbrauch(tage, punkte) {
  const w = punkte.slice().sort((a, b) => a.datum.localeCompare(b.datum));
  if (w.length < 5) return null;
  const von = w[0].datum, bis = w[w.length - 1].datum, spanne = tagNr(bis) - tagNr(von);
  if (spanne < 14) return null;
  const t = tage.filter(x => x.datum >= von && x.datum < bis);
  if (t.length < spanne * 0.7) return null;
  const xs = w.map(x => tagNr(x.datum)), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = w.reduce((a, b) => a + b.kg, 0) / w.length;
  const steigung = xs.reduce((s, x, i) => s + (x - mx) * (w[i].kg - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const essen = t.reduce((s, x) => s + x.kcal, 0) / t.length;
  const v = essen - steigung * KCAL_JE_KG;
  return v > 1000 && v < 6000 ? { kcal: rund(v, 10), essen: Math.round(essen), proWoche: steigung * 7, tage: t.length } : null;
}

if (typeof module !== "undefined") module.exports = { alterAm, bmi, bmiText, navyKfa, kfa, FORMELN, ruheumsatz, berechneZiel, gewichtsTrend, echterVerbrauch, KCAL };

"use strict";
// Wochenplan teilen: als PDF (Teilen-Menü, z. B. WhatsApp) und als Text (wa.me-Link).
// Das PDF entsteht komplett im Browser: Seiten werden gezeichnet, als JPEG gespeichert und in ein PDF verpackt.

const APP_URL = "https://cookingitstar.github.io/kochbuch/app/";
const waLink = t => "https://wa.me/?text=" + encodeURIComponent(t);
const wochenTitel = m => `KW ${kw(m)} · ${kurzDatum(m)} – ${kurzDatum(tagN(m, 6))}${tagN(m, 6).getFullYear()}`;

function planText(eintr, m) {
  const z = [`🍽 Wochenplan ${wochenTitel(m)}`];
  for (let ti = 0; ti < 7; ti++) {
    const es = sortiert(eintr.filter(e => e.datum === iso(tagN(m, ti)))); if (!es.length) continue;
    z.push("", `*${WT[ti]} ${kurzDatum(tagN(m, ti))}*`);
    es.forEach(e => z.push(`${mahl(e.mahlzeit).e} ${rez(e.rezept).name}`));
  }
  z.push("", `Mein Kochbuch: ${APP_URL}`);
  return z.join("\n");
}
function listeText(eintr, m) {
  const z = [`🛒 Einkaufsliste ${wochenTitel(m)}`];
  listeGruppen(eintr).forEach(([b, t]) => { z.push("", `*${b}*`); t.forEach(x => z.push("• " + x)); });
  return z.join("\n");
}

// ---------- Zeichnen (A4 quer, 150 dpi) ----------
const PW = 1754, PH = 1240, MM = PW / 297, PT = 150 / 72;
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
const GRUEN = "#1b3a2f", GELB = "#ffc93c", ROT = "#f4512c", CREME = "#fffbf0", GRAU = "#5b7a6c";

function rr(c, x, y, w, h, r) {
  c.beginPath();
  if (c.roundRect) { c.roundRect(x, y, w, h, r); return; }
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function schrift(c, gew, pt) { c.font = `${gew} ${pt * PT}px ${FONT}`; }
function abstand(c, px) { try { c.letterSpacing = px + "px"; } catch (_) {} }
// Zeilenumbruch auch an Bindestrichen; zu lange Wörter werden zerlegt.
function umbruch(c, text, maxW) {
  const teile = [];
  text.split(" ").forEach((w, wi) => w.split("-").forEach((p, pi, a) => { if (p || a.length === 1) teile.push({ t: p + (pi < a.length - 1 ? "-" : ""), sp: pi === 0 && wi > 0 }); }));
  const zeilen = []; let z = "";
  teile.forEach(({ t, sp }) => {
    const probe = z + (z && sp ? " " : "") + t;
    if (!z || c.measureText(probe).width <= maxW) z = probe; else { zeilen.push(z); z = t; }
    while (c.measureText(z).width > maxW && z.length > 2) { let n = z.length - 1; while (n > 1 && c.measureText(z.slice(0, n) + "-").width > maxW) n--; zeilen.push(z.slice(0, n) + "-"); z = z.slice(n); }
  });
  if (z) zeilen.push(z);
  return zeilen;
}
function neueSeite(pille, titel, zeitraum) {
  const cv = document.createElement("canvas"); cv.width = PW; cv.height = PH; const c = cv.getContext("2d");
  c.fillStyle = CREME; c.fillRect(0, 0, PW, PH);
  c.fillStyle = GELB; c.beginPath(); c.arc(PW - 18 * MM, 12 * MM, 38 * MM, 0, 7); c.fill();
  c.fillStyle = ROT; c.beginPath(); c.arc(PW - 24 * MM, 15 * MM, 8 * MM, 0, 7); c.fill();
  c.textBaseline = "alphabetic";
  schrift(c, 800, 8); abstand(c, 0.16 * 8 * PT);
  const tw = c.measureText(pille).width, ph = 8 * PT * 1.25 + 2.8 * MM;
  c.fillStyle = ROT; rr(c, 13 * MM, 11 * MM, tw + 8.4 * MM, ph, ph / 2); c.fill();
  c.fillStyle = "#fff"; c.fillText(pille, 13 * MM + 4.2 * MM, 11 * MM + ph / 2 + 8 * PT * 0.35);
  abstand(c, 0);
  schrift(c, 800, 28); c.fillStyle = GRUEN; const by = 28 * MM; c.fillText(titel, 13 * MM, by);
  const x2 = 13 * MM + c.measureText(titel).width + 3 * MM;
  schrift(c, 600, 12); c.fillStyle = GRAU; c.fillText(zeitraum, x2, by);
  return { cv, c };
}

function zeichneWoche(eintr, m) {
  const { cv, c } = neueSeite("WOCHENPLAN", `KW ${kw(m)}`, `${kurzDatum(m)} – ${kurzDatum(tagN(m, 6))}${tagN(m, 6).getFullYear()}`);
  const GX = 13 * MM, top = 38 * MM, bottom = 190 * MM, labW = 21 * MM, gap = 2 * MM, kopfH = 11 * MM;
  const cw = (271 * MM - labW - 7 * gap) / 7, rh = (bottom - top - kopfH - 3 * gap) / 3;
  const x0 = GX + labW + gap;
  [...Array(7)].forEach((_, ti) => {
    const x = x0 + ti * (cw + gap);
    c.fillStyle = GRUEN; rr(c, x, top, cw, kopfH, 3 * MM); c.fill();
    c.fillStyle = "#fff"; c.textAlign = "center";
    schrift(c, 800, 10.5); c.fillText(WT[ti], x + cw / 2, top + 5 * MM);
    schrift(c, 500, 7); c.globalAlpha = 0.8; c.fillText(kurzDatum(tagN(m, ti)), x + cw / 2, top + 8.7 * MM); c.globalAlpha = 1; c.textAlign = "left";
  });
  MAHL.forEach((mh, ri) => {
    const y = top + kopfH + gap + ri * (rh + gap);
    c.fillStyle = GELB; rr(c, GX, y, labW, rh, 3 * MM); c.fill();
    c.textAlign = "center"; c.fillStyle = GRUEN;
    schrift(c, 400, 14); c.fillText(mh.e, GX + labW / 2, y + rh / 2 - 0.5 * MM);
    schrift(c, 800, 7.5); c.fillText(mh.n, GX + labW / 2, y + rh / 2 + 6 * MM); c.textAlign = "left";
    [...Array(7)].forEach((_, ti) => {
      const x = x0 + ti * (cw + gap), e = eintr.find(q => q.datum === iso(tagN(m, ti)) && q.mahlzeit === mh.k), r = e && rez(e.rezept);
      if (!r) { c.save(); c.strokeStyle = "rgba(27,58,47,.28)"; c.lineWidth = 1.5; c.setLineDash([7, 6]); rr(c, x + 1, y + 1, cw - 2, rh - 2, 3 * MM); c.stroke(); c.restore(); return; }
      c.save(); rr(c, x, y, cw, rh, 3 * MM); c.clip();
      c.fillStyle = (KAT[r.kategorie] || ["#9a8f78"])[0]; c.fillRect(x, y, cw, rh);
      c.fillStyle = "#fff"; c.fillRect(x + 1.8 * MM, y, cw, rh);
      const tx = x + 1.8 * MM + 2.2 * MM, tw = cw - 1.8 * MM - 4.4 * MM; let ty = y + 2.4 * MM;
      schrift(c, 800, 9.4); c.fillStyle = GRUEN;
      umbruch(c, r.name, tw).forEach(l => { ty += 9.4 * PT * 1.2; c.fillText(l, tx, ty - 9.4 * PT * 0.25); });
      ty += 1.6 * MM;
      const tm = r.tm6stufe === "voll" ? "Thermomix" : r.tm6stufe === "teil" ? "Thermomix teils" : "klassisch";
      schrift(c, 600, 6.8); c.fillStyle = GRAU;
      umbruch(c, `${r.gesamt} Min. · ${tm}${e.portionen !== 2 ? ` · ${e.portionen} P.` : ""}`, tw).forEach(l => { ty += 6.8 * PT * 1.3; c.fillText(l, tx, ty - 6.8 * PT * 0.25); });
      c.restore();
    });
  });
  schrift(c, 600, 7.5); c.fillStyle = GRAU; c.fillText("Mein Kochbuch · Guten Appetit!", GX, 197 * MM);
  return cv;
}

function zeichneListeMit(eintr, m, n, pt) {
  const zeitraum = `${kurzDatum(m)} – ${kurzDatum(tagN(m, 6))}${tagN(m, 6).getFullYear()}`;
  const seiten = []; let s, col = n, y = 0;
  const lueck = (n > 4 ? 7 : 9) * MM, colW = (271 * MM - (n - 1) * lueck) / n, top = 42 * MM, maxY = 202 * MM, lh = pt * PT * 1.25, hh = 7.6 * MM;
  const neueSp = () => { col++; if (col >= n) { s = neueSeite("EINKAUFSLISTE", `KW ${kw(m)}`, zeitraum); seiten.push(s.cv); col = 0; } y = top; };
  const colX = () => 13 * MM + col * (colW + lueck);
  const kopf = name => {
    const { c } = s, x = colX();
    schrift(c, 800, 10.5); c.fillStyle = GRUEN; c.fillText(name, x, y + 4.4 * MM);
    c.fillStyle = GELB; c.fillRect(x, y + 5.8 * MM, colW, 0.7 * MM); y += hh;
  };
  const posH = (c, t) => { schrift(c, 400, pt); return umbruch(c, t, colW - 5.6 * MM); };
  listeGruppen(eintr).forEach(([name, items]) => {
    if (!s || y + hh + 9 * MM > maxY) neueSp();
    kopf(name);
    items.forEach(t => {
      let z = posH(s.c, t), h = z.length * lh + 1.8 * MM;
      if (y + h > maxY) { neueSp(); kopf(name + " (Forts.)"); z = posH(s.c, t); }
      const { c } = s, x = colX();
      c.strokeStyle = GRUEN; c.lineWidth = 1.8; rr(c, x + 0.4, y + 1.2 * MM, 3.2 * MM, 3.2 * MM, 0.8 * MM); c.stroke();
      schrift(c, 400, pt); c.fillStyle = GRUEN; z.forEach((l, i) => c.fillText(l, x + 5.6 * MM, y + 0.9 * MM + (i + 0.8) * lh));
      y += h;
    });
    y += 5 * MM;
  });
  return seiten;
}

// Erst großzügig (4 Spalten), bei langen Listen enger, damit möglichst alles auf eine Seite passt.
function zeichneListe(eintr, m) {
  let res;
  for (const [n, pt] of [[4, 9.5], [5, 9], [5, 8.5]]) { res = zeichneListeMit(eintr, m, n, pt); if (res.length === 1) break; }
  return res;
}

// ---------- PDF aus JPEG-Seiten ----------
function baueSeitenPdf(jpgs) {
  const enc = new TextEncoder(), teile = [], off = []; let len = 0;
  const put = b => { const u = typeof b === "string" ? enc.encode(b) : b; teile.push(u); len += u.length; };
  const obj = (n, kopf, strom) => { off[n] = len; put(`${n} 0 obj\n${kopf}\n`); if (strom) { put("stream\n"); put(strom); put("\nendstream\n"); } put("endobj\n"); };
  const N = 2 + 3 * jpgs.length, B = 841.89, H = 595.28;
  put("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${jpgs.map((_, k) => `${3 + 3 * k} 0 R`).join(" ")}] /Count ${jpgs.length} >>`);
  jpgs.forEach((j, k) => {
    const p = 3 + 3 * k, inhalt = enc.encode(`q ${B} 0 0 ${H} 0 0 cm /Im0 Do Q`);
    obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${B} ${H}] /Resources << /XObject << /Im0 ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
    obj(p + 1, `<< /Length ${inhalt.length} >>`, inhalt);
    obj(p + 2, `<< /Type /XObject /Subtype /Image /Width ${j.w} /Height ${j.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.data.length} >>`, j.data);
  });
  const xref = len;
  put(`xref\n0 ${N + 1}\n0000000000 65535 f \n` + off.slice(1).map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size ${N + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let p = 0; teile.forEach(u => { out.set(u, p); p += u.length; });
  return out;
}
async function baueWochenPdf(eintr, m) {
  const seiten = [zeichneWoche(eintr, m), ...zeichneListe(eintr, m)];
  const jpgs = await Promise.all(seiten.map(cv => new Promise((ok, fail) => cv.toBlob(b => b ? b.arrayBuffer().then(buf => ok({ w: cv.width, h: cv.height, data: new Uint8Array(buf) })) : fail(new Error("Bild")), "image/jpeg", 0.92))));
  return baueSeitenPdf(jpgs);
}

// ---------- Teilen-Knopf ----------
let pdfCache = null;
async function druckVorbereiten(eintr, m) {
  const btn = document.getElementById("d-share"); if (!btn) return;
  const name = `Wochenplan-KW${kw(m)}.pdf`, schluessel = JSON.stringify([eintr.map(e => [e.id, e.datum, e.mahlzeit, e.rezept, e.portionen]), iso(m)]);
  try {
    if (!pdfCache || pdfCache.schluessel !== schluessel) pdfCache = { schluessel, bytes: await baueWochenPdf(eintr, m) };
  } catch (_) { btn.textContent = "PDF konnte nicht erstellt werden"; return; }
  const jetzt = document.getElementById("d-share"); if (!jetzt) return; // Ansicht inzwischen gewechselt
  window.__wochenPdf = pdfCache.bytes;
  jetzt.disabled = false; jetzt.textContent = "📤 PDF teilen (WhatsApp …)";
  jetzt.onclick = async () => {
    const file = new File([pdfCache.bytes], name, { type: "application/pdf" });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `Wochenplan ${wochenTitel(m)}` }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    const url = URL.createObjectURL(file), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("PDF heruntergeladen. Hänge es in WhatsApp als Datei an.");
  };
}

"""Erzeugt die Rezeptseiten aus _daten/rezepte.json. Aufruf: python3 _daten/bauen.py"""
import json, html, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
R = json.loads((ROOT/"_daten/rezepte.json").read_text(encoding="utf-8"))
e = html.escape
CSS = """:root{--bg:#f5f5f7;--card:#fff;--fg:#1d1d1f;--muted:#6e6e73;--line:#d2d2d7;--accent:#0071e3;--chip:#e8e8ed;--font:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display","Helvetica Neue",Helvetica,Arial,system-ui,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#000;--card:#1d1d1f;--fg:#f5f5f7;--muted:#a1a1a6;--line:#424245;--accent:#2997ff;--chip:#2c2c2e;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:17px/1.47 var(--font);letter-spacing:-.022em;-webkit-font-smoothing:antialiased}
main{max-width:680px;margin:0 auto;padding:36px max(20px,env(safe-area-inset-right)) 56px max(20px,env(safe-area-inset-left))}
h1{font:700 2.5rem/1.08 var(--font);letter-spacing:-.03em;margin:0 0 8px}h2{font:700 1.5rem/1.2 var(--font);letter-spacing:-.02em;margin:40px 0 12px}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.muted{color:var(--muted);font-size:.9rem;letter-spacing:-.01em}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.chips span{background:var(--chip);border-radius:980px;padding:4px 13px;font-size:.85rem}
ul.z{list-style:none;padding:0;margin:0;background:var(--card);border-radius:18px;overflow:hidden}ul.z li{padding:12px 20px;border-bottom:1px solid var(--line)}ul.z li:last-child{border-bottom:0}
ol{padding-left:1.4rem;display:grid;gap:14px;margin:0;max-width:62ch}ol li::marker{color:var(--muted);font-weight:600}
.card{display:block;margin-top:12px;padding:18px 20px;background:var(--card);border-radius:18px;color:inherit;transition:transform .2s ease}.card:hover{text-decoration:none}.card:active{transform:scale(.99)}
.card b{font-size:1.25rem;line-height:1.2;font-weight:600}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}"""
def head(t, extra=""):
    return f'<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#f5f5f7"><title>{e(t)}</title><style>{CSS}</style>{extra}</head><body><main>'
for r in R:
    ld = {"@context":"https://schema.org","@type":"Recipe","name":r["name"],"description":r["beschreibung"],
          "recipeYield":f'{r["portionen"]} Portionen',"prepTime":f'PT{r["vorbereitung"]}M',"totalTime":f'PT{r["gesamt"]}M',
          "recipeCategory":r["kategorie"],"recipeIngredient":r["zutaten"],
          "recipeInstructions":[{"@type":"HowToStep","text":s} for s in r["tm6"]]}
    ldj = json.dumps(ld, ensure_ascii=False).replace("<","\\u003c")
    li = "".join(f"<li>{e(z)}</li>" for z in r["zutaten"])
    k = "".join(f"<li>{e(s)}</li>" for s in r["klassisch"])
    t = "".join(f"<li>{e(s)}</li>" for s in r["tm6"])
    page = head(r["name"], f'<script type="application/ld+json">{ldj}</script>') + f"""
<p class="muted"><a href="../">← Alle Rezepte</a></p><h1>{e(r["name"])}</h1><p>{e(r["beschreibung"])}</p>
<div class="chips"><span>{r["portionen"]} Portionen</span><span>{r["gesamt"]} Min. gesamt</span><span>{e(r["eignung"])}</span></div>
<h2>Zutaten</h2><ul class="z">{li}</ul><h2>Thermomix TM6</h2><ol>{t}</ol><h2>Klassisch</h2><ol>{k}</ol>
<p class="muted">Teilen → Bring! übernimmt die Zutaten in die Einkaufsliste.</p></main></body></html>"""
    (ROOT/"rezepte"/f'{r["id"]}.html').write_text(page, encoding="utf-8")
cards = "".join(f'<a class="card" href="rezepte/{r["id"]}.html"><b>{e(r["name"])}</b><br><span class="muted">{e(r["eignung"])} · {r["gesamt"]} Min.</span></a>' for r in R)
(ROOT/"index.html").write_text(head("Kochbuch")+f"<h1>Kochbuch</h1><p class=\"muted\">{len(R)} Rezepte · mit Thermomix-TM6-Anleitung · <a href=\"app/\">Zutatensuche</a></p>{cards}</main></body></html>", encoding="utf-8")

# ---------- App-Daten (app/daten.json) ----------
UNITS = {"g":"g","ml":"ml","EL":"EL","TL":"TL","Prise":"Prise","Prisen":"Prise","Bund":"Bund","Glas":"Glas",
         "Handvoll":"Handvoll","Päckchen":"Päckchen","Stiel":"Stiel","Stiele":"Stiel","Stück":"Stück"}
PLURAL = {"Ei":"Eier","Knoblauchzehe":"Knoblauchzehen","Kartoffel":"Kartoffeln","Tomate":"Tomaten","Apfel":"Äpfel",
          "Frühlingszwiebel":"Frühlingszwiebeln","Zwiebel":"Zwiebeln","rote Zwiebel":"rote Zwiebeln","Karotte":"Karotten",
          "Möhre":"Möhren","Fleischtomate":"Fleischtomaten","Cherrytomate":"Cherrytomaten","saure Gurke":"saure Gurken",
          "Gurke":"Gurken","Lasagneplatte":"Lasagneplatten","getrocknete Tomate in Öl":"getrocknete Tomaten in Öl","Zitrone":"Zitronen"}
SING = {v: k for k, v in PLURAL.items()}
BASIS = ("salz","pfeffer","öl","wasser","backpulver","gemüsebrühe","pulver","oregano","kurkuma","zimt","kreuzkümmel",
         "chiliflocken","gewürz","kräuter","vanille","süßungsmittel","agavendicksaft")
ZRE = re.compile(r"^(?P<m>\d+/\d+|\d+(?:[.,]\d+)?)\s+(?:(?P<u>" + "|".join(UNITS) + r")\s+)?(?P<n>.+)$")
def zutat(t):
    m = ZRE.match(t)
    if not m:
        return {"text": t, "menge": None, "einheit": "", "name": t, "plural": None, "basis": any(b in t.lower() for b in BASIS)}
    a = m["m"]
    menge = int(a.split("/")[0]) / int(a.split("/")[1]) if "/" in a else float(a.replace(",", "."))
    unit = UNITS.get(m["u"] or "", "")
    name = m["n"] if unit else SING.get(m["n"], m["n"])
    return {"text": t, "menge": round(menge, 4), "einheit": unit, "name": name,
            "plural": None if unit else PLURAL.get(name), "basis": any(b in name.lower() for b in BASIS)}
STUFE = {"✅": "voll", "🔶": "teil", "❌": "nein"}
app = []
for r in R:
    d = dict(r)
    d["tm6stufe"] = STUFE.get(r["eignung"][:1], "teil")
    d["zutaten"] = [zutat(z) for z in r["zutaten"]]
    app.append(d)
(ROOT/"app").mkdir(exist_ok=True)
(ROOT/"app/daten.json").write_text(json.dumps({"rezepte": app}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("ok", len(R))

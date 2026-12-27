"""Erzeugt die Rezeptseiten aus _daten/rezepte.json. Aufruf: python3 _daten/bauen.py"""
import json, html, pathlib, re
import naehrwerte
ROOT = pathlib.Path(__file__).resolve().parent.parent
R = json.loads((ROOT/"_daten/rezepte.json").read_text(encoding="utf-8"))
e = html.escape
SITE = "https://cookingitstar.github.io/kochbuch/"
hat_bild = lambda i: (ROOT/"bilder"/f"{i}.jpg").exists()
hat_thumb = lambda i: (ROOT/"bilder"/"t"/f"{i}.webp").exists()
CSS = """:root{--bg:#fffdf0;--fg:#2d2a20;--muted:#7b7560;--line:#f1e8c4;--accent:#bf5600;--chip:#fff1b8}
@media (prefers-color-scheme:dark){:root{--bg:#1f1c14;--fg:#f3eedc;--muted:#b5ab90;--line:#3d3724;--accent:#ffa23d;--chip:#3a3418;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:680px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-right)) 48px max(16px,env(safe-area-inset-left))}
h1{font:800 2rem/1.15 system-ui,sans-serif;margin:0 0 8px;color:#f08a1c}h2{font:800 1.15rem system-ui,sans-serif;margin:28px 0 10px;color:var(--accent)}
a{color:var(--accent)}.muted{color:var(--muted);font-size:.9rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.chips span{background:var(--chip);border-radius:999px;padding:3px 12px;font-size:.85rem}
ul.z{list-style:none;padding:0;margin:0}ul.z li{padding:8px 0;border-bottom:1px solid var(--line)}
ol{padding-left:1.3rem;display:grid;gap:8px;margin:0}
.card{display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}.card b{color:var(--accent)}
.card img{width:72px;height:72px;border-radius:12px;object-fit:cover;flex:none}
.hero{margin:0 0 14px}.hero img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:16px}.hero figcaption{color:var(--muted);font-size:.75rem;margin-top:4px}"""
def head(t, extra=""):
    return f'<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>{e(t)}</title><style>{CSS}</style>{extra}</head><body><main>'
for r in R:
    ld = {"@context":"https://schema.org","@type":"Recipe","name":r["name"],"description":r["beschreibung"],
          "recipeYield":f'{r["portionen"]} Portionen',"prepTime":f'PT{r["vorbereitung"]}M',"totalTime":f'PT{r["gesamt"]}M',
          "recipeCategory":r["kategorie"],"recipeIngredient":r["zutaten"],
          "recipeInstructions":[{"@type":"HowToStep","text":s} for s in r["tm6"]]}
    if hat_bild(r["id"]): ld["image"] = [f'{SITE}bilder/{r["id"]}.jpg']
    ldj = json.dumps(ld, ensure_ascii=False).replace("<","\\u003c")
    li = "".join(f"<li>{e(z)}</li>" for z in r["zutaten"])
    k = "".join(f"<li>{e(s)}</li>" for s in r["klassisch"])
    t = "".join(f"<li>{e(s)}</li>" for s in r["tm6"])
    og = (f'<meta property="og:title" content="{e(r["name"])}"><meta property="og:description" content="{e(r["beschreibung"])}"><meta property="og:type" content="article"><meta property="og:image" content="{SITE}bilder/{r["id"]}.jpg">' if hat_bild(r["id"]) else "")
    hero = (f'<figure class="hero"><img src="../bilder/{r["id"]}.jpg" alt="{e(r["name"])}" width="800" height="600"><figcaption>Bild KI-generiert, kein Foto des echten Gerichts</figcaption></figure>' if hat_bild(r["id"]) else "")
    page = head(r["name"], f'<script type="application/ld+json">{ldj}</script>' + og) + f"""
<p class="muted"><a href="../">← Alle Rezepte</a></p>{hero}<h1>{e(r["name"])}</h1><p>{e(r["beschreibung"])}</p>
<div class="chips"><span>{r["portionen"]} Portionen</span><span>{r["gesamt"]} Min. gesamt</span><span>{e(r["eignung"])}</span></div>
<h2>Zutaten</h2><ul class="z">{li}</ul><h2>Thermomix TM6</h2><ol>{t}</ol><h2>Klassisch</h2><ol>{k}</ol>
<p class="muted">Teilen → Bring! übernimmt die Zutaten in die Einkaufsliste.</p></main></body></html>"""
    (ROOT/"rezepte"/f'{r["id"]}.html').write_text(page, encoding="utf-8")
cards = "".join(f'<a class="card" href="rezepte/{r["id"]}.html">' + (f'<img src="bilder/t/{r["id"]}.webp" alt="" width="72" height="72" loading="lazy">' if hat_thumb(r["id"]) else "") + f'<span><b>{e(r["name"])}</b><br><span class="muted">{e(r["eignung"])} · {r["gesamt"]} Min.</span></span></a>' for r in R)
(ROOT/"index.html").write_text(head("Kochbuch")+f"<h1>Kochbuch</h1><p class=\"muted\">{len(R)} Rezepte · mit Thermomix-TM6-Anleitung · <a href=\"app/\">Zutatensuche →</a></p>{cards}</main></body></html>", encoding="utf-8")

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
    if hat_bild(r["id"]): d["bild"] = f'bilder/{r["id"]}.jpg'
    if hat_thumb(r["id"]): d["thumb"] = f'bilder/t/{r["id"]}.webp'
    d["zutaten"] = [zutat(z) for z in r["zutaten"]]
    d["nw"] = naehrwerte.rezept(r)  # je Portion
    if "fehlt" in d["nw"]: print(f'Achtung {r["id"]}: ohne Nährwerte (in _daten/naehrwerte.py ergänzen):', ", ".join(d["nw"]["fehlt"]))
    app.append(d)
(ROOT/"app").mkdir(exist_ok=True)
(ROOT/"app/daten.json").write_text(json.dumps({"rezepte": app}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print("ok", len(R))

"""Erzeugt die Rezeptseiten aus _daten/rezepte.json. Aufruf: python3 _daten/bauen.py"""
import json, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
R = json.loads((ROOT/"_daten/rezepte.json").read_text(encoding="utf-8"))
e = html.escape
CSS = """:root{--bg:#fbf8f4;--fg:#2a2420;--muted:#6f645b;--line:#e6ddd3;--accent:#b4441f;--chip:#f3e9df}
@media (prefers-color-scheme:dark){:root{--bg:#1c1917;--fg:#efe8e1;--muted:#a89c91;--line:#3a332e;--accent:#e2774f;--chip:#2a2420;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:680px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-right)) 48px max(16px,env(safe-area-inset-left))}
h1{font:700 2rem/1.15 Georgia,serif;margin:0 0 8px}h2{font:700 1.15rem Georgia,serif;margin:28px 0 10px;color:var(--accent)}
a{color:var(--accent)}.muted{color:var(--muted);font-size:.9rem}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.chips span{background:var(--chip);border-radius:999px;padding:3px 12px;font-size:.85rem}
ul.z{list-style:none;padding:0;margin:0}ul.z li{padding:8px 0;border-bottom:1px solid var(--line)}
ol{padding-left:1.3rem;display:grid;gap:8px;margin:0}
.card{display:block;padding:14px 0;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}.card b{color:var(--accent)}"""
def head(t, extra=""):
    return f'<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>{e(t)}</title><style>{CSS}</style>{extra}</head><body><main>'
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
(ROOT/"index.html").write_text(head("Kochbuch")+f"<h1>Kochbuch</h1><p class=\"muted\">{len(R)} Rezepte · mit Thermomix-TM6-Anleitung</p>{cards}</main></body></html>", encoding="utf-8")
print("ok", len(R))

"""Baut einige Seiten des 9:16-Druckbuchs (Stil: kochbuch-stil.css) als HTML nach.
Aufruf: python3 buchseiten.py <ausgabeordner>; danach node buchseiten.js <ausgabeordner> rendert PNGs.
"""
import json, re, sys, html, pathlib, segno

HIER = pathlib.Path(__file__).resolve().parent
REPO = HIER.parent
OUT = pathlib.Path(sys.argv[1]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
CSS = (HIER / 'kochbuch-stil.css').read_text()
R = {r['id']: r for r in json.load(open(REPO / '_daten/rezepte.json'))}
BILD = lambda rid: (REPO / 'bilder' / f'{rid}.jpg').as_uri()
e = html.escape

KAP = [  # Kapitel, Akzentfarbe
    ('Frühstück', '#F2A81D'), ('Hauptgerichte', '#E2553A'), ('Suppen & Vorspeisen', '#14A89D'),
    ('Salate', '#5C8A24'), ('Snacks & Süßes', '#E8467C'), ('Desserts', '#8F5FA8')]
ACC = dict(KAP)

# Seitenzahlen wie im Buch: Titel, 2 Seiten Inhalt, je Kapitel Trennseite + 4 Seiten je Rezept
seite, SEITE, KAPSEITE = 4, {}, {}
for k, _ in KAP:
    KAPSEITE[k] = seite; seite += 1
    for r in R.values():
        if r['kategorie'] == k: SEITE[r['id']] = seite; seite += 4

def doc(body, acc='#E2553A'):
    css = CSS.replace('%ACC%', acc).replace('url(%IMG%)', 'none')
    return f'<!doctype html><html><head><meta charset="utf-8"><style>{css}</style></head><body>{body}</body></html>'

def foot(r, n):
    return f'<div class="foot"><span>{r["id"].upper()} · {e(r["kategorie"])}</span><span>{n}</span></div>'

def titel():
    ids = ['r025', 'r008', 'r040', 'r019', 'r007', 'r055', 'r039', 'r004', 'r017']
    mos = ''.join(f'<div style="background-image:url({BILD(i)})"></div>' for i in ids)
    return doc(f'''<div class="page title"><div class="t"><div class="k">Digitales Kochbuch</div>
      <h1>Mein<br>Kochbuch</h1><p>61 Rezepte · für 2 und 4 Personen<br>klassisch und mit dem Thermomix</p></div>
      <div class="mosaic">{mos}</div></div>''')

def inhalt():
    teile = []
    for k, c in KAP[:2]:
        teile.append(f'<div class="sec" style="--c:{c}">{e(k)}</div>')
        for r in [r for r in R.values() if r['kategorie'] == k][:9]:
            teile.append(f'<div class="e"><span>{e(r["name"])}</span><i></i><b>{SEITE[r["id"]]}</b></div>')
    return doc(f'''<div class="page toc"><span class="kicker">Inhalt</span><h2>Was gibt's heute?</h2>
      {''.join(teile)}<div class="foot"><span>Inhalt</span><span>2</span></div></div>''', '#E2553A')

def trenner(k, nr, kacheln=False):
    rs = [r for r in R.values() if r['kategorie'] == k]
    if kacheln:
        inner = '<div class="grid" style="top:640px">' + ''.join(
            f'<div class="tile" style="height:282px;background-image:url({BILD(r["id"])})"><em>{r["gesamt"]} Min.</em><span>{e(r["name"])}</span></div>'
            for r in rs[:8]) + '</div>'
    else:
        inner = '<div class="list">' + ''.join(
            f'<div class="li"><span>{e(r["name"])}</span><i></i><b>S. {SEITE[r["id"]]}</b></div>' for r in rs) + '</div>'
    return doc(f'''<div class="page divider"><div class="head"><div class="k">Kapitel {nr}</div>
      <h1{' style="font-size:150px"' if kacheln else ''}>{e(k).replace("Hauptgerichte", "Haupt-<br>gerichte")}</h1><p>{len(rs)} Rezepte</p></div>{inner}</div>''', ACC[k])

def cover(rid, sub=None):
    r = R[rid]; n = len(r['name'])
    cls = 'xlong' if n > 40 else 'long' if n > 26 else ''
    chips = [f'{r["vorbereitung"]} Min. aktiv', f'{r["gesamt"]} Min. gesamt']
    tm = '<span class="chip g">Thermomix TM6</span>' if r.get('tm6') else ''
    return doc(f'''<div class="page cover"><div class="ph" style="background-image:url({BILD(rid)})"></div>
      <div class="id">{rid.upper()}</div><div class="sticker"><b>{r["gesamt"]}</b><span>Min.</span></div>
      <div class="card"><span class="kicker">{e(r["kategorie"])}</span><h1 class="{cls}">{e(r["name"])}</h1>
      <p class="sub">{e(sub or r["beschreibung"])}</p>
      <div class="chips">{''.join(f'<span class="chip">{c}</span>' for c in chips)}{tm}</div></div></div>''', ACC[r['kategorie']])

EINH = r'(g|kg|ml|l|EL|TL|Prise|Stück|Dose|Bund|Handvoll|Zehe|Zehen|Pck\.)'
def menge(z, f):
    m = re.match(r'^([\d,\.]+)\s*' + EINH + r'?\s+(.*)$', z)
    if not m: return z, '', ''
    v = float(m.group(1).replace(',', '.')); u = m.group(2) or ''
    def fmt(x):
        s = {0.5: '½', 0.25: '¼', 0.75: '¾', 1.5: '1½'}.get(x)
        return s or (str(int(x)) if x == int(x) else str(x).replace('.', ','))
    return m.group(3), f'{fmt(v)} {u}'.strip(), f'{fmt(v * f)} {u}'.strip()

def zutaten(rid):
    r = R[rid]; f = 4 / r['portionen']; z2 = 2 / r['portionen']
    rows = []
    for z in r['zutaten']:
        name, a, _ = menge(z, 1)
        _, a2, a4 = menge(z, z2)[0], menge(z, z2)[1], menge(z, f)[2]
        rows.append(f'<tr><td>{e(name)}</td><td>{e(a2) or "–"}</td><td>{e(a4) or "–"}</td></tr>')
    url = f'https://api.getbring.com/rest/bringrecipes/deeplink?url=https%3A%2F%2Fcookingitstar.github.io%2Fkochbuch%2Frezepte%2F{rid}.html&source=web'
    qr = segno.make(url, error='m').svg_data_uri(scale=6, border=0, dark='#17332A')
    return doc(f'''<div class="page"><span class="kicker">Zutaten</span><h2>{e(r["name"])}</h2>
      <table><tr><th>Zutat</th><th>2 Pers.</th><th>4 Pers.</th></tr>{''.join(rows)}</table>
      <div class="bring"><div class="qr"><img src="{qr}"></div><div><b>Ab in die Einkaufsliste</b>
      <p>Code scannen oder tippen: Alle Zutaten landen in deiner Bring!-App.</p><a>In Bring! öffnen</a></div></div>
      {foot(r, SEITE[rid] + 1)}</div>''', ACC[r['kategorie']])

TM = re.compile(r'(\d+(?:[,–-]\d+)?\s*(?:Sek\.|Min\.)(?:/(?:\d+\s?°C|Linkslauf|Varoma|Stufe\s*\d+))*)')
def schritte(rid, art):
    r = R[rid]; steps = r[art]
    titel = ('Variante A · Klassisch', 'Topf und Pfanne') if art == 'klassisch' else ('Variante B · Thermomix TM6', 'Mit dem Thermomix')
    out = []
    for i, s in enumerate(steps, 1):
        t = e(s)
        if art == 'tm6': t = TM.sub(lambda m: f'<span class="tm">{m.group(1)}</span>', t)
        out.append(f'<div class="step"><div class="num">{i}</div><div class="stext">{t}</div></div>')
    n = SEITE[rid] + (2 if art == 'klassisch' else 3)
    return doc(f'''<div class="page"><span class="kicker">{titel[0]}</span><h2>{titel[1]}</h2>{''.join(out)}
      {foot(r, n)}</div>''', ACC[r['kategorie']])

SEITEN = [
    ('01_titel', titel()), ('02_inhalt', inhalt()), ('03_kap_fruehstueck', trenner('Frühstück', 1)),
    ('04_r055', cover('r055')), ('05_kap_haupt', trenner('Hauptgerichte', 2, kacheln=True)),
    ('06_r025', cover('r025')), ('07_r025_zutaten', zutaten('r025')),
    ('08_r025_klassisch', schritte('r025', 'klassisch')), ('09_r025_tm6', schritte('r025', 'tm6')),
]
for name, h in SEITEN: (OUT / f'{name}.html').write_text(h)
print(len(SEITEN), 'Seiten in', OUT)

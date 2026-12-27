"""Nährwerte der Rezepte: ordnet jede Zutat einem Lebensmittel zu und rechnet kcal und Makros je Portion aus.

Neue Zutat ohne Treffer? bauen.py meldet sie. Dann hier in LEBENSMITTEL ein Suchmuster (oder eine Zeile) ergänzen.
Kohlenhydrate ohne Ballaststoffe, wie auf deutschen Packungen. Grundnahrungsmittel nach dem Bundeslebensmittelschlüssel 4.0
(Max Rubner-Institut, CC BY 4.0), Fertigprodukte und fettreduzierte Sorten nach üblichen Packungsangaben.
"""
import re

# Suchmuster (Teilwort, klein; ^ = Wortanfang, $ = Ende) | kcal, Eiweiß, Fett, Kohlenhydrate je 100 g | Gewichte in g
# st = 1 Stück, el / tl = Löffel, glas = Abtropfgewicht, bund, hand = Handvoll. Es gilt der ERSTE Treffer von oben.
TABELLE = """
# --- zuerst, weil sonst ein Gewürz-Muster greift ---
crispy chili öl | 650 5 65 12 | el=12
skyr vanille | 75 9.5 0.2 9
# --- zählt nicht (Gewürze, Wasser, Süßstoff) ---
hefeflocken | 350 45 5 20 | el=5
^wasser | 0 0 0 0
mineralwasser | 0 0 0 0
einweichflüssigkeit | 0 0 0 0
erythrit;süßungsmittel | 0 0 0 0
paprikamark | 90 3 1 14 | el=20
^salz;meersalz;kräutersalz;pfeffer;paprikapulver;rauchpaprika;knoblauchpulver;oregano;kreuzkümmel;kurkuma;currypulver;chiliflocken;chilipulver;chipotle;^chili$;zimt$;muskat;majoran;thymian;rosmarin;salbei;sumak;gewürzmischung;-gewürz;lebkuchengewürz;italienische kräuter;getrocknete minze;backpulver;natron;^vanille$;bourbon-vanille;vanillepulver;vanilleextrakt | 0 0 0 0 | st=5
petersilie;koriander;basilikum;schnittlauch;dill;minze;kresse | 35 3 0.6 3.5 | bund=25 st=20 hand=10 el=4
rinderbrühe;gemüsebrühe | 5 0.3 0.2 0.6 | tl=5
# --- Fette, Nussmuse ---
ölspray | 884 0 100 0 | st=1
öl zum braten | 884 0 100 0 | ohne=10
kokosöl | 892 0 99 0 | el=12 tl=4
tomate in öl;tomaten in öl | 293 6.5 16.3 23.3 | st=8
öl$ | 884 0 100 0 | el=12 tl=4
butter$ | 741 0.7 83 0.6 | el=12
erdnussmus | 620 29 49.7 9.9 | el=16
mandelmus | 559 25.3 46.6 4.5 | el=16
haselnussmus | 660 15 63 7 | el=16
tahin | 595 18 56 0.7 | el=15
mayonnaise | 720 1.2 79 2 | el=15
guacamole | 113 1.4 10.2 2 | el=20
# --- Milchprodukte, Käse ---
körniger frischkäse light;körniger frischkäse, leicht | 66 12 0.6 3
körniger frischkäse;hüttenkäse | 98 12.5 4.2 2.7
light frischkäse | 140 8.5 9 5.5
frischkäse | 250 6 24 3.5
feta light | 170 18 10 1.5
feta | 284 15.7 24.1 0.5
mozzarella | 259 17.1 21 0.5
halloumi | 320 22 25 2
harzer | 128 30 0.5 0
eatlean | 169 37 3 0.1
parmesan | 400 35 29 0.1
cheddar | 405 25 34 0.5
käse light;reibekäse light;light-käse;käse, leicht;fettarm | 270 30 16 1
käse | 365 26 29 1
mascarpone | 410 4.5 42 4
kremfresh | 300 2.4 30 3
saure sahne | 115 3.2 10 3.5 | el=20
kochsahne 7 | 105 3.5 7 6.5
sahne | 300 2.4 30 3.2 | el=15
kokosjoghurt | 110 1.3 9 5 | el=25
pflanzlicher joghurt | 55 4 2.5 2.5
stichfester joghurt | 120 4 10 4
joghurt | 66 3.6 3.5 4.7 | el=25
skyr mit kräutern | 75 9.5 1.8 4.5
skyr | 63 11 0.2 4
magerquark | 66 12 0.2 4 | el=30
quark | 66 12 0.2 4 | el=30
mandeldrink;mandelmilch | 14 0.5 1.1 0.2 | el=15
pflanzenmilch | 42 1 1.4 6 | ohne=50 el=15
kokosmilch | 227 2.8 21.9 2.1
milch | 48 3.4 1.6 4.8 | el=15
eiklar | 49 11 0.1 0.7
kleines ei | 137 12.5 9.5 0.7 | st=42
^ei$;^eier$ | 137 12.5 9.5 0.7 | st=53
# --- Fleisch, Fisch ---
dönerfleisch | 215 17 15 3
rinder-minutensteak;rindersteak | 121 22 3.5 0
rinderhochrippe | 155 20.6 8.1 0
hack (mager);hack \\(mager | 145 21 6.5 0
rinderhack | 212 20 14.5 0
hähnchenbrust | 106 23.5 1.2 0
putenbrust | 107 24 1 0
kochschinken | 107 20 2.5 1
schinkenwürfel | 125 21 4 1
geflügel-wiener | 170 14 12 1.5 | st=50
geflügelsalami | 210 24 12 1 | st=5
räucherlachs | 180 22 10 0.5
thunfisch | 95 22.9 0.4 0
garnelen | 80 18 0.8 0.2
# --- Hülsenfrüchte ---
linsen | 334 25.6 2.2 48.8
kichererbsen | 136 7.5 2.7 15.5 | glas=240
dose kidneybohnen | 128 8.5 1 15.1 | st=250
kidneybohnen | 128 8.5 1 15.1 | glas=255
brechbohnen | 25 1.7 0.2 3 | glas=195
edamame | 146 13 6.8 6.2
# --- Getreide, Mehl, Backwaren ---
haferflocken | 370 13.5 7 58.5
hafermehl | 372 13 7 60
buchweizenmehl | 345 11.5 2.5 68
mandelmehl | 390 45 14 7
kaffee-proteinpulver;proteinpulver | 380 76 5 8 | el=10
dinkelvollkornmehl;vollkornmehl | 335 13 2.5 60
dinkelmehl;weizenmehl;^mehl | 345 11.5 1.2 71 | el=10
couscous | 355 12.5 1.8 70
quinoa | 360 13.5 6 58
risottoreis;^reis | 350 7.5 0.8 78
nudeln | 355 12.5 1.5 71
lasagneplatte | 355 12.5 1.5 71 | st=18
flohsamenschalen | 200 2 0.6 2 | el=5
pizzateig | 246 6.5 5.1 42
fladenbrot | 265 8.5 1.5 53 | st=150
baguette | 265 8.5 1.3 54 | st=250
cornflakes | 375 8 1 82 | el=3
spekulatius | 480 6 20 69 | st=8
# --- Nüsse, Samen, Süßes ---
chiasamen | 479 22.1 32.8 3.7 | tl=4 el=12
leinsamen | 490 22 38 1 | tl=4
hanfsamen | 580 32 48 4 | tl=4
sesam | 565 20.9 50.4 1.4 | el=9
kürbiskerne | 588 35.5 46.3 2.8
sonnenblumenkerne | 564 26.1 47.6 4.8
erdnüsse | 614 28.7 49.2 9.9
mandeln | 544 22.3 46.6 3.9
waln | 690 16 67 6 | hand=30
pekan | 720 10 73 4 | hand=30
kakao-nibs | 600 13 50 15 | el=10
kakao | 365 22.6 19.8 10.9 | el=8
schokodrops;zartbitter;dunkle schokolade | 534 6.6 32.3 49.6
schokolade | 535 7 31 56
dattelzucker | 330 2.5 0.5 75 | el=12
dattel | 290 2 0.4 66 | st=20
rosinen | 300 2.5 0.6 68 | el=12
himbeeren | 340 8 5 45 | ohne=5
honig;ahornsirup;agavendicksaft | 305 0.3 0 75 | el=20 tl=7
granatapfelsirup | 280 0.5 0 68 | el=18
apfelmark | 50 0.3 0.2 11 | el=20
# --- Gemüse, Obst ---
süßkartoffel | 119 1.6 0.6 25.2 | st=250
kartoffel | 76 2 0.1 16 | st=120
rahmspinat | 65 3 3.5 3.5
spinat | 20 2.6 0.4 0.6 | hand=30
suppengrün | 32 1.3 0.3 5
karotte;möhre | 35 0.8 0.2 6.8 | st=80
kürbis | 45 1.2 0.2 9
cherrytomate;cocktailtomate;mini-tomate | 20 0.9 0.2 3.2 | st=15
passierte tomaten | 32 1.5 0.3 5
dosentomaten | 24 1.2 0.2 3.8
tomatenmark | 95 4.5 0.5 16 | el=20
tomatensoße;salsa | 45 1.4 1 7 | el=20
fleischtomate | 18 0.9 0.2 2.6 | st=200
tomate | 18 0.9 0.2 2.6 | st=90
ajvar | 80 1.2 5 6 | el=20
spitzpaprika | 35 1 0.4 6 | st=100
aus dem glas, geröstet | 35 1 0.5 5
paprika | 32 1 0.3 5.5 | st=150
kleiner brokkoli | 35 3.6 0.6 2.3 | st=250
brokkoli | 35 3.6 0.6 2.3 | st=350
blumenkohl | 25 2.2 0.3 2.5
rosenkohl | 43 4 0.4 4 | st=15
rotkohl | 27 1.5 0.2 4 | st=900
kohlrabi | 27 2 0.2 3.8 | st=200
sellerie | 25 1.5 0.3 2.5
rote bete | 43 1.5 0.1 8.5
zucchini | 19 1.6 0.3 2.2 | st=200
saure gurke | 15 0.8 0.2 2 | st=40
kleine salatgurke | 13 0.6 0.2 1.8 | st=200
gurke | 13 0.6 0.2 1.8 | st=300
rucola | 27 2.6 0.7 2.1 | hand=20
frühlingszwiebel | 32 1.8 0.3 4.5 | st=20
zwiebel;schalotte | 32 1.2 0.2 5 | st=80
knoblauch | 97 6 0.4 3 | st=4
ingwer | 60 1.5 0.8 11 | st=20
grüne chili;rote chili | 35 1.5 0.4 5 | st=10
jalape | 25 1 0.4 3 | el=12
mais | 90 3 1.3 16 | glas=285
oliven | 140 0.8 14.8 0
avocado | 132 1.4 12.5 1.4 | st=150
granatapfelkerne | 75 1.2 0.8 14 | hand=30 el=12
zitronensaft | 25 0.4 0.2 2.5 | el=15 tl=5
zitrone | 25 0.4 0.2 2.5 | st=40
orange | 45 1 0.2 8.5 | st=150
apfel$;^äpfel | 54 0.3 0.2 12 | st=150
sauerkirschen | 55 0.9 0.4 10
banane | 93 1.1 0.2 21 | st=115
mango | 62 0.6 0.4 13
# --- Würzen, Trinken ---
coco aminos | 90 1 0 20 | el=16
sojasauce | 66 6.3 0.9 5.5 | el=16
sriracha | 110 1.5 1 22 | tl=6
senf | 111 5.5 7 2.9 | el=15 tl=6
balsamico | 90 0.4 0 19 | el=15
apfelessig;essig | 20 0.1 0 0.6 | el=15
weißwein | 72 0.1 0 2.5
kaffee | 2 0.1 0 0.3
"""

STANDARD = {"el": 12, "tl": 4, "bund": 25, "glas": 240, "hand": 30, "ohne": 0, "päckchen": 15, "stiel": 1}

# Rezepte, die in Stücken gegessen werden: Anzahl aus der Anleitung (ganzes Rezept).
STUECK = {"r010": [6, "Patties"], "r015": [4, "Fladen"], "r017": [7, "Brötchen"], "r020": [8, "Brötchen"], "r021": [4, "Tacos"],
          "r022": [4, "Fladenbrote"], "r031": [2, "Pizzen"], "r036": [8, "Hot Pockets"], "r049": [2, "Handbrote"],
          "r052": [9, "Snacks"], "r057": [6, "Bratlinge"]}


def _lies():
    zeilen = []
    for z in TABELLE.strip().splitlines():
        if not z.strip() or z.startswith("#"):
            continue
        teile = [t.strip() for t in z.split("|")]
        werte = [float(x) for x in teile[1].split()]
        gew = dict(p.split("=") for p in teile[2].split()) if len(teile) > 2 else {}
        for m in teile[0].split(";"):
            roh = m.strip().replace("\\", "")
            muster = ("(?:^|[\\s(-])" if roh.startswith("^") else "") + re.escape(roh.strip("^$")) + ("(?=$|[\\s,(])" if roh.endswith("$") else "")
            zeilen.append((re.compile(muster), roh.strip("^$"), werte, {k: float(v) for k, v in gew.items()}))
    return zeilen


LEBENSMITTEL = _lies()
_BRUCH = {"¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3}
_EINHEIT = {"g": "g", "ml": "g", "el": "el", "tl": "tl", "prise": "0", "prisen": "0", "bund": "bund", "glas": "glas", "gläser": "glas",
            "handvoll": "hand", "päckchen": "päckchen", "stiel": "stiel", "stiele": "stiel", "stück": "st", "blätter": "stiel", "zweige": "stiel", "spritzer": "st"}


def _menge(text):
    """'1½ TL Olivenöl' -> (1.5, 'tl', 'olivenöl')"""
    m = re.match(r"^(\d+(?:[.,]\d+)?)?\s*(?:/\s*(\d+))?\s*([¼½¾⅓⅔])?\s*(.*)$", text.strip())
    zahl, nenner, bruch, rest = m.groups()
    if zahl is None and bruch is None:
        return None, "ohne", text.lower()
    n = float((zahl or "0").replace(",", "."))
    if nenner:
        n /= float(nenner)
    n += _BRUCH.get(bruch, 0)
    w = rest.split(" ", 1)
    if len(w) == 2 and w[0].lower() in _EINHEIT:
        return n, _EINHEIT[w[0].lower()], w[1].lower()
    return n, "st", rest.lower()


def finde(name):
    for muster, roh, werte, gew in LEBENSMITTEL:
        if muster.search(name):
            return roh, werte, gew
    return None


def zutat(text):
    """-> (Muster, Gramm, Werte je 100 g) oder None, wenn das Lebensmittel oder sein Gewicht unbekannt ist."""
    n, einheit, name = _menge(text)
    t = finde(name)
    if not t:
        return None
    roh, werte, gew = t
    if einheit == "0" or not any(werte):
        return roh, 0.0, werte
    if n is None:
        return roh, gew.get("ohne", 0.0), werte
    if einheit == "g":
        return roh, n, werte
    je = gew.get(einheit, STANDARD.get(einheit))
    return (roh, n * je, werte) if je is not None else None


def rezept(r):
    """Nährwerte je Portion: {kcal, p, f, k, g} plus 'fehlt' (nicht erkannte Zutaten) und 'stk' (Stückzahl des ganzen Rezepts)."""
    summe, gramm, fehlt = [0.0] * 4, 0.0, []
    for text in r["zutaten"]:
        z = zutat(text)
        if z is None:
            fehlt.append(text)
            continue
        gramm += z[1]
        for i in range(4):
            summe[i] += z[2][i] * z[1] / 100
    n = r["portionen"]
    d = {"kcal": round(summe[0] / n), "p": round(summe[1] / n, 1), "f": round(summe[2] / n, 1), "k": round(summe[3] / n, 1)}
    if fehlt:
        d["fehlt"] = fehlt
    if r["id"] in STUECK:
        d["stk"] = STUECK[r["id"]]
    return d


if __name__ == "__main__":  # Kontrolle: python3 _daten/naehrwerte.py [r001 …]
    import json, pathlib, sys
    alle = json.loads((pathlib.Path(__file__).parent / "rezepte.json").read_text(encoding="utf-8"))
    for r in alle:
        if len(sys.argv) > 1 and r["id"] not in sys.argv[1:]:
            continue
        print(r["id"], r["name"], rezept(r))
        if len(sys.argv) > 1:
            for t in r["zutaten"]:
                z = zutat(t)
                print("   ", t, "->", f"{z[0]}: {z[1]:.0f} g, {z[2][0] * z[1] / 100:.0f} kcal" if z else "???")

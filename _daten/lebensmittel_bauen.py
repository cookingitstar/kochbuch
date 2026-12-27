"""Erzeugt app/lebensmittel.json (Lebensmittelsuche im Tagebuch) aus dem Bundeslebensmittelschlüssel 4.0.

Aufruf: python3 _daten/lebensmittel_bauen.py BLS_4_0_Daten_2025_DE.xlsx   (braucht openpyxl)
Daten:  https://www.blsdb.de/download, Lizenz CC BY 4.0
Quelle: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. DOI 10.25826/Data20251217-134202-0
Geändert: Auswahl der Spalten, gerundet, Energie laut Errata (August 2026) um doppelt gezählte Oligosaccharide berichtigt.
"""
import json, pathlib, sys
import openpyxl

ZIEL = pathlib.Path(__file__).resolve().parent.parent / "app" / "lebensmittel.json"
SPALTEN = ["BLS Code", "Lebensmittelbezeichnung", "ENERCC ", "PROT625 ", "FAT ", "CHO ", "ALC ", "OLSAC "]


def gruppe(code, alkohol):
    if code[0] == "P":
        return "alkohol" if alkohol > 0.5 else "suess"
    # D ohne D0 = Kuchen, Torten, Plätzchen; S = Süßwaren, Eis; N0/N3 und N2 = Limonaden, Eistee, Saftgetränke
    if code[0] == "S" and code[:2] != "S7" or code[0] == "D" and code[1] in "1234567" or code[:2] in ("N0", "N2", "N3"):
        return "suess"
    return "unterwegs" if code[:2] == "D0" else "lebensmittel"


def main(datei):
    blatt = openpyxl.load_workbook(datei, read_only=True).worksheets[0]
    zeilen = blatt.iter_rows(values_only=True)
    kopf = [str(x) for x in next(zeilen)]
    idx = [next(i for i, k in enumerate(kopf) if k.startswith(s) and "Daten" not in k and "Referenz" not in k) for s in SPALTEN]
    aus = []
    for z in zeilen:
        code, name, *w = (z[i] for i in idx)
        if not code or not isinstance(w[0], (int, float)) or "ardelle" in name:  # Sardelle: Fettwert laut Errata falsch
            continue
        kcal, p, f, k, a, ol = (x if isinstance(x, (int, float)) else 0 for x in w)  # "<LOD" = nicht nachweisbar
        r = lambda v: int(v) if round(v, 1) == int(v) else round(v, 1)
        aus.append([" ".join(name.split()), round(kcal - 2 * ol), r(p), r(f), r(k), r(a), gruppe(code, a)])
    aus.sort(key=lambda x: x[0].lower())
    ZIEL.write_text("[" + ",\n".join(json.dumps(x, ensure_ascii=False, separators=(",", ":")) for x in aus) + "]\n", encoding="utf-8")
    print(len(aus), "Lebensmittel,", ZIEL.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main(sys.argv[1])

# Kochbuch

Rezeptseiten. Neu bauen: `python3 _daten/bauen.py`

## App
`app/` enthält die Kochbuch-App (Zutatensuche, Portionsrechner, offlinefähig, als PWA installierbar).
Daten erzeugen: `python3 _daten/bauen.py` (schreibt Rezeptseiten und `app/daten.json`).

## Kalorien und Makros
- `_daten/naehrwerte.py` ordnet jede Zutat einem Lebensmittel zu und rechnet kcal, Eiweiß, Fett und Kohlenhydrate je Portion aus. `bauen.py` schreibt sie als `nw` in `app/daten.json` und meldet Zutaten, die es nicht kennt. Kontrolle: `python3 _daten/naehrwerte.py r001`
- `app/rechner.js`: Formeln (ten Haaf, Mifflin-St Jeor, Harris-Benedict, Katch-McArdle, Navy), Tagesziel, Gewichtstrend, gemessener Verbrauch
- `app/tagebuch.js`: Tagebuch, Tagesziel, Verlauf, Barcode (Open Food Facts) · `app/schnell.js`: Schnellauswahl
- `app/lebensmittel.json`: Lebensmittelsuche, erzeugt mit `_daten/lebensmittel_bauen.py` aus dem Bundeslebensmittelschlüssel (Max Rubner-Institut (2025): BLS, Version 4.0, DOI 10.25826/Data20251217-134202-0, CC BY 4.0; gekürzt, gerundet, Energie laut Errata berichtigt)
- `app/sync.js`, `app/supabase.sql`: freiwilliger Abgleich über ein eigenes Supabase-Projekt, Sicherung als Datei

Persönliche Daten (Gewicht, Tagebuch, Zugang) stehen nur im Browser und im eigenen Supabase-Projekt, nie in diesem Repo.

## Bestellen und Startseite
- `app/bestellen.js`: Einkauf bei REWE (Shop-Suche je Zutat) und Picnic (Liste kopieren), ohne Provision und ohne Zugriff auf Kundenkonten
- `start/index.html`: Klickmuster der Startseite für Tester. Offen: Impressum, Datenschutz (gelb markiert) und die Store-Adressen in `STORE`

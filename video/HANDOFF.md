# Handoff: Kochbuch-Werbevideo (9:16, 45 s)

Stand: 2026-12-15

## Ziel
Ein Werbevideo für die Kochbuch-App (Webseite `app/`): Scroll-Aufnahmen und Standbilder der App, alle Funktionen gezeigt, jede Szene mit Bauchbinde, dazu kurz das 9:16-Druckbuch zum Durchblättern. Für LinkedIn, ohne Ton. Als Nächstes soll der Stil ein **eigener Skill** werden, damit Karsten ihn für andere Videos nutzen kann.

## Ergebnis
| Was | Wo |
|---|---|
| Fertiges Video `Kochbuch_Werbevideo.mp4` (45,1 s, 1080×1920, 30 fps, H.264, ~36 MB, ohne Ton) | An Karsten geschickt. **Nicht im Repo** (per `.gitignore` ausgeschlossen) |
| Skripte | Repo `cookingitstar/kochbuch`, Ordner `video/`, Branch `claude/bold-ride-gqm1sj`, Entwurfs-PR #10 |
| Zwischendateien (App-Aufnahmen, Buchseiten-PNGs, Bauchbinden-WebMs) | Nur im alten Container, verloren. Lassen sich mit den Skripten neu erzeugen |

## Festgelegte Entscheidungen (nicht neu diskutieren)
- **Format:** hochkant 9:16, 30–45 Sekunden, kein Ton (Musik kommt über LinkedIn), **kein Link und kein QR-Code** im Video.
- **Look:** wie das Kochbuch. Sonnengelber Hintergrund (#FFC93C) mit langsam wandernden Kreisen (Orange, Tomatenrot #E2553A, Grün #2FA866), Schrift Waldgrün #17332A, Titel in Inter Display Black, Text in Inter. Die App läuft in einem dunkelgrünen Handyrahmen.
- **Bauchbinden:** Creme-Karte (#FFFBF2) mit grüner Kante links, tomatenrote Kicker-Pille oben, Titel in Inter Display Black, Unterzeile in Grün-Grau, angeschnittener Sonnenkreis rechts oben. Gebaut mit dem Skill **lower-thirds**.
- **Druckbuch:** darf vorkommen, als 3D-Blättern durch einzelne Seiten. Das Original-PDF war nicht vorhanden, deshalb sind die Seiten mit `kochbuch-stil.css` (aus dem Buch-Handoff) und den echten Rezeptdaten nachgebaut.
- **Arbeitsweise, die Karsten mag:** erst eine Szenenliste mit Bauchbindentexten zum Abnicken, dann aufnehmen und schneiden.

## Szenen (Zeitplan in `video.html`, Konstante `SEG`)
| Zeit | Szene | Bauchbinde (Kicker · Titel · Unterzeile) |
|---|---|---|
| 0–3 s | Intro: „Dein Kochbuch“, „Nie wieder Rezepte suchen.“, fliegende Fotokarten, Handy kommt von unten | – |
| 3–7 | heute: Vorschlag für heute, 2× würfeln | Startseite · Was koche ich heute? · Ein Tipp, ein neuer Vorschlag |
| 7–9,8 | suche: „Feta“ tippen | Suche · Such nach Zutaten · Was im Kühlschrank ist, wird zum Rezept |
| 9,8–13,8 | rezept r025: Portionen 2 → 4 | Rezept · Portionen anpassen · Alle Mengen rechnen sich mit |
| 13,8–16,5 | varianten: Klassisch ↔ Thermomix | Zubereitung · Jedes Rezept doppelt · Klassisch und für den Thermomix |
| 16,5–19,5 | kochen: 5 Sterne, Bildschirm anlassen | Kochen · Bewerten und kochen · Der Bildschirm bleibt an |
| 19,5–24,9 | woche: Feta + Kürbis, 2 Mahlzeiten frei, Vorschlag erstellen | Wochenplan · Woche auf Knopfdruck · Frühstück, Mittag und Abend für 7 Tage |
| 24,9–28,5 | umplanen: Plan übernehmen, Gericht per Ziehen auf Dienstag | Wochenplan · Einfach umplanen · Gerichte per Ziehen verschieben |
| 28,5–32,5 | einkauf: 2 Artikel abwählen, 2× „An Bring!“ | Einkauf · Einkaufsliste fertig · Zusammengefasst und direkt an Bring! |
| 32,5–35,5 | teilen: Druckansicht, Zoom auf A4-Vorschau, WhatsApp | Teilen · Plan teilen · Als PDF, per WhatsApp oder ausgedruckt |
| 35,5–41,5 | Buch: 9 Seiten, schnell geblättert, langsam bei r025 | Druckbuch · Auch als Kochbuch · Alle Rezepte als PDF im Handyformat |
| 41,5–45 | Outro: Mosaik aller 61 Fotos, App-Symbol, „Dein Kochbuch“, „61 Rezepte · offline · als App installierbar“, Pillen Wochenplan/Einkaufsliste/Thermomix | – |

## Neu bauen
Voraussetzungen: Node mit `playwright` (im Container vorinstalliert), ffmpeg mit libvpx-vp9 und libx264, Python mit `Pillow` und `segno` (`pip install segno`), Inter/Inter Display unter `/usr/share/fonts/opentype/inter/`, Skill `lower-thirds` unter `~/.claude/skills/lower-thirds/`.

```bash
cd /home/user/kochbuch && python3 -m http.server 8765 &        # App ausliefern
cd video
A=/pfad/aufnahme; B=/pfad/buch; L=/pfad/lt
node capture.js $A                         # alle 9 App-Szenen (~3 Min.); Teilauswahl: node capture.js $A woche,umplanen,einkauf,teilen
python3 buchseiten.py $B && node buchseiten.js $B
R=~/.claude/skills/lower-thirds/scripts/render.mjs
for c in 0 1 2 3 4 5 6 7 8 9; do node $R bauchbinden.html --check --card $c; node $R bauchbinden.html $L/bb$c.webm --card $c; done
ln -sfn $B buch
node render.js $A - /pfad/stills --stills 1,5,12,22,37,44    # Standbilder prüfen
node render.js $A $L Kochbuch_Werbevideo.mp4                  # ganzes Video (~4 Min.)
```
- `capture.js` leert zu Beginn den localStorage. Die Szenen umplanen, einkauf und teilen brauchen den Plan aus der Szene woche, also immer gemeinsam mit ihr aufnehmen.
- `render.js` schreibt zuerst `…_ohne_bauchbinden.mp4` und legt dann `bb0`–`bb9` per ffmpeg-Overlay zur Startzeit jeder Szene darüber.
- Die Länge einer Bauchbinde steht in `bauchbinden.html` (`CARDS[].dur`) und muss zur Szenenlänge in `video.html` (`SEG[].d`) passen.

## Technik in Kürze
- **Aufnahme:** Viewport 405×720 mit deviceScaleFactor 2,667, also 1080×1920. Ein JPEG je Bild, `frames.json` je Szene mit Tipp-Punkt (x, y, Phase). Nach jedem Klick wird die Scrollposition wiederhergestellt, weil die App beim Neurendern nach oben springt. Externe Links (Bring!, WhatsApp) werden blockiert.
- **Compositor:** `video.html` ist eine DOM-Bühne, `window.draw(frame)` setzt alle Transformationen. `render.js` macht pro Bild einen Screenshot und gibt ihn per Pipe an ffmpeg. Die App-Szenen werden über `a`/`b`/`d` zeitlich gestaucht. Zooms laufen über `zoom: [[vonFrame, bisFrame, Faktor, fx, fy]]`.
- **Buch:** Seiten drehen per CSS-3D (`rotateY` um die linke Kante) mit Licht- und Schattenverlauf. Die Startzeiten stehen in `FLIPS`.

## Offene Punkte
1. **Skill bauen (nächster Schritt, von Karsten gewünscht):** Den Stil als wiederverwendbaren Skill verallgemeinern, Arbeitsname „app-werbevideo“ (Name noch nicht bestätigt).
   - Eine Konfigurations-JSON je Video: Farben, Schriften, Intro, Szenen mit URL und Aktionen (scroll/tap/type/drag/zoom), Bauchbinden, optionale Blätterseiten, Outro.
   - Feste Skripte für Aufnahme, Bauchbinden, Schnitt und Prüfung (Kontaktbögen), dazu eine SKILL.md mit dem Ablauf: Szenenliste abstimmen → aufnehmen → Standbilder prüfen → rendern → mit SendUserFile schicken.
   - Kochbuch-Look als Standard, Farben umschaltbar. Das Kochbuch-Video als Beispielkonfiguration.
   - Als ZIP liefern. Karsten lädt es selbst hoch (claude.ai → Einstellungen → Funktionen → Skills, oder in seine Plugin-Sammlung). Von hier aus lässt sich das nicht installieren.
2. **PR #10** ist ein Entwurf ohne CI und ohne Kommentare. Mergen nur, wenn Karsten es sagt.
3. **Das Video in Bewegung** wurde nur über Einzelbilder geprüft. Karsten fand den Schnitt „sehr, sehr gut“.
4. **Kleinigkeiten, falls nachgebessert werden soll:**
   - Bei 23 s verdeckt die Bauchbinde halb den Knopf „Vorschlag erstellen“.
   - Beim Übergang Buch → Outro (~41,3 s) überlagern sich beide kurz.
   - Die App-Aufnahmen zeigen KW 51/52 2026; bei einer neuen Aufnahme ändert sich das Datum.

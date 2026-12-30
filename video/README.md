# Werbevideo (9:16, 45 s)

Ablauf (App lokal starten: `python3 -m http.server 8765` im Repo-Ordner):

1. `node capture.js <aufnahme>`: nimmt die App Bild für Bild auf (9 Szenen, 1080x1920).
2. `python3 buchseiten.py <buch> && node buchseiten.js <buch>`: baut Seiten des 9:16-Druckbuchs nach (Stil `kochbuch-stil.css`).
3. Bauchbinden mit dem Skill *lower-thirds*: `node <skill>/scripts/render.mjs bauchbinden.html <lt>/bbN.webm --card N` (N = 0 bis 9).
4. `ln -s <buch> buch && node render.js <aufnahme> <lt> Kochbuch_Werbevideo.mp4`: setzt alles in `video.html` zusammen und legt die Bauchbinden darüber.

Zeitplan, Zooms und Texte stehen in `video.html` (SEG) und `bauchbinden.html` (CARDS).

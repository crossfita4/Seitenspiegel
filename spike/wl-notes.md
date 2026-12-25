# Machbarkeit Weightlifting-Analyse (Aufgabe 1)

Stand: 25.12.2026.

## Entscheid

- **Kreissuche auf Bildkanten trägt.** Antippen und Verfolgen funktionieren auf erzeugten Testbildern und auf dem Beispielvideo des Nutzers.
- **Der automatische Vorschlag bleibt (REQ-004).** Im Beispielvideo ist die Scheibe in fünf Stichproben jeweils der stärkste Kreis (Stärke 0,069 bis 0,104), Störungen liegen bei höchstens 0,033. Die Schwelle steht auf 0,055. Sie ist an einem einzigen Gym eingestellt; Antippen bleibt der sichere Weg.

## Verfahren

- `js/wl/circle.js`: Kanten mit Sobel (nach leichter Glättung), jeder Kantenpunkt stimmt entlang seiner Richtung für Mittelpunkte, getrennt nach Radius. Lage auf Teilpixel über den Schwerpunkt der Stimmen, Radius über eine Parabel durch drei Radien.
- Radien nur im Bereich plausibler Scheiben (3,5 % bis 14 % der Bildhöhe). Ohne diese Grenze gewinnt die Nabe gegen den Scheibenrand.
- `js/wl/tracker.js`: Suche um die erwartete Lage (letzte Lage plus letzte Bewegung), Radius ±8 %. Verloren, wenn die Stärke unter 38 % des Ausgangswerts fällt; dann wächst das Suchfeld, geraten wird nicht. Lücken bis 0,3 s werden geradlinig überbrückt.

## Messwerte

Befehl für die erzeugten Bilder: `node --test tests/unit/wl-circle.test.mjs tests/unit/wl-tracker.test.mjs` (14 Tests bestanden).

| Prüfung | Ergebnis |
|---|---|
| Tipp bis 17 Pixel neben der Mitte | Mitte höchstens 10 % des Radius daneben, Radius ±1,5 Pixel |
| Bekannte Bahn über 90 Bilder | im Mittel unter 1 Pixel, nirgends über 2,5 Pixel |
| Mit Bewegungsunschärfe | höchstens 5 % verloren, höchstens 4 Pixel daneben |
| 0,2 s verdeckt | wiedergefunden, Lücke überbrückt |
| 1,5 s verdeckt | als verloren gemeldet, keine geratenen Punkte |
| Bild ohne Scheibe | kein Vorschlag |

Beispielvideo des Nutzers (Umsetzen und Stossen, 720×1280, 1535 Bilder, vermutlich Zeitlupe), Befehl:
`node tests/tools/track-video.mjs original.mov --green export-wl-analysis.mov`

| Lauf | Verfolgt | Abstand zur Bahn aus WL Analysis |
|---|---|---|
| alle Bilder, mit Tipp 12 Pixel daneben | 100 % | Mittel 0,9, 95 % unter 2,3, grösster 4,6 Pixel |
| alle Bilder, mit automatischem Vorschlag | 100 % | Mittel 0,9, grösster 4,6 Pixel |
| jedes 8. Bild, mit automatischem Vorschlag | 100 % | Mittel 0,9, grösster 4,5 Pixel |

Die Scheibe hat im Video 121 Pixel Durchmesser. Bei 45 cm entspricht 1 Pixel rund 0,37 cm.
Rechenzeit in Node: rund 4 ms je Bild einschliesslich Dekodieren, Vorschlag rund 280 ms.

## Nicht abgedeckt

- Normales Tempo mit echter Bewegungsunschärfe (das Beispiel ist scharf, weil Zeitlupe).
- Das über WLAN übertragene, komprimierte Bild.
- Andere Gyms, dunkle Scheiben vor dunklem Hintergrund, Scheiben im Ständer direkt hinter der Hantel.
- Zahlenvergleich mit WL Analysis: Zeitlupenfaktor, Hantelgewicht und Scheibendurchmesser des Beispiels sind nicht bekannt.

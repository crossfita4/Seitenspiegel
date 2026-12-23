# Machbarkeit der Verzögerung (Aufgabe 1)

Stand: 23.12.2026, gemessen in Google Chrome (headless, künstliche Kamera 640x360, 30 Bilder pro Sekunde).

## Entscheid

**WebCodecs als Standard, Einzelbilder als Ersatz.** Das Wiedergabegerät kodiert das Bild fortlaufend neu, hält die kodierten Bilder in einer Warteschlange und dekodiert sie nach Ablauf der Verzögerung. Kann der Browser WebCodecs nicht oder schlägt es fehl, wechselt die App selbst auf das Ersatzverfahren (verkleinerte Einzelbilder, 12 Bilder pro Sekunde, längste Seite 480 Pixel).

## Messwerte

Befehl: `node tests/e2e/spike-delay.mjs --long`

| Verfahren | Live | 2 s | 5 s | 10 s | Warteschlange bei 10 s, Start → nach 2 min | Speicher (JS-Heap) |
|---|---|---|---|---|---|---|
| WebCodecs | 7 ms | 2014 ms | 5010 ms | 10028 ms | 300 → 300 Einträge | 2 MB, kein Zuwachs |
| Einzelbilder | 7 ms | 2068 ms | 5104 ms | 10113 ms | 106 → 107 Einträge | 2 MB, kein Zuwachs |

Die Abweichung liegt in allen Stufen unter 0,3 Sekunden. Der JS-Heap enthält die Bilddaten nicht (sie liegen ausserhalb); die stabile Länge der Warteschlange ist der eigentliche Beleg, dass nichts anwächst. Grössenordnung der Bilddaten bei 10 s: WebCodecs etwa 3 MB (2,5 Mbit/s), Einzelbilder bis etwa 60 MB.

## Safari auf iPhone und iPad (nicht gemessen)

- Hier nicht testbar. WebCodecs für Video gibt es laut Browser-Dokumentation in Safari ab 16.4; welche Codecs der Encoder dort annimmt, prüft die App zur Laufzeit (VP8, dann H.264, dann VP9).
- Trägt keiner, greift das Ersatzverfahren automatisch.
- Risiko für den Gerätetest (Aufgabe 8): Bildrate und Wärmeentwicklung auf älteren iPads bei 10 s.

## Beobachtung für den Betrieb

Der Browser bremst Seiten im Hintergrund stark (rund 1,5 statt 30 Bilder pro Sekunde). Das Wiedergabegerät muss im Vordergrund stehen, was dem vorgesehenen Einsatz entspricht.

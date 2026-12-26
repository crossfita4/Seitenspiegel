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

## Nachtrag aus der Umsetzung

- **Innerer Ring:** Im Beispielvideo ist der innere Kreis der Scheibe (Stahlkern, halber Radius, 5 Pixel neben der Mitte) kräftiger als der Rand. Seit auch kleinere Scheiben gesucht werden (ab 5 % der Bildhöhe), würde ohne Gegenmassnahme der innere Kreis gewählt und der Massstab wäre fast doppelt so gross. `fitCircleAt` sucht deshalb nach einem grösseren Kreis um dieselbe Mitte und nimmt ihn, wenn er mindestens 60 % der Stärke hat. Beispielvideo danach: Durchmesser 120 Pixel, Abstand zur grünen Bahn von WL Analysis im Mittel 0,8 Pixel, grösster 4,5.
- **Wiederfinden:** Nach fünf Bildern ohne Treffer sucht die Verfolgung in einem senkrechten Streifen (± 3,5 Radien) über die ganze Bildhöhe, mit strengerer Schwelle. Das fängt die fallen gelassene Hantel wieder ein, ohne auf andere runde Dinge im Raum zu springen. Dieselbe Suche findet die gemerkte Markierung beim nächsten Lift.
- **Zeitstempel:** Die Angaben von `requestVideoFrameCallback` gehören in rund 2 % der Fälle zum Bild davor, oder dasselbe Bild kommt zweimal. In der Testszene ergab das vereinzelt 8 % zu hohe Geschwindigkeit und bis 28 % zu hohe Leistung. Der Zeitstempel wird deshalb vom Bild selbst genommen (`new VideoFrame(video).timestamp`), doppelte Bilder werden ausgelassen. 36 Lifts danach: v max 1,94 bis 2,00 m/s (wahr 2,00), Kraft 891 bis 924 N (wahr 917), Leistung 1322 bis 1431 W (wahr 1390), Höhe 119,7 bis 122,2 cm (wahr 120).
- **Überbrückte Punkte** zählen in der Rechnung nicht als Messung; ihre gerade Verbindung ergab an den Enden einen Knick und bis 20 % zu hohe Kraft.
- **Massstab:** Der Radius ist der Median über alle Bilder mit Treffer. Bei tiefer Übertragungsauflösung (480 Zeilen) liegt die Kante der Scheibe rund einen halben Pixel weiter innen; das macht die Höhe bis 2 % zu gross.

## Nachtrag: ruckelige Bahn bei echten Lifts (26.12.2026)

Rückmeldung des Nutzers mit Bildschirmfoto: Die Bahn eines echten Lifts war gezackt. Nachgestellt mit dem Beispielvideo: enger Ausschnitt (Scheibe ein Fünftel der Bildhöhe), je vier Zeitlupenbilder gemittelt und jedes achte behalten (ergibt 30 Bilder pro Sekunde mit Bewegungsunschärfe), auf 360 × 480 verkleinert und mit VP8 bei 350 kbit/s gepackt. Vergleich mit der Bahn aus dem sauberen Zeitlupenvideo, Angaben in Pixeln bei 480 × 640.

- **Ursache 1, Zeichnung:** Gezeichnet wurden die rohen Messpunkte je Bild. In schnellen Phasen liegt der Treffer 3 bis 10 Pixel daneben (Stärke nur 30 bis 55 % des Ausgangswerts), von Bild zu Bild in wechselnder Richtung.
- **Ursache 2, Verfolgung:** In der schnellsten Phase ging die Scheibe ganz verloren (134 von 166 Bildern gefunden). Auslöser war ein einzelner ungenauer Treffer: Die erwartete Bewegung fiel auf null, das Suchfeld auf 10 Pixel, die Hantel lief davon.
- **Änderungen:** Erwartete Bewegung wird gemittelt und läuft ohne Sicht kurz weiter; das Suchfeld richtet sich nach dem jüngsten Tempo; ein schwächerer Treffer (ab 28 %) zählt, wenn die Hantel in Bewegung ist und er höchstens 0,3 Radien neben der erwarteten Lage liegt. Die Rechnung entfernt Ausreisser, gewichtet nach Trefferstärke und liefert eine geglättete Bahn (Ausgleichsparabel über je vier Nachbarn pro Seite); gezeichnet wird diese als Kurve.
- **Ergebnis:** gefunden 165 von 166 Bildern (weite Einstellung 188 von 190, stark verwischt 166 von 190 statt 131, 15 Bilder pro Sekunde 67 von 83 statt 54). Ruckeln quer zur Bahn 1,4 → 0,27 Pixel, mittlerer Fehler 1,7 → 1,5 Pixel. Verdeckte Scheibe: weiterhin kein geratener Punkt. Zeitlupenvideo unverändert (100 %, 0,8 Pixel neben der Bahn von WL Analysis).
- **Offen:** Das ist nachgestellt, nicht gemessen. Eine echte gespeicherte Aufnahme des Nutzers würde zeigen, wie stark seine Bilder wirklich verwischt sind.

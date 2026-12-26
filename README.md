# Seitenspiegel

Sieh dich beim Training von der Seite, während du nach vorne schaust. Ein Handy filmt dich von der Seite, ein zweites Gerät vor dir (iPad oder Laptop) zeigt das Bild wie ein Spiegel: live oder 1 bis 10 Sekunden verzögert. Gedacht für Golf (Backswing) und Weightlifting (Startposition).

- **Rückblick** auf dem Wiedergabegerät: die letzten rund 20 Sekunden als Standbild, in Zeitlupe (½×, ¼×) oder Bild für Bild.
- **Zeichnen**: Linien und Winkel mit Gradanzeige über dem Bild, live und im Rückblick.
- **Aufnahmen auf dem Handy**: «letzte Sekunden speichern» oder Start und Stopp, auch vom Wiedergabegerät aus ausgelöst.
- **Weightlifting-Analyse** (ein- und ausschaltbar): Hantelbahn mit Lotlinie, Höhe, Abweichung, Geschwindigkeit, Kraft und Leistung aus dem Rückblick.
- Kein Ton, keine Konten. Gespeichert wird nur, wenn du eine Aufnahme auslöst, und nur im Browser des Handys.
- Das Bild läuft direkt von Gerät zu Gerät (WebRTC).
- Reine Web-App ohne Installation und ohne Build-Schritt.

## So benutzt du es

1. Öffne die App auf dem Gerät vor dir und wähle **Wiedergabegerät**. Es erscheinen ein QR-Code und ein vierstelliger Kurzcode.
2. Scanne den QR-Code mit der Kamera deines Handys (oder öffne dort die App, wähle **Aufnahmegerät** und tippe den Code ein) und erlaube die Kamera.
3. Stelle das Handy seitlich auf. Auf dem Wiedergabegerät wählst du mit **Live**, **−** und **+** zwischen Live und 1 bis 10 Sekunden Verzögerung.
4. **Rückblick** hält das Bild an. Mit ▶, «◀ Bild», «Bild ▶», dem Tempo (1×, ½×, ¼×) und der Zeitleiste schaust du dir die letzten Sekunden an. Auf dem Laptop gehen auch Leertaste und Pfeiltasten.
5. **Zeichnen** öffnet die Werkzeuge: «Linie» (zwei Punkte tippen oder ziehen) und «Winkel» (drei Punkte: Schenkel, Scheitel, Schenkel). Die Zeichnungen bleiben über dem Live-Bild stehen, bis du sie löschst.
6. **Aufnahme** startet und stoppt eine Aufnahme auf dem Handy (höchstens 2 Minuten). **Letzte 15 s** speichert rückwirkend; die Länge (10 bis 30 s) wählst du mit ▾. Im Rückblick speichert «Auf Handy speichern» genau den Abschnitt, den du dir ansiehst.
7. Auf dem Handy findest du alles unter **Aufnahmen**: ansehen, sichern (iPhone: Teilen-Dialog mit «Video sichern»; sonst Download) oder löschen.
8. **Beenden** auf einem der beiden Geräte schaltet die Kamera aus und macht den Code ungültig.

Beide Geräte sollten im gleichen WLAN sein, oder das Wiedergabegerät hängt am Hotspot des Handys. Verschiedene Netze (zum Beispiel WLAN und Mobilnetz) funktionieren ohne Relay nicht überall.

## Weightlifting-Analyse

Die Analyse ist standardmässig aus. Eingeschaltet wird sie auf der Startseite (Schalter «Weightlifting-Analyse») oder in einer laufenden Sitzung über das Zahnrad oben links auf dem Wiedergabegerät. Die Einstellung bleibt auf dem Gerät gemerkt. Ausgeschaltet lädt die App keine Datei der Analyse und verhält sich wie zuvor.

**Aufnehmen:** Handy genau von der Seite, etwa auf halber Höhe der Bewegung, waagrecht und fest aufgestellt, rund 2,5 bis 3,5 Meter entfernt. Die Scheibe am Hantelende muss während des ganzen Lifts ganz im Bild und unverdeckt sein. Die Hinweise erscheinen beim ersten Einschalten und lassen sich in den Einstellungen wieder aufrufen.

**Auswerten:**

1. Lift ausführen, dann **Rückblick** und **Hantelbahn** antippen.
2. Die App schlägt die Scheibe mit einem gestrichelten Kreis vor. Kreis antippen, oder selbst auf die Mitte der Scheibe tippen. Der Kreis lässt sich an der Mitte verschieben und am Punkt rechts vergrössern. **Übernehmen**.
3. Die App verfolgt die Scheibe durch den ganzen Rückblick (rund 2 Sekunden für 20 Sekunden Bild) und wählt den letzten Lift: vom Beginn der Bewegung bis zum höchsten Punkt. «Beginn hier», «Ende hier» und «Automatisch» ändern den Abschnitt.
4. Über dem Bild liegen die Hantelbahn, die Lotlinie durch die Startposition und ein Punkt an der aktuellen Stelle. «Nach Tempo einfärben» zeigt langsam dunkel und schnell hell.
5. Rechts (im Hochformat unten) stehen die Werte: Höhe, Abweichung vom Lot nach links und rechts, Höchst- und Durchschnittsgeschwindigkeit; mit eingetragenem Hantelgewicht auch Kraft und Leistung. Ein Tipp auf einen Höchstwert springt an diesen Moment. Die Kurve zeigt einen Wert über die Zeit; ein Tipp in die Kurve springt ebenfalls.
6. **Bild speichern** legt das Standbild mit Bahn und Werten als PNG ab. Unter «Letzte Lifts» stehen die Auswertungen der Sitzung (höchstens 20); sie verschwinden mit dem Beenden.
7. Beim nächsten Lift genügt «Hantelbahn»: Die Markierung gilt weiter, solange die Hantel am selben Ort liegt. «Scheibe neu markieren» setzt sie neu.

**So wird gerechnet:** Der Massstab kommt vom Durchmesser der Scheibe (Standard 45 cm, in den Einstellungen 15 bis 60 cm). Geschwindigkeit und Beschleunigung stammen aus der Bahn der Scheibenmitte und den Zeitstempeln der Kamera. Die Messpunkte der einzelnen Bilder springen bei schneller Bewegung um einige Pixel, weil die Scheibe dann verwischt ist. Gezeichnet und gerechnet wird deshalb mit einer geglätteten Bahn: Ausreisser fallen weg, verwischte Bilder zählen weniger, und durch je rund neun Nachbarpunkte läuft eine Ausgleichskurve. Kraft = Masse × (9,81 m/s² + Beschleunigung), Leistung = Kraft × Geschwindigkeit, jeweils für die Hantel allein. Alle Werte sind Schätzungen aus einem Bild von der Seite: Ein falscher Scheibendurchmesser, eine schräg stehende Kamera oder eine Scheibe nahe am Bildrand verfälschen sie. Alles wird auf dem Wiedergabegerät gerechnet; es wird nichts hochgeladen.

**Meldungen:** «Scheibe zeitweise nicht gefunden» (die Bahn hat dort eine Lücke, es wird nichts geraten), «Scheibe nicht sicher gefunden» (mehr als die Hälfte des Lifts fehlt; neu markieren), «Kein Lift erkannt» (weniger als 20 cm Hub), «geringere Genauigkeit» (Browser ohne WebCodecs, weniger Bilder pro Sekunde).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html`, `css/app.css` | Seite und Gestaltung |
| `js/main.js`, `js/router.js` | Einstieg, Rollenwahl, Adressen (`#/w`, `#/a`, `#/a/4827`) |
| `js/session.js` | Kurzcode, Ablauf nach 10 Minuten, ein Aufnahmegerät pro Sitzung |
| `js/signal/` | Kopplung: `peerjs.js` (Betrieb, öffentlicher PeerJS-Dienst), `local.js` (Tests) |
| `js/rtc.js`, `js/ice.js`, `js/reconnect.js` | Bildverbindung und Wiederverbinden |
| `js/delay/` | Bildspeicher für Verzögerung und Rückblick: `capture.js`, `timeline.js`, `webcodecs.js` (Standard), `frames.js` (Ersatz), `index.js` (Live, Verzögerung, Rückblick) |
| `js/draw.js`, `js/geometry.js` | Linien und Winkel über dem Bild |
| `js/wl/` | Weightlifting-Analyse, nur bei eingeschalteter Funktion geladen: `circle.js` (Kreissuche), `tracker.js`, `analysis.js` (Verfolgen), `kinematics.js` (Rechnung), `mark.js`, `overlay.js`, `chart.js`, `snapshot.js`, `history.js`, `settings.js`, `frames.js`; `scene.js` ist die Testszene |
| `js/export.js` | Datei an das Gerät übergeben (Teilen-Dialog oder Download) |
| `js/rec/` | Aufnahmen auf dem Handy: `recorder.js` (H.264 im Arbeitsspeicher, letzte 30 s), `mp4.js`, `store.js` (IndexedDB) |
| `js/views/` | Ansichten für Wiedergabe- und Aufnahmegerät, Liste der Aufnahmen (`#/c`), Einstellungen (`settings.js`), Analysefeld (`wl-panel.js`) |
| `js/camera.js`, `js/wakelock.js`, `js/status.js`, `js/qr.js` | Kamera, Bildschirm wach halten, Zustandsanzeige, QR-Code |
| `vendor/` | PeerJS, qrcode-generator und mp4-muxer (MIT), siehe `vendor/LICENSES.md` |
| `spike/` | Testseite und Messwerte zur Verzögerung |
| `tests/` | Unit-Tests und Browser-Tests |

Der Kopplungsdienst lässt sich austauschen: Eine neue Datei in `js/signal/` mit denselben Funktionen wie in `js/signal/index.js` beschrieben genügt.

## Lokal starten

```
npm install
npm run serve          # http://127.0.0.1:8080
```

Die Kamera funktioniert im Browser nur über `https://` oder auf `localhost`. Ein Handy kann die lokale Adresse deshalb nicht verwenden; dafür braucht es die veröffentlichte Version.

## Tests

```
npm test                         # Unit-Tests und alle Browser-Tests
node tests/e2e/all.mjs --long    # zusätzlich die 2-Minuten-Läufe
```

Die Browser-Tests brauchen `ffmpeg` und `ffprobe` (Prüfung der gespeicherten Dateien). Sie starten Google Chrome ohne Fenster (`CHROME=/pfad/zu/chrome`, Standard `/usr/bin/google-chrome`) mit einer künstlichen Kamera. Zwei Fenster spielen Aufnahme- und Wiedergabegerät. Schalter in der Adresse, nur für Tests:

- `?signal=local` koppelt zwei Fenster desselben Browsers ohne Internet
- `?cam=synthetic` ersetzt die Kamera durch ein Testbild
- `?peer=host:port` verwendet einen eigenen PeerJS-Dienst
- `?ice=block` verhindert die Bildverbindung (Test der Hilfemeldung)
- `?scene=lift` (mit `?cam=synthetic`) zeigt eine gezeichnete Hantelscheibe, die eine bekannte Bahn fährt
- `?engine=frames` erzwingt den Ersatzweg ohne WebCodecs

Die Analyse lässt sich auch an einem eigenen Video prüfen, ohne Browser: `node tests/tools/track-video.mjs video.mov [--tap x,y] [--csv bahn.csv]` verfolgt die Scheibe mit demselben Code und gibt aus, in wie vielen Bildern sie gefunden wurde.

## Veröffentlichen auf GitHub Pages

1. Öffentliches Repository anlegen (GitHub Pages ist im Gratis-Plan nur für öffentliche Repositories verfügbar) und den Code nach `main` pushen.
2. Im Repository unter **Settings → Pages → Source** «GitHub Actions» wählen.
3. Der Ablauf `.github/workflows/pages.yml` veröffentlicht bei jedem Push `index.html`, `css/`, `js/` und `vendor/`.

## Gerätetest

Nach der Veröffentlichung mit echten Geräten prüfen und das Ergebnis je Gerät und Browser notieren:

- [ ] Laptop (Chrome) als Wiedergabegerät: QR-Code und Kurzcode erscheinen
- [ ] Handy scannt den QR-Code, Kamera erlauben, Bild erscheint innerhalb von etwa 5 Sekunden
- [ ] Live: Bewegung ist praktisch gleichzeitig zu sehen
- [ ] Verzögerung 5 s: Schwung machen, aufschauen, Schwung sehen
- [ ] Handy hoch und quer: Bild richtig herum und unverzerrt
- [ ] Kamera wechseln (Rück- und Frontkamera)
- [ ] Handy 10 Sekunden sperren oder WLAN aus und ein: Bild kommt ohne Scannen zurück
- [ ] 10 Minuten laufen lassen: Bildschirme bleiben an
- [ ] Beenden auf dem Laptop: Handy zeigt «Sitzung beendet», Kameraanzeige erlischt
- [ ] iPad (Safari) als Wiedergabegerät: Live und Verzögerung
- [ ] Rückblick: Standbild, Zeitlupe ¼×, Bild für Bild
- [ ] Linie und Winkel zeichnen, im Rückblick und live
- [ ] «Letzte 15 s» vom Wiedergabegerät: Handy meldet «Gespeichert»
- [ ] Aufnahme starten und stoppen, auf dem Handy ansehen und in die Fotos sichern
- [ ] Handy wird nach 10 Minuten nicht zu warm, Bild bleibt flüssig
- [ ] iPad am Hotspot des Handys
- [ ] Weightlifting-Analyse einschalten: Hinweise erscheinen einmal, «Hantelbahn» steht im Rückblick
- [ ] Echter Lift: Scheibe wird vorgeschlagen, Bahn liegt auf der Scheibenmitte, auch wenn die Hantel am Ende fallen gelassen wird
- [ ] Werte plausibel (Höhe mit dem Massband nachmessen), Bild speichern, nächster Lift ohne neues Markieren
- [ ] iPad (Safari): Verfolgung läuft, Zeit für 20 Sekunden Rückblick notieren

## Bekannte Grenzen

- Safari auf iPhone und iPad ist noch nicht mit echten Geräten geprüft.
- Der öffentliche PeerJS-Dienst ist kostenlos und ohne Garantie auf Verfügbarkeit.
- Ohne Relay (TURN) klappt die Verbindung zwischen verschiedenen Netzen nicht überall.
- Der vierstellige Kurzcode ist erratbar. Er nimmt nur ein Aufnahmegerät an und verfällt ohne Beitritt nach 10 Minuten.
- Das Wiedergabegerät muss im Vordergrund bleiben; im Hintergrund bremst der Browser die Seite.
- Aufnahmen liegen im Speicher des Browsers auf dem Handy. Der Browser kann länger ungenutzte Daten von sich aus löschen; wichtige Aufnahmen deshalb in die Fotos oder Dateien sichern.
- «Letzte Sekunden» braucht einen Browser mit H.264-Kodierung (WebCodecs). Fehlt sie, bleibt Start und Stopp.
- Handy und Wiedergabegerät kodieren das Bild jetzt ständig mit (für Rückblick und «letzte Sekunden»). Das kostet Akku und kann ältere Geräte warm machen.
- Weightlifting-Analyse: bisher an einer gezeichneten Testszene und an einem echten Video (Zeitlupe) geprüft, noch nicht mit echten Geräten in Echtzeit. Schnelle Bewegungen können bei wenig Licht unscharf sein; dann fehlen Bahnpunkte. Andere runde Dinge gleicher Grösse im Bild (zum Beispiel Scheiben am Ständer direkt über oder unter der Hantel) können die Verfolgung stören. Die Analyse läuft nur im Rückblick des Wiedergabegeräts, nicht live und nicht auf gespeicherten Aufnahmen.
- Zeichnungen lassen sich nicht verschieben, nur zurücknehmen und neu setzen. Sie werden nicht mit den Aufnahmen gespeichert.

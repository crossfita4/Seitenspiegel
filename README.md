# Seitenspiegel

Sieh dich beim Training von der Seite, während du nach vorne schaust. Ein Handy filmt dich von der Seite, ein zweites Gerät vor dir (iPad oder Laptop) zeigt das Bild wie ein Spiegel: live oder 1 bis 10 Sekunden verzögert. Gedacht für Golf (Backswing) und Weightlifting (Startposition).

- Kein Ton, nichts wird gespeichert, keine Konten.
- Das Bild läuft direkt von Gerät zu Gerät (WebRTC).
- Reine Web-App ohne Installation und ohne Build-Schritt.

## So benutzt du es

1. Öffne die App auf dem Gerät vor dir und wähle **Wiedergabegerät**. Es erscheinen ein QR-Code und ein vierstelliger Kurzcode.
2. Scanne den QR-Code mit der Kamera deines Handys (oder öffne dort die App, wähle **Aufnahmegerät** und tippe den Code ein) und erlaube die Kamera.
3. Stelle das Handy seitlich auf. Auf dem Wiedergabegerät wählst du mit **Live**, **−** und **+** zwischen Live und 1 bis 10 Sekunden Verzögerung.
4. **Beenden** auf einem der beiden Geräte schaltet die Kamera aus und macht den Code ungültig.

Beide Geräte sollten im gleichen WLAN sein, oder das Wiedergabegerät hängt am Hotspot des Handys. Verschiedene Netze (zum Beispiel WLAN und Mobilnetz) funktionieren ohne Relay nicht überall.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html`, `css/app.css` | Seite und Gestaltung |
| `js/main.js`, `js/router.js` | Einstieg, Rollenwahl, Adressen (`#/w`, `#/a`, `#/a/4827`) |
| `js/session.js` | Kurzcode, Ablauf nach 10 Minuten, ein Aufnahmegerät pro Sitzung |
| `js/signal/` | Kopplung: `peerjs.js` (Betrieb, öffentlicher PeerJS-Dienst), `local.js` (Tests) |
| `js/rtc.js`, `js/ice.js`, `js/reconnect.js` | Bildverbindung und Wiederverbinden |
| `js/delay/` | Verzögerung: `webcodecs.js` (Standard), `frames.js` (Ersatz), `queue.js` |
| `js/views/` | Ansichten für Wiedergabe- und Aufnahmegerät |
| `js/camera.js`, `js/wakelock.js`, `js/status.js`, `js/qr.js` | Kamera, Bildschirm wach halten, Zustandsanzeige, QR-Code |
| `vendor/` | PeerJS und qrcode-generator (MIT), siehe `vendor/LICENSES.md` |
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

Die Browser-Tests starten Google Chrome ohne Fenster (`CHROME=/pfad/zu/chrome`, Standard `/usr/bin/google-chrome`) mit einer künstlichen Kamera. Zwei Fenster spielen Aufnahme- und Wiedergabegerät. Schalter in der Adresse, nur für Tests:

- `?signal=local` koppelt zwei Fenster desselben Browsers ohne Internet
- `?cam=synthetic` ersetzt die Kamera durch ein Testbild
- `?peer=host:port` verwendet einen eigenen PeerJS-Dienst
- `?ice=block` verhindert die Bildverbindung (Test der Hilfemeldung)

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
- [ ] iPad am Hotspot des Handys

## Bekannte Grenzen

- Safari auf iPhone und iPad ist noch nicht mit echten Geräten geprüft.
- Der öffentliche PeerJS-Dienst ist kostenlos und ohne Garantie auf Verfügbarkeit.
- Ohne Relay (TURN) klappt die Verbindung zwischen verschiedenen Netzen nicht überall.
- Der vierstellige Kurzcode ist erratbar. Er nimmt nur ein Aufnahmegerät an und verfällt ohne Beitritt nach 10 Minuten.
- Das Wiedergabegerät muss im Vordergrund bleiben; im Hintergrund bremst der Browser die Seite.

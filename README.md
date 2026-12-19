# VokabelTrainer

Eine Web-App (PWA) für iPad und iPhone zum Üben von Englisch- und Französisch-Vokabeln.
Sie läuft in Safari, lässt sich auf den Home-Bildschirm legen und funktioniert danach auch offline.
Kein App Store, kein Build-Schritt, keine Abhängigkeiten.

## Funktionen

- **Fächer und Lektionen**: z. B. Englisch → Unit 1, Unit 2 …
- **Vokabeln eingeben**: tippen, einsprechen (🎤) oder als Liste einfügen. 🔎 sucht Übersetzungsvorschläge im Netz (MyMemory).
- **Foto einer Buchseite**: Texterkennung mit Tesseract.js (wird beim ersten Mal aus dem Netz geladen). Für Handschrift: im Textfeld die iPad-Funktion „Text scannen“ nutzen.
- **Export/Import**: pro Lektion als CSV (Excel, Numbers), dazu eine komplette Sicherung als JSON in den Einstellungen.
- **Üben**: Karteikarten (Lösung eintippen oder sagen, nur Richtiges zählt), Eintippen (mit Akzent-Tasten für Französisch), Auswahl aus 4, Aussprechen, Gemischt. Richtung wählbar.
- **Kluge Auswahl**: Welche Vokabeln drankommen, hängt ab von der Zeit seit der letzten Abfrage, den letzten 5 Ergebnissen und dem Anlagedatum. Die Gewichte stehen in `config.js`.
- **Sprachausgabe** über die Stimmen des iPads.
- **Aussprache-Test**: Die App nimmt auf und erkennt das Gesprochene mit Whisper (Transformers.js) direkt auf dem iPad. Das Modell (ca. 80 MB) wird einmalig geladen und funktioniert danach offline. Alternativen: Tastatur-Mikrofon, Aufnahme vergleichen, oder (experimentell) die Safari-Spracherkennung, die wegen eines iOS-Fehlers oft nur beim ersten Mal zuhört.
- **Vokabeln einsprechen** über das 🎤 der iPad-Tastatur.
- **Groß-/Kleinschreibung** wird beim Eintippen geprüft.
- **Motivation**: Sterne, Tagesserie 🔥, Tagesziel mit Fortschrittsbalken, Konfetti.

Alle Daten liegen lokal im Browser des Geräts (localStorage).

## Aufs iPad bringen

Die App braucht HTTPS (für Offline-Modus, Mikrofon und Spracherkennung). Am einfachsten über GitHub Pages:

1. Repository auf GitHub pushen.
2. Auf GitHub: Settings → Pages → „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
3. Auf dem iPad in Safari `https://<name>.github.io/VokabelTrainer/` öffnen.
4. Teilen-Symbol → „Zum Home-Bildschirm“.

Lokal testen auf dem Mac: `python3 -m http.server 8000` im Ordner, dann `http://localhost:8000` öffnen.

## Updates

Nach Änderungen in `sw.js` die Versionsnummer in `CACHE` erhöhen, damit das iPad die neue Version lädt.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `style.css` | Seite und Aussehen |
| `app.js` | Oberfläche und Ablauf |
| `config.js` | Einstellungen und Gewichte für die Abfrage-Priorität |
| `scheduler.js` | Auswahl der Vokabeln (Priorität, Karteikasten) |
| `speech.js` | Vorlesen, Safari-Spracherkennung, Aufnahme |
| `whisper.js`, `whisper-worker.js` | Aussprache-Erkennung mit Whisper auf dem Gerät |
| `translate.js` | Übersetzungsvorschläge |
| `ocr.js` | Texterkennung aus Fotos |
| `storage.js` | Speichern, Sicherung |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline-Modus und Home-Bildschirm |

## Lizenz

GPL-2.0, siehe `LICENSE`.

# Gitarren-App – Noten scannen & Tab/Noten anzeigen

Reine Browser-App (kein Server nötig): `index.html` lokal öffnen (Doppelklick oder `localhost`).

## Funktionen
- 📷 Foto aufnehmen oder Bild per Datei-Auswahl / Drag & Drop laden
- Erkennung des Notensystems und der Notenköpfe direkt im Bild (Canvas/Bildverarbeitung, `omr.js`)
- Anzeige wahlweise als **Tabulatur** (6 Saiten, Bundnummern) oder **Noten** (Notensystem mit Hilfslinien)
- Wahl von Schlüssel (Violin/Bass) und Tonart (Versetzungszeichen)
- „✨ Beispiel laden“ erzeugt ein synthetisches Notenbild zum Testen
- erkannte Noten zusätzlich als Liste (Tonname + Saite/Bund)

## Dateien
- `index.html`, `style.css`, `app.js` – UI und Zeichnung
- `omr.js` – Bilderkennung (Notenlinien finden/entfernen, Notenköpfe per Komponentenanalyse)
- `music.js` – Schritt im Notensystem → Tonhöhe (MIDI) → Tabulatur
- `test-music.js`, `test-omr.js` – Tests: `node test-music.js && node test-omr.js`

## Hinweis
Die Erkennung ist bewusst einfach gehalten (ein Notensystem, Notenköpfe ohne exakte Vorzeichen/Takt analysis). Für beste Ergebnisse: kontrastreiches Foto, Noten parallel zur Bildkante, nicht zu schräg.

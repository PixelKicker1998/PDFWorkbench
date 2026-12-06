# PDF Workbench

Eine lokale PDF-Werkstatt als installierbare PWA. Diese erste Version implementiert die Anwendungsgrundlage und ausgewählte grundlegende PDF-Werkzeuge. Das vollständige sechsphasige Produktbriefing ist der Ausbauplan, kein Versprechen bereits vorhandener Funktionen.

## Starten

Voraussetzungen: Node.js 22.12+ oder 24 und pnpm 11.

```sh
pnpm install
pnpm dev
```

Produktionsversion mit Offline-Unterstützung:

```sh
pnpm build
pnpm preview
```

Die ausgegebene lokale Adresse öffnen. Zur Bereitstellung den gesamten Ordner `dist` über HTTPS ausliefern; localhost ist zum Entwickeln erlaubt. Keine Dokumentverarbeitung auf dem Server. Standardmäßig wird die App im Domainwurzelverzeichnis bereitgestellt. Mit `APP_BASE_PATH=/PDFWorkbench/ pnpm build` wird sie für einen Unterordner gebaut; der GitHub-Pages-Workflow setzt diesen Pfad automatisch.

Nach vollständiger Service-Worker-Installation sind App, PDF-Worker, Zeichentabellen, Standardschriften und WASM-Ressourcen offline verfügbar. Das erste Caching kann je nach Verbindung dauern; unter Einstellungen → Darstellung und lokale Daten wird die Offline-Bereitschaft angezeigt. Dokumentdateien werden nicht im Cache gespeichert. Chrome/Edge: über das Browsermenü installieren. iOS/iPadOS: Safari → Teilen → Zum Home-Bildschirm. PNG-Installationsicons (192/512 Pixel), ein Maskable-Icon und ein Apple-Touch-Icon sind vorhanden.

Updates werden beim Öffnen der App und manuell über „Jetzt nach Updates suchen“ geprüft. Es gibt keine zeitgesteuerte Prüfung und keine zusätzliche Prüfung bei Fokuswechsel oder Wiederverbindung. Neue Versionen werden vollständig zwischengespeichert und automatisch installiert. Solange Dokumente oder Dialoge geöffnet sind, wird das Neuladen zurückgestellt; anschließend erscheint ein kurzer Installationshinweis. Ein fehlgeschlagenes Update lässt die bisherige Offline-Version bestehen. Offene Dokumente bleiben im Arbeitsspeicher und werden durch das automatische Update nicht verworfen.

## GitHub Pages

Für `https://pixelkicker1998.github.io/PDFWorkbench/`:

1. Den Quellcode einschließlich `.github/workflows/deploy.yml` und aller aktualisierten Dateien ins Repository laden. Die ursprüngliche `index.html` wird nicht direkt veröffentlicht.
2. Unter **Settings → Pages → Build and deployment → Source** die Option **GitHub Actions** wählen.
3. Unter **Actions → Publish PDF Workbench → Run workflow** den Workflow für `main` starten. Künftige Uploads auf `main` starten ihn automatisch.
4. Nach erfolgreichem Deployment `https://pixelkicker1998.github.io/PDFWorkbench/` öffnen.

Der Workflow installiert die Abhängigkeiten, prüft die Tests, erstellt den Produktionsbuild und veröffentlicht ausschließlich `dist/`. PDF.js-Ressourcen, Manifest, Installationsicons und Service Worker verwenden denselben Unterordner. Die Offline-Caches sind je Installationspfad getrennt. Bei einer eigenen Domain wird der Basispfad automatisch aus den Pages-Einstellungen übernommen.

## Implementiert

- Kompakte Desktop-Anwendung mit Dokumententabs, Menü, Werkzeugleiste, Miniaturen, Eigenschaften und Statuszeile.
- Mobile Werkzeugleiste, einklappbare Panels, Safe Areas; Hell-, Dunkel- und Systemmodus.
- Mehrere PDF-Dateien oder PNG/JPEG/WebP öffnen, auch per Drag-and-drop. Ist bereits ein Dokument aktiv, fragt der PDF- und Bildimport nach Anhängen am Dokumentende oder Öffnen in neuen Tabs. Anhängen ist mit Undo/Redo rückgängig machbar. Bilder werden zu PDF konvertiert.
- Menüs der oberen Leiste öffnen per Klick und schließen beim Verlassen von Menüknopf und Dropdown, bei Klick außerhalb oder mit Escape.
- Viewer und PDF.js-Worker verwenden denselben Legacy-Build mit Kompatibilitätserweiterungen für Safari/iOS und andere Browser ohne die neuesten JavaScript-Funktionen.
- Neue leere A4-PDFs, Umbenennen, Schließen mit Warnung bei ungespeicherten Änderungen.
- PDF.js-Canvas-Viewer mit auswählbarer Textebene, bedarfsgerechtem Rendering, kontinuierlicher Ansicht, Zoom, Breitenanpassung, Handwerkzeug, Seitennavigation und Übersicht.
- Automatische Textsuche mit exakten Trefferbereichen, Markierungen, Trefferzähler und Vor-/Zurück-Navigation. Unterstützt über Textobjekte geteilte Wörter, Zeilenumbrüche, Silbentrennung und Unicode-Ligaturen. Enter wechselt vorwärts, Shift+Enter rückwärts.
- Seiten auswählen, Mehrfachauswahl mit Ctrl/Cmd/Shift, Bereiche wie `1–3, 5`, gerade/ungerade Seiten und invertierte Auswahl.
- Seiten in der Miniaturleiste per Drag-and-drop mit sichtbarer Einfügelinie und Mehrfachauswahl verschieben; duplizieren, löschen, 90° in beide Richtungen drehen, Reihenfolge umkehren, A4-Leerseiten einfügen.
- Gleichmäßiger visueller Zuschnitt in Millimetern für ausgewählte Seiten. CropBox wird verändert; zugrunde liegende Inhalte bleiben erhalten. Dies ist keine Schwärzung.
- Alle geöffneten PDFs in Tab-Reihenfolge in das aktive Dokument zusammenführen.
- Gesamtes Dokument oder Seitenauswahl als echte PDF exportieren, ohne pauschale Rasterung; vor dem Speichern erneut mit pdf-lib einlesen.
- PNG-Export über die sichtbare PNG-Schaltfläche: aktuelle Seite, Auswahl oder alle Seiten; 72, 144 oder 300 DPI. Eine Seite wird als direkte PNG-Datei ausgegeben, mehrere als ZIP. Abbruch während der Renderingphase möglich. Rotation und Zuschnitt werden berücksichtigt.
- Bis zu 30 Undo-/Redo-Schritte, Verlauf, Tastaturkürzel für Öffnen, Export, Suche und Undo/Redo.
- Separater Worker für PDF-Erzeugung, abbrechbarer PDF-Export, eigenständiger PDF.js-Renderworker.
- Bildgalerie über „Bilder“ oder Werkzeuge → Eingebettete Bilder, auf Wunsch in einem eigenen Browserfenster. Rasterbilder werden aus allen Dokumentseiten extrahiert; wiederverwendete Bildobjekte werden zusammengefasst und mit ihren Verwendungsseiten angezeigt.
- Einzelbild als PNG, alle Bilder als ZIP und direkte Original-JPEG-Ausgabe bei einfachen DCT-Bildstreams. Anzeige von Pixelmaßen, Farbraum, Transparenz, PNG-Größe und Verwendungsanzahl.
- Tatsächliche Ersetzung indirekter PDF-Bildobjekte mit PNG/JPEG/WebP, einschließlich aller Verwendungen in derselben PDF-Quelle. Position und Transformationen bleiben bestehen. Modi: Einpassen, Ausfüllen oder Strecken. Mit Undo/Redo rückgängig machbar.
- Lokales Beispieldokument mit vier Seiten und einem vierfach verwendeten Rasterbild zum Testen.

## Architektur

| Datei | Aufgabe |
| --- | --- |
| `src/main.tsx` | Anwendung, Tabs, Auswahl, Werkzeuge und UI-Zustände |
| `src/model.ts` | Seitenreferenzen, Dokumente, Bereichsparser und Historie |
| `src/pdf.ts` | PDF-Manipulation mit pdf-lib, Demo-Erzeugung |
| `src/pdf.worker.ts` | PDF-Erzeugung außerhalb des UI-Threads |
| `src/engine.ts` | Worker-Lebenszyklus, PDF.js-Konfiguration, Speichern |
| `src/Page.tsx` | Sichtbarkeitsabhängiges Canvas- und Text-Rendering mit atomarem Austausch fertiger Darstellungen |
| `src/viewer.ts` | Stabile PDF.js-Quelldokumente, Vorschau-Koordinaten und PNG-Rendering |
| `src/search.ts` | Textindex, Zeichenbereiche und Suchmarkierungen |
| `src/ImageGallery.tsx`, `src/images.ts` | Separate Bildgalerie und lokale Rasterbildextraktion |
| `src/image-pdf.ts` | Bildobjekt-Metadaten und echte Ersetzung indirekter Bildobjekte |
| `src/PageExportDialog.tsx` | PNG-Seitenwahl und DPI-Einstellung |
| `src/style.css` | Semantische Farbwerte und responsive App-Oberfläche |
| `vite.config.ts` | Lokale PDF.js-Ressourcen und versionierter Offline-Cache |

Die Originalbytes bleiben unverändert im Arbeitsspeicher. Bearbeitungsschritte speichern Seitenreferenzen statt vollständiger PDF-Kopien. Die Vorschau lädt jede PDF-Quelle einmal und verwendet ihre bestehenden Seiteninstanzen weiter. Verschieben ordnet die vorhandenen Viewer-Komponenten um; Rotation und Zuschnitt ersetzen ausschließlich fertige Seitenbilder und Textebenen. Erst der PDF-Export kopiert die referenzierten Seiten und wendet Rotation/Zuschnitt an; gemeinsam verwendete Bildressourcen werden beim Kopieren einer Quelle erhalten. Bildersetzungen erzeugen eine neue lokale Quellversion, während die vorherige Version für Undo erhalten bleibt. Geschlossene Dokumente werden aus dem Zustand entfernt, PDF.js-Instanzen und Worker beendet, Download-URLs nach Verwendung freigegeben. Dokumente und Sitzungen werden noch nicht in IndexedDB persistiert; nur die Theme-Einstellung liegt in localStorage. Browser oder PWA zu schließen beendet die Sitzung.

Bibliotheken: React und pdf-lib (MIT), PDF.js (Apache-2.0), Lucide (ISC), fflate (MIT). Versionen in `pnpm-lock.yaml`. Alle Laufzeitressourcen werden mit der App ausgeliefert; keine CDN-Abhängigkeit, Telemetrie oder externen Verarbeitungs-APIs.

## Prüfungen

```sh
pnpm build
pnpm test
# Bei laufendem Produktions-Preview auf Port 4173:
node tests/browser.mjs
```

Der Browser-Test verwendet den lokalen Chrome-Pfad auf macOS. Für andere Umgebungen den `executablePath` in `tests/browser.mjs` anpassen oder einen von Playwright installierten Chromium verwenden. Testartefakte liegen in `test-results`.

Automatisierte PDF-Tests öffnen erzeugte Bytes erneut und prüfen Seitenreihenfolge, gemischte Formate, bestehende plus zusätzliche Rotation, CropBox, Leerseiten, Duplikate und mehrere Quelldokumente. Zusätzlich werden Seitenauswahl, Undo/Redo und Demo-Erzeugung geprüft. Ergänzende Tests prüfen Einzel-Treffer, Textfragmentierung, Mehrfachverschiebung und echte Bildersetzung an gemeinsam verwendeten Bildobjekten. Das separate Browser-Skript prüft Viewer/Canvas/Textebene, Suchmarkierungen, unveränderte Nachbarseiten, Bildgalerie, Bildersetzung mit Undo, PNG-Exportoptionen und mobile Darstellung; es lädt keine Dateien herunter.

Echte Windows-, iOS- und iPadOS-Gerätetests einschließlich Installation und Dateien-App stehen noch aus. Ein mobiler Chrome-Viewport ersetzt keinen Safari-Gerätetest. Die vollständige Abnahme mit wissenschaftlichen PDFs, Scans, transparenten/wiederverwendeten Bildobjekten, komplexen Schriften und mehreren hundert Seiten steht ebenfalls noch aus.

## Technische Grenzen und weitere Phasen

Diese Version rekonstruiert ein Dokument aus kopierten Seiten. Kataloginformationen wie Lesezeichen, vorhandene Signaturen, Dateianhänge, Formulare und dokumentweite Metadaten werden dabei nicht zuverlässig erhalten. Digital signierte PDFs sollen vorerst nicht bearbeitet werden; ein Export erhält keine kryptografische Signatur. Originaldateien bleiben erhalten. Passwortgeschützte PDFs werden mit einer verständlichen Fehlermeldung abgewiesen.

Noch nicht implementiert: Lesezeichen-/Link- und Formularbedienung, Einzelseiten-/Doppelseiten- und Präsentationsmodus, persistente Sitzungen, individuell konfigurierbare Shortcuts, englische Oberfläche, native iOS-Teilen-Funktion, Multi-Touch-Pinch, touchbasierte Seitenumsortierung, frei konfigurierbare Formate, visueller Crop-Editor, Sammelaufteilung, Druckwerkstatt, allgemeine Inhaltsbearbeitung, OCR, Komprimierung, Vergleich, Messwerkzeuge und Scanoptimierung.

Sichere Schwärzung, Verschlüsselung, Bearbeitung vorhandener PDF-Texte und PDF/A mit Konformitätsprüfung benötigen eine zusätzliche geeignete Engine mit expliziter Lizenz- und Fähigkeitsevaluierung. Dafür enthält die Oberfläche keine Scheinwerkzeuge.

Große Dateien: Seiten werden nur in Sichtnähe gerendert, aber Quelle und Exportbytes liegen im RAM. Seitenverschiebungen erzeugen keine neue Vorschau-PDF. Seiten werden beim Rotieren einzeln im Hintergrund neu gerendert. PNG-Export erfolgt sequenziell im UI-Prozess und kann während des Renderns abgebrochen werden; ZIP-Erzeugung und ZIP-Datei liegen noch im RAM. Bildgalerie und Bildersetzung halten dekodierte PNGs bzw. mehrere Quellversionen im RAM. Beschädigte PDFs werden abgefangen, eine Reparaturfunktion ist nicht enthalten.

PDF-JavaScript wird nicht ausgeführt. Es gibt keine automatische externe Ressourcen- oder Linkdarstellung. Bei Infrastrukturänderungen sollten Netzwerksperren und Content Security Policy zusätzlich am Hosting gesetzt werden.

### Verifizierter Stand dieser Umgebung

- TypeScript-Prüfung und Produktionsbuild erfolgreich.
- 23 automatisierte Tests erfolgreich (einschließlich PDF-Anhängen, erneutem Öffnen exportierter Seiten und Undo/Redo): PDF-/Dokumentzustand, Textsuche, Einfügegrenzen, echte Bildersetzung, erhaltene Bildressourcen, physische Crop-Abmessungen und Service-Worker-Routing.
- Integrierter Browser: Demo-PDF, auswählbare Textebene, Rotation, Duplizieren sowie Desktop- und 390-px-Ansicht geprüft. Dabei Dunkelmodus-Kontrast und mobile Werkzeugleiste korrigiert; Textsuche findet zwölf einzelne Vorkommen von „Dokument“ und navigiert in Einzelschritten. Bildgalerie findet das gemeinsame Bild auf vier Seiten; Austausch durch ein anderes PNG wurde im Browser mit aktualisierten Pixelmaßen und neuer Vorschau geprüft. Seitenverschiebung wurde mit echter Drag-and-drop-Interaktion geprüft.
- Der automatische Chrome-Browsertest konnte wegen eines Absturzes des lokalen Chrome-Prozesses beim Start nicht laufen. Er ist als ausführbares Prüfskript enthalten, hat hier aber keinen erfolgreichen Gesamtlauf.
- Offline-Betrieb ist implementiert, in dieser Umgebung jedoch nicht abgenommen: Der integrierte Browser zeigte nach Abschalten des Servers eine leere Ansicht. Service-Worker-Installation, Cache und erneutes Offline-Öffnen müssen in Chrome/Edge und Safari geprüft werden, bevor die PWA als vollständig offline freigegeben wird.

Die Service-Worker-Routingtests prüfen zusätzlich den Offline-Fallback bei Navigation mit URL-Parametern, lokale Worker und das gezielte Löschen ausschließlich alter Workbench-Caches. Das Cache-Routing wurde nach der Browserprüfung verbessert; die erneute echte Offline-Abnahme steht aus.


### Grenzen der Bildverwaltung

Die Galerie liest dekodierbare Rasterbilder aus den PDF.js-Bildoperationen, einschließlich indirekter Bildobjekte in Form-XObjects und einfacher Inline-Bilder. Nicht dekodierbare Bilder werden als Fehleranzahl angezeigt. Separate Schablonenmasken, gruppierte Inline-Bildatlanten und Sonderfälle wie Type-3-Glyphen sind noch nicht vollständig abgedeckt. Bei großen Bildern kann PDF.js seine dekodierte Darstellung reduzieren; ein PNG ist daher eine dekodierte Ausgabe, keine Zusicherung identischer Original-Bilddaten. Originaldateien gibt es derzeit nur für einfache JPEG-Bildstreams.

Die Ersetzung gilt für alle Verwendungen des ausgewählten indirekten Bildobjekts innerhalb einer PDF-Quelle. Inline-Bilder können nicht ersetzt werden; der Button ist dafür deaktiviert. Die Einzelverwendung eines gemeinsam referenzierten Bildes separat zu ersetzen, ist noch nicht implementiert. „Einpassen“ fügt bei Bedarf transparente Ränder hinzu, „Ausfüllen“ beschneidet das Ersatzbild, „Strecken“ kann das Seitenverhältnis verändern. Das separate Galerie-Fenster benötigt die Pop-up-Freigabe des Browsers.

Der PNG-Seitenexport wurde im integrierten Browser bis zur Download-Übergabe ausgeführt. Die Freigabe für den tatsächlichen Browser-Testdownload wurde abgelehnt; der Dateidownload wurde daher nicht erneut getestet. Windows-/iOS-/iPadOS-Geräteabnahme und erneute echte Offline-Abnahme bleiben offen.

### Nachprüfung: Vorschau, Menüs und PDF-Import

- TypeScript, Produktionsbuild und alle 23 automatisierten Tests erfolgreich.
- Integrierter Browser: PDF-Inhalt und Miniaturen sichtbar; Menü bleibt innerhalb der Dropdown-Fläche offen und schließt beim Verlassen.
- Produktionsvorschau auf Port 4173: Canvas und Miniaturen sichtbar, keine Renderfehler. Importdialog bei 390 px geprüft; Dialogbreite 350 px, initialer Fokus auf Anhängen, Escape schließt ohne Import.
- Zweiter Import: Auswahl zwischen Anhängen und neuem Tab geprüft. Anhängen erhöht die Seitenzahl im vorhandenen Tab; Undo/Redo stellt die Seitenzahl wieder her. Öffnen als neues Dokument erzeugt einen eigenen Tab. Abbrechen verändert weder Seiten noch Tabs.
- Der separate Chrome-Prozess stürzt weiterhin beim Start ab. Die Prüfung erfolgte deshalb im integrierten Browser. Physische Windows-/iOS-/iPadOS-Geräte bleiben ungeprüft.

### Safari-Korrektur für die Hauptvorschau

Der Legacy-Build allein behebt den Fehler „undefined is not a function (near …i of e…)“ nicht. PDF.js 5.7 liest die Textebene intern mit `for await` über einen `ReadableStream`; einigen Safari-Versionen fehlt dessen Async-Iterator. Die Anwendung liest PDF-Text daher über `getReader()` aus (`src/pdf-text.ts`), sowohl für die Textebene als auch für die Suche. XFA-Dokumente behalten den gesonderten PDF.js-Pfad.

Die flackerarme Darstellung bleibt erhalten: Das vorherige Bild bleibt bis zum fertigen Ersatz sichtbar. Scheitert nur die Textebene, wird trotzdem das fertige Seitenbild angezeigt und auf die fehlende Textauswahl hingewiesen.

- Alle 27 automatisierten Tests und der Produktionsbuild erfolgreich. Ein Regressionstest entfernt den Async-Iterator einer echten PDF.js-Textquelle, bestätigt den ursprünglichen TypeError und prüft anschließend erfolgreiche Textauslesung und Suche.
- Browserprüfung über `http://127.0.0.1:5173/tests/safari-preview.html`: Die echte App läuft mit abgeschaltetem Stream-Async-Iterator. Hauptvorschau, Textebene, zwölf Suchtreffer und Rotation geprüft, ohne Renderfehler.
- `?text-error` an dieser Testadresse erzwingt zusätzlich eine defekte Textebene; das Seitenbild bleibt sichtbar. Diese Testseiten werden nicht in den Produktionsbuild aufgenommen.
- Direkte Prüfung im Safari-Fenster war wegen einer Zeitüberschreitung der UI-Verbindung nicht möglich. Die Browserprüfung bildet die konkret fehlende Safari-API nach.

Bekannter Bibliotheksfehler: https://github.com/mozilla/pdf.js/issues/21924


### Edit-Suite und Layouttransformation

- Ein einzelner Schalter in der Dokumentleiste steuert die rechte Werkzeugansicht. Die Auswahl erfolgt oben über Werkzeuge, Dokument, Ansicht oder Export. Rechts erscheint nur das aktive Werkzeug.
- Werkzeuge → Textfeld / Wasserzeichen / Stempel / Zeichnen und Formen / Bild einfügen. Unterstützt Schriftfamilie, Schriftgröße, Fett, Farbe, Deckkraft, Drehung und Linienstärke. Eigene Objekte lassen sich auswählen, verschieben, am Griff skalieren, duplizieren, löschen und nach vorne oder hinten anordnen. Rückgängig/Wiederholen unterstützt alle eigenen Objekte; auch beim Drehen und Zuschneiden bleiben deren Positionen am Seiteninhalt ausgerichtet.
- Eigene Elemente werden in PDF und PNG mit exportiert. Lateinische Texte werden als PDF-Text eingebettet; für Zeichen außerhalb der Standardschrift wird eine lokale hochauflösende Textgrafik verwendet. Zu kleine Textfelder werden beim Export gemeldet. Im geöffneten Tab bleiben Elemente bearbeitbar; der PDF-Export bettet sie fest in die Seiten ein. Bereits vorhandener PDF-Fließtext wird durch die Edit-Suite nicht umgeschrieben.
- Dokument → Layout transformieren → Broschürendruck: A4/A3, Rand, Abstand, linke/rechte Bindung, gesamtes Dokument oder Lagen mit 4/8/16/32 Seiten, Vorder-/Rückseitenfilter, Rückseitendrehung und Falzmarkierung. Fehlende Seiten werden als Leerseiten ergänzt; die Druckreihenfolge wird vorher gezeigt. Ergebnis in einem neuen Tab.
- Dokument → Layout transformieren → Folien mit Notizen: 1–3 Folien links pro Seite, einstellbare Breite, A4/A3, Rand/Abstand und optionale Notizlinien. Rechts stehen direkt beschreibbare Notizfelder; der Text wird beim Verlassen übernommen und beim Export eingebettet. Das ursprüngliche Dokument bleibt in seinem Tab.
- Der Anhängen-/Neuer-Tab-Dialog gilt jetzt auch für Bilder, einschließlich gemischter Dateiauswahl. Dunkle Dialoge und Kontextmenüs heben sich mit eigener Flächenfarbe, Kontur und Hintergrundschleier vom Editor ab.

Prüfstand: TypeScript, Produktionsbuild und 36 automatisierte Tests erfolgreich. Neue Tests prüfen Objekt-Export, Text in gedrehten und zugeschnittenen Seiten, Objekt-Undo/Redo, Positionsgeometrie, Broschürenreihenfolge einschließlich Leerseiten/Lagen, Ausgabeseiten und Notizflächen. Die Browserprüfung im integrierten Browser hat Textplatzierung, Verschieben, Formen und Undo, Notizlayout mit direkter Eingabe und eingebettetem Notiztext, Wasserzeichen im transformierten PDF, Bildimport mit Auswahl, dunkle Dialoge und das mobile Werkzeugmenü geprüft. Die eigenständige Chrome-Prüfung bleibt von dem zuvor beschriebenen lokalen Chrome-Startproblem abhängig.

Zusätzlicher ausführbarer Browsertest (bei laufender Produktionsvorschau): `node tests/edit-suite-browser.mjs`. Er verwendet keine Downloads und prüft die Edit-Suite einschließlich überlappender Elemente sowie die Layout- und Notizexportabläufe.

Abschließende Produktionsprüfung: Ein Bild und ein Stempel wurden über einem bereits vorhandenen Wasserzeichen eingefügt. Auf 390 px lässt sich die Werkzeugansicht über den einen, weiterhin erreichbaren Schalter wieder schließen; kein horizontaler Überlauf. Keine Browserfehler in der Prüfung.

### Live-Vorschau, sortierter Stapelimport und Folienkommentare

- Dokument → Layout transformieren öffnet direkt ein Kontextfenster mit gerenderter, separat scrollbarer Vorschau aller Ausgabeseiten. Die Vorschaugröße ist wählbar. Parameteränderungen werden verzögert zusammengefasst und vorherige Berechnungen abgebrochen; währenddessen bleibt die letzte fertige Vorschau mit ihren zugehörigen Parametern sichtbar.
- Im Notizmodus kann Hochformat oder Querformat gewählt werden. Für jede Eingabefolie gibt es bereits im Layoutfenster ein eigenes Kommentarfeld. Die Inhalte erscheinen direkt auf der Vorschau und werden in die passenden bearbeitbaren Felder des neuen Dokuments übernommen. Zu lange Kommentare werden vor dem Erstellen gemeldet.
- Mehrere gleichzeitig ausgewählte PDFs und Bilder werden zu genau einem Dokument verbunden. Vorher öffnet sich eine sortierbare Vorschau mit Dateiminiaturen, Seitenzahlen und Bereichen. Ganze Dateien lassen sich ziehen oder mit Pfeilen verschieben; sämtliche Seiten einer PDF bleiben zusammen. Fehlerhafte Dateien können aus der Auswahl entfernt werden. Bei einem vorhandenen Dokument kann der gesamte Stapel gemeinsam angehängt oder in einem neuen gemeinsamen Tab geöffnet werden.
- Ein angehängter Stapel ist ein gemeinsamer Undo-Schritt. Neu zusammengestellte Dokumente und neue Layouts sind als ungespeichert markiert.

39 automatisierte Tests einschließlich gemischtem Bild/PDF-Import, Dateireihenfolge, gemeinsamem Anhängen/Undo sowie Hoch-/Querformat mit separaten Kommentaren und erneut ausgelesenem Kommentartext im PDF erfolgreich. Im integrierten Browser wurden die tatsächlichen Importminiaturen, das Umordnen einer Bild- und PDF-Datei, ein gemeinsamer Tab, die scrollbare Layoutvorschau und zwei verschiedene Kommentare im Querformat geprüft.

Die abschließende Produktionsprüfung bestätigt auch den mobilen Layoutdialog (390 px, kein horizontaler Überlauf), zwei Querformat-Ausgabeseiten und die Markierung des neuen Layoutdokuments als ungespeichert. Keine Browserfehler in dieser Prüfung.


### Randloser Bildimport und Mausrad-Zoom

Bilder werden ohne A4-Anpassung oder zusätzlichen Innenrand importiert. Die PDF-Seite erhält die native Breite und Höhe des eingebetteten Bildes (ein Bildpixel entspricht standardmäßig einem PDF-Punkt); das Bild liegt bei x/y = 0 und füllt die Seite. PNG/JPEG werden dabei nicht neu skaliert, WebP wird bei unveränderten Pixelabmessungen nach PNG konvertiert. Diese Regel gilt für Einzelimport, Sammelimport und Anhängen. Bereits früher importierte A4-Bildseiten werden dadurch nicht rückwirkend geändert.

Strg + Mausrad sowie auf dem Mac ⌘ + Mausrad zoomen lokal im Hauptfenster und in der Layoutvorschau. Ohne Modifikatortaste scrollt die Ansicht normal. Der Browserzoom wird nur über dem jeweiligen Vorschaubereich abgefangen, und der Seitenpunkt unter dem Mauszeiger wird beim Zoomen nach Möglichkeit gehalten. Die Hauptansicht verwendet die tatsächlichen Seitenabmessungen bei einem gemeinsamen Zoomfaktor; neue große Dokumente werden zunächst auf die verfügbare Breite eingepasst. Große Canvas-Bitmaps sind begrenzt, damit das Zoomen großer Bildseiten nicht unbeschränkt Speicher belegt.

TypeScript und 43 Tests erfolgreich. Der neue Bildtest prüft Seitengröße und CropBox vor und nach PDF-Export. Zoomtests prüfen Strg/Cmd, Vergrößern/Verkleinern, Grenzen sowie die unveränderte Behandlung normalen Scrollens. Im integrierten Browser wurden die echten Ereignislistener über synthetische Wheel-Events im Entwicklungs-Testfenster `tests/wheel-preview.html` geprüft: sichtbare Vergrößerung und Verkleinerung in beiden Ansichten, Abfangen der modifizierten Events und kein Abfangen normaler Events. Eine zusätzliche normale Scrollgeste im Browser bewegte das Dokument ohne Zoomänderung. Der randlose Import wurde mit einer echten Bilddatei auch visuell geprüft. Physische Strg-/Cmd-Mausradgesten in Safari sind noch nicht separat abgenommen.

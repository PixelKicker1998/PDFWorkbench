# PDF Workbench – Gestaltung
Bedienmodus: Operate. Kompakte native Werkzeugoberfläche für konzentrierte Dokumentarbeit bei wechselndem Umgebungslicht. Systemschrift, 13 px Basis, kleine eindeutige Lucide-Symbole, 5–8 px Kontrollradien. Weißer Werkzeugbereich, graugrüne Arbeitsfläche, dunkles Grün als aktive Farbe. Dunkelmodus und Systemmodus über semantische CSS-Variablen.

Desktop: Menü, Dokumententabs, Werkzeugleiste, schmale Bereichsleiste, Miniaturen links, Arbeitsfläche, kontextuelle Werkzeuge rechts, Statuszeile. Mobil: geschlossene Seitenleisten, Werkzeugleiste unten, überlagerte Panels; iOS Safe Areas. Textauswahl und Dokumentdarstellung stehen im Vordergrund. Keine Marketing-Navigation. Der Einstieg zeigt eine abstrakte Papierdarstellung und einen tatsächlichen lokalen Demo-Import.

Zustände: deaktivierte Werkzeuge ohne Dokument; Ladeanzeige bei PDF-Arbeit; erklärende Fehler; Hinweise auf visuellen Zuschnitt und lokale Verarbeitung; klar markierte aktive Auswahl. Reduzierte Animationen respektieren das Betriebssystem.


Werkzeugansicht: Ein einzelner Schalter in der Dokumentleiste blendet die rechte Leiste ein oder aus. Das obere Menü wählt das aktive Werkzeug; rechts erscheinen ausschließlich dessen Einstellungen. Die Edit-Suite zeigt eine kompakte Modusauswahl und die Eigenschaften des gewählten eigenen Objekts. Keine zweite Schließen-Schaltfläche im Panel. Auf Mobilgeräten beginnt das überlagerte Panel unterhalb der Dokumentleiste, damit der Schalter erreichbar bleibt.

Dokumentelemente: Eigene Texte, Stempel, Wasserzeichen, Freihandlinien, Formen, Pfeile, Markierungen und Bilder liegen als auswählbare Ebene über dem unveränderten Seitenbild. Auswahlrahmen und Größenänderungsgriff verwenden eine eindeutige blaue Kontur. Einfügen und Auswählen sind getrennte Modi; neue Elemente dürfen vorhandene Objekte überlagern. Im Notizlayout sind die rechten Notizflächen unmittelbar beschreibbar.

Dialoge: Eigene schwebende Flächenfarbe, sichtbare Kontur und gerichteter Schatten. Im Dunkelmodus helleres Graugrün für Dialoge und Menüs sowie ein kräftiger schwarzer Hintergrundschleier. Diese Tokens gelten für Import, Einstellungen, Galerie, Export und Fehlermeldungen, einschließlich der systemabhängigen dunklen Darstellung.

Layouttransformation: Auswahl über Dokument öffnet unmittelbar ein eigenes Kontextfenster. Links stehen Optionen und je Folie ein Kommentar, rechts eine separat scrollbare, gerenderte Vorschau aller Ausgabeseiten mit wählbarer Größe. Änderungen an Layoutoptionen erzeugen eine neue Vorschau im Hintergrund; Kommentare aktualisieren ihre Ebene direkt. Notizseiten können Hoch- oder Querformat verwenden. Das Fenster behält einen sichtbaren Kopf und eine feste Aktionszeile; mobil stehen Optionen und Vorschau übereinander.

Mehrfachimport: Ein gemeinsamer Vorschau- und Sortierdialog fasst alle ausgewählten Dateien zu einem Dokument zusammen. Jede Datei zeigt ihre erste Seite, Seitenzahl und Position im Stapel. Dateien lassen sich als ganze Blöcke ziehen oder mit Auf-/Ab-Schaltflächen anordnen. Bei bestehendem Dokument bleibt die Wahl zwischen Anhängen des gesamten Stapels und einem neuen gemeinsamen Dokument erhalten.


Bildseiten werden ohne eingebauten Rand in ihren nativen Abmessungen angelegt. Der PDF-Seitenrahmen folgt dem Bildformat. Vorschauen unterstützen Strg/⌘ + Mausrad als lokalen Zoom; gewöhnliches Scrollen bleibt erhalten. Der Zoomindikator und die Mausposition beziehen sich auf die tatsächlichen Seitenabmessungen. Die Layoutvorschau zeigt einen kurzen Hinweis auf das Kürzel und lässt auch Zwischenwerte ihrer bisherigen Größenstufen zu.

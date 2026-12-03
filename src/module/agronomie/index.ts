// Modul «agronomie»: Regeldaten und reine Rechenfunktionen, keine Oberfläche.
// Öffentliche Schnittstelle – andere Module importieren nur aus dieser Datei. Beispiele: README.md.
//
// Kurzüberblick
//  * Kulturen:      KULTUREN, kulturHolen(code), kulturFarbe(code), kulturZuLnfCode(lnf), ackerKulturen()
//  * Fruchtfolge:   kulturVorschlaege(eingabe) → bewertete Kulturen (gut/möglich/nicht erlaubt) mit Begründungen
//                   oelnCheck(eingabe) → Ampel pro Feld und gesamt (ÖLN Variante 1/2, IP-Suisse, Bio Suisse)
//  * Düngung:       duengeplan(eingabe) → Bedarf, Ausgebrachtes, Rest, Vorschlag (Hofdünger, dann Handelsdünger), Teilgaben
//                   normHolen(kultur), NORMEN, KLASSEN_FAKTOR
//  * Dünger:        DUENGER, duengerHolen(code), naehrstoffeBerechnen(code, menge, verduennung, nutzung?)
//  * Kalender:      faelligeArbeiten(eingabe, datum) → HeuteEintrag[]; KALENDER, fensterAlsDatum
//  * Prüfung:       pruefen() (für scripts/validate-daten.ts)
// Alle Regeln und Werte stehen mit Quelle in den Daten; Verzeichnis: docs/QUELLEN.md.
export * from './kulturen';
export * from './duenger';
export * from './fruchtfolge';
export * from './duengung';
export * from './grenzen';
export * from './kalender';
export { QUELLE } from './quellen';
export { pruefen } from './validieren';

# Modul agronomie

Fachwissen als Daten plus reine Funktionen (kein Speicher, kein DOM). Import nur aus `src/module/agronomie/index.ts`.
Quellen: `docs/QUELLEN.md`. Alle Begründungen haben `quelle`; unsichere Werte tragen `unsicher: true`.

## Nächste Kultur
```ts
import { kulturVorschlaege } from '../agronomie';
const v = kulturVorschlaege({
  feld, historie: anbauDesFelds, betrieb,            // betrieb: { label, oelnVariante, hoehenzone }
  felder, anbauAlle,                                  // optional: für Flächenanteile (Variante 2)
  bedarf: { raufutterBedarf: 'hoch' },                // optional
});
// v[0] = { kultur, eignung: 'gut'|'moeglich'|'nicht_erlaubt', punkte, begruendungen: [{ text, wirkung, quelle, regel, unsicher? }] }
```
Das Zieljahr ist standardmässig das letzte Jahr der Historie + 1 (`jahr:` überschreibt). `Anbau.jahr` = Erntejahr.

## ÖLN-Check über den Betrieb
```ts
const r = oelnCheck({ betrieb, felder, anbauAlle, jahr: 2027 });
r.ampel;               // 'gruen' | 'gelb' | 'rot' | 'grau'
r.felder[0];           // { feldId, name, kultur, ampel, begruendungen }
r.betrieb;             // Befunde: Anzahl Kulturen, Bio-Anteile, 3-ha-Schwelle
r.kennzahlen;          // Flächen, Anteile je Gruppe, Anzahl Kulturen
```
Die Fruchtfolgeregeln gelten erst bei mehr als 3 ha offener Ackerfläche (`r.oelnPflicht`).

## Düngeplan
```ts
const p = duengeplan({ feld, anbau, betrieb, massnahmen, bodenproben, historie,
  hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }] });
p.bedarf; p.ausgebracht; p.rest;        // { n, p2o5, k2o, mg } in kg/ha (N = verfügbarer N)
p.hofduenger; p.handelsduenger;         // Vorschlag mit Menge, Gaben, Nährstoffen, Begründung
p.teilgaben;                            // N-Gaben mit Stadium, Terminen, offener Menge; `produkt` (Hofdünger ≤ Gabengrenze) und `ergaenzung` (Handelsdünger)
p.intensitaetAngenommen;                // Grasland: Intensität fehlte am Feld, «intensiv» angenommen (Hinweis `hinweis.intensitaet_fehlt`)
p.korrekturen; p.hinweise;              // mit Quellen, inkl. Rechtsgrundlage (ChemRRV)
```

Grünland liest `feld.nutzungsintensitaet`, `nutzungenProJahr` (= Zahl der N-Gaben, je eine pro Aufwuchs) und `nutzungsart` (Weide/Mähweide).
Mais: `Anbau.maisAnbauform` steuert Anbaupausen (V1) und Höchstanteil (V2); `Anbau.stroh` der Vorfrucht die N-Korrektur (GRUD Tab. 13). Fehlt die Angabe: strengste Variante bzw. kein Zuschlag, jeweils mit Hinweis.

## Dünger
```ts
naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1);          // 30 m³ 1:1 verdünnt → { n, nVerfuegbar, p2o5, k2o, mg }
naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1, 'futterbau'); // höhere N-Ausnutzung im Futterbau
```
Ohne `nutzung` rechnet die Funktion mit der Ackerbau-Ausnutzung (vorsichtiger Wert). Mg als Element, P₂O₅/K₂O als Oxid.

## Heute
```ts
faelligeArbeiten({ betrieb, felder, anbau, massnahmen }, '2027-03-01'); // → HeuteEintrag[] (modul 'agronomie')
```

## Plausibilitätsgrenzen
`grenzen.ts` bündelt benannte Grenzen (m³ je Güllegabe, Hofdünger-Gaben je Kultur, kg N/K₂O/P₂O₅/Mg je Handelsdünger-Gabe, Faktor-Obergrenze im Futterbau).
Der Vorschlag verteilt Hofdünger in Gaben bis zur Grenze auf die N-Gaben und deckt den Rest mit Handelsdünger; was die Grenzen nicht decken, bleibt in `restNachVorschlag` offen.
`kulturVorschlaege` sortiert bei gleichen Punkten: bereits angebaute Kulturen, dann `GAENGIGE_KULTUREN`, dann Code. `oelnCheck`/`kulturVorschlaege` (Variante 2): Ist ein Ackerfeld im Jahr noch ohne Anbau, sind Anteile und Kulturenzahl «vorläufig» (gelb höchstens).
